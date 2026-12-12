import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __FIXTURES__: 'false' },
  test: { include: ['tests/**/*.test.ts'], css: true },
});
