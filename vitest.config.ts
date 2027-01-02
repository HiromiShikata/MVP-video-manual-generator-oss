import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          setupFiles: ['./src/testSetup.ts', './src/ui/testRenderWarmUp.ts'],
          include: ['src/ui/**/*.test.ts', 'src/ui/**/*.test.tsx'],
          exclude: ['src/**/*.integration.test.ts', 'src/adapter/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'node-setup',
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
          include: ['src/**/*.integration.test.ts', 'src/adapter/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});
