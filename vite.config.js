import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "https://tasks.keepmoving88.asia",
        changeOrigin: true,
      },
    },
  },
});
