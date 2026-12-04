import type { BiometricConfig } from '../types/vault';
import {
  deriveKeyFromPrfOutput,
  exportDataKeyRaw,
  fromBase64,
  randomBytes,
  toBase64,
  toBuffer,
  unwrapDataKey,
  wrapDataKey,
} from './crypto';

interface PrfResultShape {
  enabled?: boolean;
  results?: {
    first?: BufferSource;
    second?: BufferSource;
  };
}

function getPrfExtension(cred: PublicKeyCredential | null): PrfResultShape | undefined {
  if (!cred) return undefined;
  const ext = cred.getClientExtensionResults() as unknown as { prf?: PrfResultShape };
  return ext?.prf;
}

function bufferSourceToArrayBuffer(src: BufferSource | undefined): ArrayBuffer | undefined {
  if (!src) return undefined;
  if (src instanceof ArrayBuffer) return src;
  return src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength) as ArrayBuffer;
}

export async function isPlatformBiometricsAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Enrolls Face ID / Touch ID / Fingerprint via WebAuthn platform authenticator.
 * Attempts WebAuthn PRF extension so biometrics truly wrap/unwrap the vault DEK.
 * If PRF is unsupported by the browser/authenticator, falls back honestly to 'gate' mode.
 */
export async function enrollBiometrics(dek: CryptoKey): Promise<BiometricConfig> {
  const available = await isPlatformBiometricsAvailable();
  if (!available) {
    throw new Error('Biometric authentication is not supported on this device or browser.');
  }

  const challenge = randomBytes(32);
  const userId = randomBytes(16);
  const prfSalt = randomBytes(32);
  const prfSaltB64 = toBase64(prfSalt);

  const createOptions: CredentialCreationOptions = {
    publicKey: {
      challenge: toBuffer(challenge),
      rp: {
        name: 'Vault',
        id: window.location.hostname || undefined,
      },
      user: {
        id: toBuffer(userId),
        name: 'vault-owner',
        displayName: 'Vault Owner',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      attestation: 'none',
      extensions: {
        prf: {
          eval: {
            first: toBuffer(prfSalt),
          },
        },
      } as AuthenticationExtensionsClientInputs,
    },
  };

  const credential = (await navigator.credentials.create(
    createOptions
  )) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Biometric setup was cancelled.');
  }

  const credentialId = toBase64(new Uint8Array(credential.rawId));
  const prfExt = getPrfExtension(credential);

  // Check if PRF returned directly on creation or is enabled for assertion
  let prfFirstOutput: ArrayBuffer | undefined = bufferSourceToArrayBuffer(prfExt?.results?.first);

  if (!prfFirstOutput && prfExt?.enabled) {
    // Run one immediate assertion to obtain PRF output and wrap the DEK
    try {
      const assertOptions: CredentialRequestOptions = {
        publicKey: {
          challenge: toBuffer(randomBytes(32)),
          rpId: window.location.hostname || undefined,
          allowCredentials: [
            {
              type: 'public-key',
              id: toBuffer(fromBase64(credentialId)),
              transports: ['internal'],
            },
          ],
          userVerification: 'required',
          timeout: 60_000,
          extensions: {
            prf: {
              eval: {
                first: toBuffer(prfSalt),
              },
            },
          } as AuthenticationExtensionsClientInputs,
        },
      };
      const assertion = (await navigator.credentials.get(
        assertOptions
      )) as PublicKeyCredential | null;
      prfFirstOutput = bufferSourceToArrayBuffer(getPrfExtension(assertion)?.results?.first);
    } catch {
      prfFirstOutput = undefined;
    }
  }

  if (prfFirstOutput && prfFirstOutput.byteLength >= 16) {
    const prfKek = await deriveKeyFromPrfOutput(prfFirstOutput, prfSaltB64);
    const rawDek = await exportDataKeyRaw(dek);
    const wrappedDekByPrf = await wrapDataKey(prfKek, rawDek);
    rawDek.fill(0);

    return {
      enabled: true,
      credentialId,
      mode: 'prf',
      prfSalt: prfSaltB64,
      wrappedDekByPrf,
      enrolledAt: Date.now(),
    };
  }

  // Honest fallback: PRF unsupported -> biometrics acts only as a convenience gate on top of PIN.
  return {
    enabled: true,
    credentialId,
    mode: 'gate',
    enrolledAt: Date.now(),
  };
}

