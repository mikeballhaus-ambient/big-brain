import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_DEV_API_URL ?? "http://127.0.0.1:4101";
  const port = Number(env.VITE_DEV_PORT ?? 5174);

  return {
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      // IPv4 bind — devcontainer port forward on Windows breaks when Vite listens on [::] only.
      host: "0.0.0.0",
      port,
      strictPort: true,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
        },
      },
      hmr: {
        host: "localhost",
        clientPort: port,
      },
    },
  };
});