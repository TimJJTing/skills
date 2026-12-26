import { test, expect, sample, item, showLine } from './report.js';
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
  await showLine(page);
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

// Tabs on from a selected item, and names every control that ends up behind the open details panel.
const tabBehindPanel = async (page, details, presses) => {
  const hidden = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press('Tab');
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    hidden.push(...await details.evaluate(panel => {
      const e = document.activeElement;
      if (panel.contains(e) || e === document.body) return [];
      const a = e.getBoundingClientRect(), b = panel.getBoundingClientRect();
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return x > 2 && y > 2 ? [e.getAttribute('aria-label') || e.textContent] : [];
    }));
  }
  return hidden;
};

test('never moves the focus behind the details on a phone', async ({ page, open, text, details }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(sample());
  await text.locator('[data-text="M1"]').getByRole('button').first().focus();
  await page.keyboard.press('Enter');
  expect(await tabBehindPanel(page, details, 15)).toEqual([]);
});

test('never moves the focus behind the details in the journey', async ({ page, open, line, details }) => {
  await open(sample());
  await showLine(page);
  await item(line, 'Q').focus();
  await page.keyboard.press('Enter');
  await expect(item(line, 'Q')).toBeInViewport({ ratio: 1 });
  expect(await tabBehindPanel(page, details, 30)).toEqual([]);
});

test('tells a screen reader what is finished, in the text too', async ({ open, text }) => {
  const data = sample();
  const set = (id, more) => Object.assign(data.items.find(x => x.id === id), more);
  set('O1', { settled: 'it does' }); set('L2', { lifted: 'the landlord' }); set('T1', { result: 'they slept' });
  await open(data);
  await expect(item(text, 'O1')).toHaveAccessibleName(/settled/i);
  await expect(item(text, 'L2')).toHaveAccessibleName(/lifted/i);
  await expect(item(text, 'T1')).toHaveAccessibleName(/done/i);
});

test('keeps a tapped ref above the details on a phone', async ({ page, open, text, details }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(sample());
  const ref = text.locator('[data-text="K1"] ul').getByRole('button').first();
  await ref.evaluate(e => scrollBy(0, e.getBoundingClientRect().top - 580));
  await ref.click();
  await expect(details.getByRole('heading', { level: 2 })).toBeInViewport();
  await expect.poll(async () => (await ref.boundingBox()).y + 20 < (await details.boundingBox()).y).toBe(true);
});

test('does not move the page under a tapped ref on a phone', async ({ page, open, text, details }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(sample());
  const ref = text.locator('[data-text="M1"] ul').getByRole('button').first();
  await ref.evaluate(e => scrollBy(0, e.getBoundingClientRect().top - 100));
  const top = async () => Math.abs((await ref.boundingBox()).y - 100);
  const settle = () => page.evaluate(() => new Promise(done => setTimeout(done, 100)));
  await ref.click();
  await settle();
  expect(await top(), 'after opening').toBeLessThan(3);
  await item(details, 'F1').click();
  await item(details, 'K1').click();
  await details.getByRole('button', { name: 'Close' }).click();
  await settle();
  expect(await top(), 'after closing').toBeLessThan(3);
  await expect(ref).toBeFocused();
});

// Every way in, across and out of the details must go back to where the person opened them, in sight and unmoved.
for (const [size, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]]) {
  for (const from of ['map', 'text', 'journey', 'overview'])
  for (const via of ['straight back', 'another item', 'Show on the map', 'Show in the text', 'the other view', 'scrolling away'])
  for (const out of ['Escape', 'Close']) {
    test(`closing the details keeps the focus in sight: ${size}, ${from}, ${via}, ${out}`, async ({ page, open, map, line, text, details }) => {
      await page.setViewportSize(viewport);
      await open(sample());
      const settle = () => page.evaluate(() => new Promise(done => setTimeout(done, 60)));
      const close = () => out === 'Close' ? details.getByRole('button', { name: 'Close' }).click() : page.keyboard.press('Escape');
      // An earlier selection, which must leave no trace.
      await text.locator('[data-text="T1"] ul').getByRole('button').first().click();
      await details.getByRole('button', { name: 'Close' }).click();
      if (from === 'journey') await showLine(page);
      const start = { map: item(map, 'A2'), text: text.locator('[data-text="M1"] ul').getByRole('button').nth(2), journey: item(line, 'A2'), overview: item(details, 'A2') }[from];
      await start.click();
      await settle();
      const place = async e => from === 'overview' && e === start ? -await page.evaluate(() => scrollY) : (await e.boundingBox()).y;
      const focused = page.locator(':focus');
      let mark = start;
      if (via === 'another item') await item(details, 'M1').click();
      else if (via === 'the other view') await page.getByRole('button', { name: from === 'journey' ? 'What it stands on' : 'How you got here' }).click();
      else if (via === 'scrolling away') await page.evaluate(() => scrollBy(0, 900));
      else if (via !== 'straight back') { await details.getByRole('button', { name: via }).click(); mark = focused; }
      await settle();
      const hold = ['the other view', 'scrolling away'].includes(via) ? null : await place(mark);
      await close();
      await settle();
      if (via === 'scrolling away' && out === 'Escape') return;
      await expect(focused).toBeInViewport({ ratio: 0.9 });
      if (hold != null) expect(Math.abs(await place(mark) - hold), 'moved').toBeLessThan(3);
      if (mark === start && hold != null) await expect(start).toBeFocused();
    });
  }
}

test('shows the start of a tall entry on a phone', async ({ page, open, map, text, details }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(large());
  for (const id of ['Q', 'M2', 'T1']) {
    await item(map, id).click();
    await details.getByRole('button', { name: 'Show in the text' }).click();
    const start = text.locator(`[data-text="${id}"]`).getByRole('button').first();
    await expect(start).toBeFocused();
    await expect(start).toBeInViewport({ ratio: 1 });
    expect((await start.boundingBox()).y).toBeLessThan((await details.boundingBox()).y - 100);
    await details.getByRole('button', { name: 'Show on the map' }).click();
    await expect(item(map, id)).toBeInViewport();
    await details.getByRole('button', { name: 'Close', exact: true }).click();
  }
});
