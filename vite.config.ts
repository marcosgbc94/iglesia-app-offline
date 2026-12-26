import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";

const host = process.env.TAURI_DEV_HOST;

/**
 * Exclude built-in background videos/images from `dist/backgrounds` during production builds.
 * Tauri bundles them as external disk files via `bundle.resources` so `<video>` streams
 * directly via `asset://` with native HTTP Range Requests instead of Brotli-decompressing
 * 100+ MB from inside the executable on every playback.
 */
function excludeBuiltinBackgroundsFromDist(): Plugin {
  return {
    name: "exclude-builtin-backgrounds-from-dist",
    apply: "build",
    closeBundle() {
      const distBackgrounds = path.resolve(__dirname, "dist", "backgrounds");
      if (fs.existsSync(distBackgrounds)) {
        fs.rmSync(distBackgrounds, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), excludeBuiltinBackgroundsFromDist()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  clearScreen: false,
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("pdfjs-dist")) return "vendor-pdf";
            if (id.includes("@radix-ui")) return "vendor-radix";
            if (id.includes("lucide-react")) return "vendor-icons";
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("/scheduler/") ||
              id.includes("zustand") ||
              id.includes("@tanstack/react-query")
            ) {
              return "vendor-react";
            }
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
