import { defineConfig } from '@playwright/test';
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
export default defineConfig({
  testDir: 'tests/browser',
  workers: 1,
  use: { baseURL },
  webServer: {
    command: process.env.PLAYWRIGHT_PRODUCTION === '1' ? 'npm start' : 'npm run dev',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120000,
  },
  projects: [
    { name: 'mobile-375', use: { channel: 'msedge', viewport: { width: 375, height: 812 } } },
    { name: 'mobile', use: { channel: 'msedge', viewport: { width: 390, height: 844 } } },
    { name: 'desktop', use: { channel: 'msedge', viewport: { width: 1440, height: 1000 } } },
    ...(process.env.PLAYWRIGHT_WEBKIT === '1'
      ? [
          {
            name: 'webkit-mobile',
            use: {
              browserName: 'webkit' as const,
              viewport: { width: 390, height: 844 },
              isMobile: true,
              hasTouch: true,
            },
          },
        ]
      : []),
  ],
});
