import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 8054,
    strictPort: false,
  },
  preview: {
    host: "0.0.0.0",
    port: 8054,
    strictPort: false,
  },
});
