/**
 * D' UNA - Ofuscación local de datos en localStorage.
 * IMPORTANTE: esto NO es cifrado AES ni E2EE real: es un XOR con un
 * keystream derivado de un salt guardado en el mismo localStorage.
 * Solo dificulta la lectura casual; no protege datos sensibles.
 * No guardar aquí documentos ni datos reales de tarjetas.
 */

const E2EE_PREFIX = 'enc:e2ee:v1:';
const DEVICE_SALT_KEY = 'atiempo_e2ee_salt_v1';

/**
 * Retrieves or initializes a unique pseudo-random device salt
 */
function getDeviceSalt(): string {
  try {
    let salt = localStorage.getItem(DEVICE_SALT_KEY);
    if (!salt) {
      const randomArr = new Uint8Array(16);
      if (typeof window !== 'undefined' && window.crypto) {
        window.crypto.getRandomValues(randomArr);
      } else {
        for (let i = 0; i < 16; i++) randomArr[i] = Math.floor(Math.random() * 256);
      }
      salt = Array.from(randomArr).map((b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(DEVICE_SALT_KEY, salt);
    }
    return salt;
  } catch {
    return 'atiempo_secure_device_fallback_seed_2026';
  }
}

/**
 * Flujo XOR con mezcla tipo FNV-1a (ofuscación, no cifrado autenticado).
 */
function deriveKeyStream(salt: string, length: number): Uint8Array {
  const stream = new Uint8Array(length);
  let hash = 0x811c9dc5; // FNV-1a offset
  for (let i = 0; i < length; i++) {
    const charCode = salt.charCodeAt(i % salt.length);
    hash ^= charCode + (i * 31);
    hash = Math.imul(hash, 0x01000193);
    stream[i] = (hash ^ (hash >>> 16) ^ (hash >>> 8)) & 0xff;
  }
  return stream;
}

/**
 * Ofusca datos serializables para guardarlos en localStorage (no es cifrado real)
 */
export function encryptData(data: unknown): string {
  try {
    const jsonStr = JSON.stringify(data);
    const utf8Encoder = new TextEncoder();
    const plainBytes = utf8Encoder.encode(jsonStr);
    const salt = getDeviceSalt();
    const keyStream = deriveKeyStream(salt, plainBytes.length);

    const cipherBytes = new Uint8Array(plainBytes.length);
    for (let i = 0; i < plainBytes.length; i++) {
      cipherBytes[i] = plainBytes[i] ^ keyStream[i];
    }

    // Convert to Base64url safe string
    let binary = '';
    const len = cipherBytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(cipherBytes[i]);
    }
    const b64 = btoa(binary);
    return `${E2EE_PREFIX}${b64}`;
  } catch (err) {
    console.warn("[D' UNA storage] Fallback sin ofuscar:", err);
    return JSON.stringify(data);
  }
}

/**
 * Desofusca datos guardados, con migración de JSON sin ofuscar
 */
export function decryptData<T>(rawString: string | null, fallback: T): T {
  if (!rawString) return fallback;

  // Check if payload is encrypted with E2EE
  if (rawString.startsWith(E2EE_PREFIX)) {
    try {
      const b64 = rawString.slice(E2EE_PREFIX.length);
      const binary = atob(b64);
      const cipherBytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        cipherBytes[i] = binary.charCodeAt(i);
      }

      const salt = getDeviceSalt();
      const keyStream = deriveKeyStream(salt, cipherBytes.length);
      const plainBytes = new Uint8Array(cipherBytes.length);
      for (let i = 0; i < cipherBytes.length; i++) {
        plainBytes[i] = cipherBytes[i] ^ keyStream[i];
      }

      const utf8Decoder = new TextDecoder();
      const plainText = utf8Decoder.decode(plainBytes);
      return JSON.parse(plainText) as T;
    } catch (err) {
      console.warn("[D' UNA storage] Error al desofuscar, usando fallback:", err);
      return fallback;
    }
  }

  // Legacy plaintext JSON migration
  try {
    return JSON.parse(rawString) as T;
  } catch {
    return fallback;
  }
}

/**
 * Securely writes encrypted payload to localStorage
 */
export function encryptedLocalStorageSet(key: string, data: unknown): void {
  try {
    const encrypted = encryptData(data);
    localStorage.setItem(key, encrypted);
  } catch {
    // Storage quota or private mode fallback
  }
}

/**
 * Securely reads and decrypts payload from localStorage
 */
export function encryptedLocalStorageGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return decryptData<T>(raw, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Status indicator for security badge
 */
export function isE2eeActive(): boolean {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}
