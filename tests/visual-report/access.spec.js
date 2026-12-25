import { test, expect, sample, item } from './report.js';
import { large } from './large.js';

const luminance = rgb => {
  const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const colorScheme of ['light', 'dark']) {
  test(`is easy to read in ${colorScheme} mode`, async ({ page, open }) => {
    await page.emulateMedia({ colorScheme });
    await open(sample());
    const page_ = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(luminance(page_) > 0.5).toBe(colorScheme === 'light');
    const pairs = await page.evaluate(() => {
      const back = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/, 0\)$|transparent/.test(c)) return c; } };
      return [...document.querySelectorAll('#app *')]
        .filter(e => !e.closest('svg') && e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))
        .map(e => [e.textContent, getComputedStyle(e).color, back(e)]);
    });
    expect(pairs.length).toBeGreaterThan(50);
    expect(pairs.filter(([, a, b]) => contrast(a, b) < 4.5)).toEqual([]);
    // Shapes carry meaning too, so their outlines need 3:1.
    const shapes = await page.evaluate(() => [...document.querySelectorAll('button[data-id] svg g')].map(g =>
      [g.closest('button').textContent, getComputedStyle(g).stroke, getComputedStyle(g).fill]));
    expect(shapes.filter(([, a, b]) => contrast(a, b) < 3)).toEqual([]);
  });
}

test('reaches every item with the Tab key', async ({ page, open }) => {
  await open(sample());
  const reached = new Set();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => document.activeElement.closest('[aria-label="What it stands on"]') && document.activeElement.dataset.id);
    if (id) reached.add(id);
  }
  expect([...reached].sort()).toEqual(sample().items.map(x => x.id).sort());
});

test('shows the selected item on a phone without hiding it', async ({ page, open, map, details }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(large());
  await item(map, 'A2').click();
  await expect(details.getByRole('heading', { name: /Customers read the shipping mail/ })).toBeInViewport();
  const card = await item(map, 'A2').boundingBox(), panel = await details.boundingBox();
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + Math.min(card.height, 60)).toBeLessThanOrEqual(panel.y);
});

test('keeps the journey line inside a phone screen', async ({ page, open, line }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(large());
  await page.getByRole('button', { name: 'How you got here' }).click();
  await expect(line).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('keeps the order of the page on a phone, with each check after what it checks', async ({ page, open, map }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(sample());
  const ids = await map.getByRole('button').evaluateAll(all => all.map(e => e.dataset.id));
  expect(ids.join(' ')).toBe('P G Q C1 C2 L1 L2 O1 L3 M1 M2 M3 K1 F1 F2 F3 F4 F5 F6 A1 A2 T1 A3');
  await expect(item(map, 'A3')).toContainText('Your choice rests on this');
});
