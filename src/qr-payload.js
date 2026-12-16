const DEV_FALLBACK_QR_KEY = "0123456789abcdef";
const VALID_AES_KEY_LENGTHS = new Set([16, 24, 32]);
const legacyQrPrefix = "SRSQR2:";

function getRuntimeEnv() {
  if (typeof import.meta.env !== "undefined") {
    return {
      configuredKey: import.meta.env.VITE_QR_ENCRYPTION_KEY,
      isDev: Boolean(import.meta.env.DEV),
    };
  }
  if (typeof process !== "undefined" && process.env) {
    return {
      configuredKey: process.env.VITE_QR_ENCRYPTION_KEY,
      isDev: process.env.NODE_ENV !== "production",
    };
  }
  return { configuredKey: undefined, isDev: false };
}

export function resolveQrKeyBytes(options = {}) {
  const runtime = getRuntimeEnv();
  const configuredKey = "configuredKey" in options ? options.configuredKey : runtime.configuredKey;
  const isDev = "isDev" in options ? options.isDev : runtime.isDev;

  const rawKey = configuredKey || (isDev ? DEV_FALLBACK_QR_KEY : "");
  if (!rawKey) {
    throw new Error("Brak skonfigurowanego klucza szyfrowania QR (VITE_QR_ENCRYPTION_KEY).");
  }

  const keyBytes = new TextEncoder().encode(rawKey);
  if (!VALID_AES_KEY_LENGTHS.has(keyBytes.length)) {
    throw new Error("Klucz szyfrowania QR (VITE_QR_ENCRYPTION_KEY) musi mieć długość 16, 24 lub 32 bajtów.");
  }

  return keyBytes;
}

function toBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export async function createQrPayload(client, cryptoApi = globalThis.crypto, options) {
  if (!cryptoApi?.subtle) {
    throw new Error("Ta przeglądarka nie obsługuje bezpiecznego generowania kodu QR. Otwórz aplikację przez HTTPS.");
  }

  const qrKeyBytes = resolveQrKeyBytes(options);
  const key = await cryptoApi.subtle.importKey("raw", qrKeyBytes, { name: "AES-CBC" }, false, ["encrypt"]);
  const iv = new Uint8Array(16);
  const plaintext = new TextEncoder().encode(JSON.stringify(client));
  const ciphertext = await cryptoApi.subtle.encrypt({ name: "AES-CBC", iv }, key, plaintext);
  return toBase64(new Uint8Array(ciphertext));
}

export const qrPrefix = legacyQrPrefix;
