const legacyQrKey = new TextEncoder().encode("0123456789abcdef");
const legacyQrPrefix = "SRSQR2:";

function toBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export async function createQrPayload(client, cryptoApi = globalThis.crypto) {
  if (!cryptoApi?.subtle) {
    throw new Error("Ta przeglądarka nie obsługuje bezpiecznego generowania kodu QR. Otwórz aplikację przez HTTPS.");
  }

  const key = await cryptoApi.subtle.importKey("raw", legacyQrKey, { name: "AES-CBC" }, false, ["encrypt"]);
  const iv = new Uint8Array(16);
  const plaintext = new TextEncoder().encode(JSON.stringify(client));
  const ciphertext = await cryptoApi.subtle.encrypt({ name: "AES-CBC", iv }, key, plaintext);
  return toBase64(new Uint8Array(ciphertext));
}

export const qrPrefix = legacyQrPrefix;
