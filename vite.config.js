import { defineConfig } from "vite";
export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.local/**",
        "**/server/**",
      ],
    },
    host: "0.0.0.0",
    port: 3000,
    proxy: { "/api/": "http://127.0.0.1:8090" },
  },
  build: { chunkSizeWarningLimit: 650 },
});
