import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          setupFiles: ['./src/testSetup.ts'],
          include: ['src/ui/**/*.test.ts', 'src/ui/**/*.test.tsx'],
          exclude: ['src/**/*.integration.test.ts', 'src/adapter/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'node-setup',
          globalSetup: ['./src/adapter/d1/testing/D1TestDatabaseTemplate.ts'],
          environment: 'node',
          setupFiles: ['./src/testSetup.ts'],
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
          exclude: [
            'src/**/*.integration.test.ts',
            'src/adapter/**/*.test.ts',
            'src/ui/**/*.test.ts',
            'src/ui/**/*.test.tsx',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          globalSetup: ['./src/adapter/d1/testing/D1TestDatabaseTemplate.ts'],
          include: ['src/**/*.integration.test.ts', 'src/adapter/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});
