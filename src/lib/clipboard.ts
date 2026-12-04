let clearTimerId: number | null = null;
let lastCopiedValue: string | null = null;

/**
 * Copies text to clipboard (Clipboard API with execCommand fallback) and schedules
 * a best-effort clipboard clear after 30 seconds.
 */
export async function copySecretToClipboard(text: string): Promise<boolean> {
  let success = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      success = true;
    }
  } catch {
    success = false;
  }

  if (!success) {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      success = document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch {
      success = false;
    }
  }

  if (success) {
    lastCopiedValue = text;
    if (clearTimerId !== null) {
      window.clearTimeout(clearTimerId);
    }
    clearTimerId = window.setTimeout(async () => {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          // Only overwrite if clipboard still holds our secret (when readText is allowed) or best-effort clear
          if (typeof navigator.clipboard.readText === 'function') {
            try {
              const current = await navigator.clipboard.readText();
              if (current === lastCopiedValue) {
                await navigator.clipboard.writeText('');
              }
              return;
            } catch {
              // readText denied — fall through to best-effort blank write
            }
          }
          await navigator.clipboard.writeText('');
        }
      } catch {
        // Best-effort: browsers may block clipboard writes when tab is unfocused
      } finally {
        lastCopiedValue = null;
        clearTimerId = null;
      }
    }, 30_000);
  }

  return success;
}

export function cancelPendingClipboardClear(): void {
  if (clearTimerId !== null) {
    window.clearTimeout(clearTimerId);
    clearTimerId = null;
  }
}
