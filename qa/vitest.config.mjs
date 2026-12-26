import { defineConfig } from "vitest/config";
import path from "node:path";

// QA test configuration (Cloud 4). Does not touch next.config.mjs or the app build.
export default defineConfig({
  // Next.js pages are .js files that contain JSX; let esbuild parse JSX in app/components .js files too (test config only).
  esbuild: { jsx: "automatic", loader: "jsx", include: /(app|components)\/.*\.(js|jsx)$|qa\/.*\.jsx$/, exclude: [] },
  resolve: { alias: { "@": path.resolve(__dirname, ".."), "server-only": path.resolve(__dirname, "helpers/server-only-stub.js") } },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: [path.resolve(__dirname, "helpers/setup.js")],
    include: ["qa/unit/**/*.test.js", "qa/components/**/*.test.jsx", "qa/contract/**/*.test.js"],
    reporters: ["default", "json"],
    outputFile: { json: "qa/results/vitest-last-run.json" },
  },
});
