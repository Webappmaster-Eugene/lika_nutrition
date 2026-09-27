import { defineConfig, devices } from '@playwright/test'

// Все браузерные тесты идут против статической сборки за продовым nginx
// (scripts/test/nginx.sh up → http://localhost:8090). Своего webServer здесь нет намеренно:
// dev-сервер Next ведёт себя иначе, чем out/ за nginx (редиректы, 404, заголовки).
const baseURL = process.env.LIKA_BASE_URL || 'http://localhost:8090'
const isCI = Boolean(process.env.CI)

// Локально на macOS можно гонять e2e в установленном Chrome: PW_CHANNEL=chrome.
// Visual — только в Docker-образе Playwright (Linux), см. scripts/test/visual-docker.sh.
const channel = process.env.PW_CHANNEL || undefined

export default defineConfig({
  testDir: 'tests',
  outputDir: 'test-results/playwright',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 45_000,
  expect: {
    timeout: 7_000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      // Антиалиасинг шрифтов между запусками одного образа почти не плавает;
      // допуск маленький, чтобы сдвиг блока или смена текста падали.
      maxDiffPixelRatio: 0.002,
      threshold: 0.2,
    },
  },
  snapshotPathTemplate: 'tests/visual/__screenshots__/{projectName}/{arg}-{platform}{ext}',
  updateSnapshots: isCI ? 'none' : 'missing',
  reporter: isCI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }], ['junit', { outputFile: 'test-results/playwright-junit.xml' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    channel,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // ffmpeg есть в Docker-образе Playwright; локально без него запись видео ломает тест.
    video: isCI ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'e2e',
      testDir: 'tests/e2e',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
    {
      name: 'a11y',
      testDir: 'tests/a11y',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel },
    },
    {
      name: 'visual-375',
      testDir: 'tests/visual',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
        channel,
      },
    },
    {
      name: 'visual-1440',
      testDir: 'tests/visual',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, channel },
    },
  ],
})
