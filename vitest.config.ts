import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: { provider: "v8", include: ["src/engine/**"], exclude: ["src/engine/**/*.test.ts"], thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 } },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
