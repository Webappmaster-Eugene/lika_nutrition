import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Три независимых набора: контент/юнит (без сборки), проверки out/ (после next build)
// и nginx (нужен поднятый контейнер). Выбор — через --project.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    environment: 'node',
    reporters: process.env.CI ? ['default', 'junit'] : ['default'],
    outputFile: { junit: 'test-results/vitest-junit.xml' },
    projects: [
      {
        extends: true,
        test: { name: 'content', include: ['tests/content/**/*.test.ts', 'tests/unit/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'build', include: ['tests/integration/build/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'nginx',
          include: ['tests/integration/nginx/**/*.test.ts'],
          testTimeout: 15_000,
        },
      },
    ],
  },
})
