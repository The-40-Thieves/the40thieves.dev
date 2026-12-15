import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

export default defineConfig(base, {
  testDir: './visual',
  snapshotPathTemplate: '{testDir}/baselines/{platform}/{arg}{ext}',
  expect: { toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.002 } },
  use: { reducedMotion: 'reduce', deviceScaleFactor: 1 },
});
