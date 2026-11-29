import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

function findLocalChromium(): string | undefined {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return undefined;
  const pwDir = path.join(localAppData, 'ms-playwright');
  if (!fs.existsSync(pwDir)) return undefined;
  const dirs = fs
    .readdirSync(pwDir)
    .filter((d) => d.startsWith('chromium-'))
    .sort()
    .reverse();
  for (const d of dirs) {
    const exe = path.join(pwDir, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return undefined;
}

const executablePath = findLocalChromium();

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    acceptDownloads: true,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
