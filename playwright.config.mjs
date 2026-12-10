// e2e in a real Chromium. Locally and in CI against the built public/, served under the site's
// path (the very bytes that deploy); in Verify production against BASE_URL.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4317;
const LOCAL = `http://127.0.0.1:${PORT}/znojemska-trzni-ochrana/`;
const baseURL = process.env.BASE_URL || LOCAL;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.BASE_URL ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: [
          'mkdir -p .serve',
          'ln -sfn ../public .serve/znojemska-trzni-ochrana',
          `exec python3 -m http.server ${PORT} --bind 127.0.0.1 -d .serve`,
        ].join(' && '),
        url: LOCAL,
        reuseExistingServer: false,
        stdout: 'ignore',
        stderr: 'ignore',
      },
});
