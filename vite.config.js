import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const isGitHubPages = process.env.GITHUB_ACTIONS === "true";

export default defineConfig({
  base: isGitHubPages ? "/archivo91/" : "/",
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
