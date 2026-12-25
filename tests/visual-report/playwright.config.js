import { defineConfig } from '@playwright/test';

export default defineConfig({
  testMatch: '*.spec.js',
  fullyParallel: true,
  use: { viewport: { width: 1440, height: 900 } },
  // People open the report in whatever browser they have.
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
});
