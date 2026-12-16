import { defineConfig, loadEnv } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl"; // Importuje wtyczkę do obsługi HTTPS

const VALID_AES_KEY_LENGTHS = new Set([16, 24, 32]);

export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const qrKey = process.env.VITE_QR_ENCRYPTION_KEY || env.VITE_QR_ENCRYPTION_KEY;
    if (!qrKey) {
      throw new Error(
        "Brak zmiennej środowiskowej VITE_QR_ENCRYPTION_KEY wymaganej do budowania produkcyjnego. " +
        "W GitHub Actions ustaw zmienną repozytorium QR_ENCRYPTION_KEY (Settings → Secrets and variables → Actions → Variables).",
      );
    }
    const keyByteLength = new TextEncoder().encode(qrKey).length;
    if (!VALID_AES_KEY_LENGTHS.has(keyByteLength)) {
      throw new Error(
        `Zmienna VITE_QR_ENCRYPTION_KEY ma nieprawidłową długość (${keyByteLength} B). Wymagane 16, 24 lub 32 bajty.`,
      );
    }
  }

  return {
    base: "./",
    plugins: [
      basicSsl(), // Włącza obsługę HTTPS
    ],
    server: {
      host: true,
    },
    build: {
      rollupOptions: {
        output: {
          entryFileNames: "assets/app.js",
          chunkFileNames: "assets/[name].js",
          assetFileNames: (asset) => asset.name?.endsWith(".css") ? "assets/style.css" : "assets/[name][extname]",
        },
      },
    },
  };
});