/**
 * Re-wraps an updated DEK (after Master PIN change) when biometrics is in PRF mode.
 * Returns updated BiometricConfig (or keeps gate mode as-is).
 */
export async function rewrapBiometricsForNewDek(
  config: BiometricConfig,
  newDek: CryptoKey
): Promise<BiometricConfig> {
  if (!config.enabled || config.mode !== 'prf' || !config.prfSalt) {
    return config;
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: toBuffer(randomBytes(32)),
      rpId: window.location.hostname || undefined,
      allowCredentials: [
        {
          type: 'public-key',
          id: toBuffer(fromBase64(config.credentialId)),
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
      extensions: {
        prf: {
          eval: {
            first: toBuffer(fromBase64(config.prfSalt)),
          },
        },
      } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;

  const prfOut = bufferSourceToArrayBuffer(getPrfExtension(assertion)?.results?.first);
  if (!prfOut) {
    return {
      enabled: true,
      credentialId: config.credentialId,
      mode: 'gate',
      enrolledAt: config.enrolledAt,
    };
  }

  const prfKek = await deriveKeyFromPrfOutput(prfOut, config.prfSalt);
  const rawDek = await exportDataKeyRaw(newDek);
  const wrappedDekByPrf = await wrapDataKey(prfKek, rawDek);
  rawDek.fill(0);

  return {
    ...config,
    wrappedDekByPrf,
  };
}

export type BiometricUnlockResult =
  | { status: 'unlocked'; dek: CryptoKey }
  | { status: 'gate-passed' }
  | { status: 'cancelled'; message: string };

/**
 * Attempts biometric unlock:
 * - If PRF is configured and returns key material, cryptographically unwraps the DEK.
 * - If mode === 'gate' (browser lacks PRF), verifies user presence and returns 'gate-passed'
 *   so the user enters their PIN to decrypt.
 */
export async function authenticateWithBiometrics(
  config: BiometricConfig
): Promise<BiometricUnlockResult> {
  if (!config.enabled || !config.credentialId) {
    return { status: 'cancelled', message: 'Biometrics is not enabled.' };
  }

  const usePrf = config.mode === 'prf' && Boolean(config.prfSalt && config.wrappedDekByPrf);

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: toBuffer(randomBytes(32)),
        rpId: window.location.hostname || undefined,
        allowCredentials: [
          {
            type: 'public-key',
            id: toBuffer(fromBase64(config.credentialId)),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
        extensions: usePrf
          ? ({
              prf: {
                eval: {
                  first: toBuffer(fromBase64(config.prfSalt!)),
                },
              },
            } as AuthenticationExtensionsClientInputs)
          : undefined,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { status: 'cancelled', message: 'Biometric verification was cancelled.' };
    }

    if (usePrf) {
      const prfOut = bufferSourceToArrayBuffer(getPrfExtension(assertion)?.results?.first);
      if (!prfOut) {
        return {
          status: 'gate-passed',
        };
      }
      const prfKek = await deriveKeyFromPrfOutput(prfOut, config.prfSalt!);
      const dek = await unwrapDataKey(prfKek, config.wrappedDekByPrf!);
      return { status: 'unlocked', dek };
    }

    return { status: 'gate-passed' };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { status: 'cancelled', message: 'Biometric prompt cancelled. Enter your PIN.' };
    }
    return { status: 'cancelled', message: 'Biometric authentication failed. Enter your PIN.' };
  }
}

/** Quick biometric verification used inside the unlocked app (e.g. to unlock Details/Edit). */
export async function verifyBiometricsPresence(config: BiometricConfig): Promise<boolean> {
  if (!config.enabled || !config.credentialId) return false;
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: toBuffer(randomBytes(32)),
        rpId: window.location.hostname || undefined,
        allowCredentials: [
          {
            type: 'public-key',
            id: toBuffer(fromBase64(config.credentialId)),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
