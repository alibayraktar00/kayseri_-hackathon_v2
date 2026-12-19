import { defineConfig } from "vitest/config";

// Birim testleri icin sabit test koordinatlari (gercek bina konumu degil; o .env'de).
export default defineConfig({
  test: {
    env: {
      ENV_FILE: ".env.test-yok",
      LOCATION_SEMINER_A: "38.70000,35.50000",
      LOCATION_SEMINER_B: "38.70010,35.50010",
    },
  },
});
