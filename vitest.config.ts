import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // npm run test:coverage : le moteur doit rester couvert par les tests (la CI échoue en dessous)
    coverage: {
      include: ['src/engine/**'],
      exclude: ['src/engine/legacyNotes.ts', 'src/engine/types.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 90, functions: 90, branches: 75 },
    },
  },
});
