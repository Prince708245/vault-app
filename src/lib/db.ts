import type { EncryptedRecord, VaultEntry, VaultMeta } from '../types/vault';
import { decryptJson, encryptJson } from './crypto';
import { generateDummyNoteContent, generateDummyUsername } from './disguise';

const DB_NAME = 'vault-secure-db';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_ENTRIES = 'entries';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable on this device.'));
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
          db.createObjectStore(STORE_ENTRIES, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error('Unable to open encrypted storage.'));
    } catch (err) {
      reject(err);
    }
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openVaultDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const req = fn(store);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('Database operation failed.'));
          tx.oncomplete = () => db.close();
          tx.onerror = () => {
            db.close();
            reject(tx.error || new Error('Database transaction failed.'));
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error || new Error('Database transaction aborted.'));
          };
        } catch (err) {
          db.close();
          reject(err);
        }
      })
  );
}

export async function getVaultMeta(): Promise<VaultMeta | null> {
  try {
    const result = await runTx<VaultMeta | undefined>(STORE_META, 'readonly', (store) =>
      store.get('primary')
    );
    return result ?? null;
  } catch (err) {
    console.error('Failed to read vault meta:', err);
    throw new Error('Unable to read vault storage. Please disable Private Browsing and retry.');
  }
}

export async function saveVaultMeta(meta: VaultMeta): Promise<void> {
  try {
    await runTx(STORE_META, 'readwrite', (store) => store.put(meta));
  } catch (err) {
    console.error('Failed to save vault meta:', err);
    throw new Error('Unable to save vault settings.');
  }
}

export async function getAllEncryptedRecords(): Promise<EncryptedRecord[]> {
  try {
    const records = await runTx<EncryptedRecord[]>(STORE_ENTRIES, 'readonly', (store) =>
      store.getAll()
    );
    return records ?? [];
  } catch (err) {
    console.error('Failed to read encrypted records:', err);
    throw new Error('Unable to read saved entries.');
  }
}

export async function loadDecryptedEntries(dek: CryptoKey): Promise<VaultEntry[]> {
  const records = await getAllEncryptedRecords();
  const entries: VaultEntry[] = [];
  for (const rec of records) {
    const entry = await decryptJson<VaultEntry>(dek, { iv: rec.iv, ct: rec.ct });
    if (entry.kind === 'login' && !entry.dummyUsername) {
      const migrated: VaultEntry = {
        ...entry,
        dummyUsername: generateDummyUsername(entry.username),
      };
      await saveEncryptedEntry(dek, migrated);
      entries.push(migrated);
    } else if (entry.kind === 'note' && !entry.dummyContent) {
      const migrated: VaultEntry = {
        ...entry,
        dummyContent: generateDummyNoteContent(entry.content),
      };
      await saveEncryptedEntry(dek, migrated);
      entries.push(migrated);
    } else {
      entries.push(entry);
    }
  }
  entries.sort((a, b) => b.updatedAt - a.updatedAt);
  return entries;
}

/** Encrypts a single entry with a fresh random IV and writes ONLY ciphertext into IndexedDB. */
export async function saveEncryptedEntry(dek: CryptoKey, entry: VaultEntry): Promise<void> {
  try {
    const blob = await encryptJson(dek, entry);
    const record: EncryptedRecord = {
      id: entry.id,
      iv: blob.iv,
      ct: blob.ct,
    };
    await runTx(STORE_ENTRIES, 'readwrite', (store) => store.put(record));
  } catch (err) {
    console.error('Failed to encrypt & save entry:', err);
    throw new Error('Unable to save entry.');
  }
}

export async function deleteEncryptedEntry(id: string): Promise<void> {
  try {
    await runTx(STORE_ENTRIES, 'readwrite', (store) => store.delete(id));
  } catch (err) {
    console.error('Failed to delete entry:', err);
    throw new Error('Unable to delete entry.');
  }
}

/**
 * Atomically replaces all entries in IndexedDB with freshly AES-256-GCM encrypted records.
 * Used for Master PIN change (re-encryption with new DEK) and Backup Replace/Merge.
 */
export async function replaceAllEncryptedEntries(
  dek: CryptoKey,
  entries: VaultEntry[]
): Promise<void> {
  // Encrypt everything before opening the IndexedDB write transaction
  const encryptedRecords: EncryptedRecord[] = [];
  for (const entry of entries) {
    const blob = await encryptJson(dek, entry);
    encryptedRecords.push({
      id: entry.id,
      iv: blob.iv,
      ct: blob.ct,
    });
  }

  const db = await openVaultDb();
  return new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_ENTRIES, 'readwrite');
      const store = tx.objectStore(STORE_ENTRIES);
      store.clear();
      for (const rec of encryptedRecords) {
        store.put(rec);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to re-encrypt entries.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('Database transaction aborted.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}
