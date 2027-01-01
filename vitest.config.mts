import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  // The real package throws outside a server bundle.
  "server-only": fileURLToPath(new URL("./tests/server-only.ts", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        resolve: { alias },
        test: {
          name: "emulator",
          include: ["tests/emulator/**/*.test.ts"],
          // Bundled together so the rules harness and the SDK share one Firebase instance.
          server: { deps: { inline: [/rules-unit-testing/, /firebase\/compat/] } },
          testTimeout: 30_000,
          hookTimeout: 30_000,
          env: {
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-diffly",
            NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-diffly.appspot.com",
            NEXT_PUBLIC_ENABLE_FILE_UPLOADS: "true",
            FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
            FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
            FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
            // 32 zero bytes. Test-only value.
            INTEGRATION_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
          },
        },
      },
    ],
  },
});
