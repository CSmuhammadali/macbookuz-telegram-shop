import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.BACKEND_URL ?? "http://localhost:8000";

// Served under /dashboard/ in production (see infrastructure/nginx).
export default defineConfig({
  base: "/dashboard/",
  plugins: [react()],
  server: {
    port: 5174,
    host: true,
    proxy: {
      "/api": { target: backend, changeOrigin: true },
      "/media": { target: backend, changeOrigin: true },
    },
  },
  build: { target: "es2020", sourcemap: false, chunkSizeWarningLimit: 700 },
});
