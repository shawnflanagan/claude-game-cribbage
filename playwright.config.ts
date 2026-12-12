import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const CI = process.env.CI !== undefined;

// The smoke test drives the production bundle, the same one Pages serves,
// at a phone and a desktop viewport. It is the safety net for UI work.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0,
  reporter: !CI ? 'list' : [['list'], ['html', { open: 'never' }]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      testIgnore: '**/online.spec.ts',
      use: { ...devices['Pixel 7'] },
    },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'dark',
      testIgnore: '**/online.spec.ts',
      use: { ...devices['Pixel 7'], colorScheme: 'dark' },
    },
  ],
  webServer: {
    command: 'pnpm preview:online',
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
});
