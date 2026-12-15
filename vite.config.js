import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl"; // Importuje wtyczkę do obsługi HTTPS

export default defineConfig({
    base: "./",
    plugins: [
        basicSsl() // Włącza obsługę HTTPS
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
});
