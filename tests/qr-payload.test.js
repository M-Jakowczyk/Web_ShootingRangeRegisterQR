import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createQrPayload } from "../src/qr-payload.js";

const keyBytes = new TextEncoder().encode("0123456789abcdef");

test("creates a QR payload readable by the MAUI legacy AES-CBC decoder", async () => {
  const client = {
    FirstName: "Jan",
    LastName: "Kowalski",
    PermitNumber: "ABC-123",
    LeaderPermitNumber: "",
    ClubName: "-",
    Address: "Warszawa",
    UserType: "Gość",
  };
  const payload = await createQrPayload(client, webcrypto);
  const encrypted = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0));
  assert.ok(encrypted.length > 0 && encrypted.length % 16 === 0);

  const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, ["decrypt"]);
  const plaintext = await webcrypto.subtle.decrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, key, encrypted);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plaintext)), client);
});

test("rejects browsers without the Web Crypto API", async () => {
  await assert.rejects(() => createQrPayload({}, {}), /HTTPS/);
});

test("provides a standalone PWA manifest with install icons", async () => {
  const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.lang, "pl");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.type === "image/png"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.type === "image/png"));

  for (const icon of manifest.icons.filter((item) => item.type === "image/png")) {
    const iconPath = new URL(`../public/${icon.src.slice(2)}`, import.meta.url);
    const image = await readFile(iconPath);
    assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  }
});

test("service worker precaches app shell and only removes this app's old caches", async () => {
  const serviceWorker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(serviceWorker, /cache\.addAll\(requiredFiles\)/);
  assert.match(serviceWorker, /key\.startsWith\("range-qr-"\)/);
  assert.match(serviceWorker, /cache\.match\(appShell\.href\)/);
});
