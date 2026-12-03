import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "jsdom",
    include: ["tests/menus/**/*.test.{ts,tsx}", "tests/auth/**/*.test.{ts,tsx}", "tests/favorites/**/*.test.{ts,tsx}", "tests/map/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
