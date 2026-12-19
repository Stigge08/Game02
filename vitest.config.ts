import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Physics and live-server tests share CPU; parallel files distort simulation timing.
    fileParallelism: false,
  },
});
