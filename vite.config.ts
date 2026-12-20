import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // In local development, send API calls to the Worker started with "wrangler dev".
    proxy: { "/api": "http://localhost:8787" },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    // Prevent duplicate React instances causing animation issues
    dedupe: ["react", "react-dom", "react/jsx-runtime", "framer-motion"],
  },
}));
