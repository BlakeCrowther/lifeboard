import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "src/**/tests/**/*.test.ts",
      "tools/**/*.test.ts",
      "break/desktop/tests/**/*.test.ts",
    ],
    passWithNoTests: true,
  },
});
