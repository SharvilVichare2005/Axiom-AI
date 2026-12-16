import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/tmp/**", "**/mail-preview/**"] },
    watch: { ignored: ["**/data/**", "**/mail-preview/**"] },
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
});
