import { defineConfig } from 'vitest/config';

// Tests always read the sample fixtures, never the live files, so `npm test` is deterministic.
export default defineConfig({
  test: {
    env: { PUBLIC_DATA_SOURCE: 'fixture' },
  },
});
