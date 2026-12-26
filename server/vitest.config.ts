import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(__dirname, '../node_modules/@neurolexia/shared'),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: [
      'src/__tests__/**/*.test.ts',
      '../shared/__tests__/**/*.test.ts',
    ],
    coverage: { reporter: ['text'] },
  },
});
