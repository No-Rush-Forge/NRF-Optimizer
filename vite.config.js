import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    port: 3000,
    strictPort: true, // fail instead of picking another port if 3000 is busy
  },
  preview: {
    port: 3000,
  },
});