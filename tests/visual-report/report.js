// Opens a filled report the way a person does: one file, straight from disk.
import { test as base, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const template = readFileSync(
  new URL('../../skills/thinking/socrates-wraps-up/assets/visual-report.html', import.meta.url), 'utf8');

export const sample = () =>
  JSON.parse(readFileSync(new URL('./sample.json', import.meta.url), 'utf8'));

export const test = base.extend({
  // open(data): append the data to the template, as the skill tells the agent to do.
  open: async ({ page }, use, info) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await use(async data => {
      const file = info.outputPath('report.html');
      writeFileSync(file, template + (typeof data === 'string' ? data : JSON.stringify(data, null, 2)) + '\n');
      await page.goto(pathToFileURL(file).href);
    });
    expect(errors, 'script errors in the report').toEqual([]);
  },
  map: async ({ page }, use) => use(page.getByRole('region', { name: 'What it stands on' })),
  line: async ({ page }, use) => use(page.getByRole('region', { name: 'How you got here' })),
  text: async ({ page }, use) => use(page.getByRole('region', { name: 'What you worked out' })),
  details: async ({ page }, use) => use(page.getByRole('complementary', { name: 'Details' })),
});

export const luminance = rgb => {
  const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

export { expect };

// Switches to the journey line.
export const showLine = page => page.getByRole('button', { name: 'How you got here' }).click();

// The item's button within a view, found by its ID as a screen reader hears it.
export const item = (view, id) => view.getByRole('button', { name: new RegExp(`^${id}\\b`) }).first();
