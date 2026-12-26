import { test, expect, sample, item, showLine } from './report.js';
import { large } from './large.js';

test('keeps the legend available without pushing the first items off a phone screen', async ({ page, open, map }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await open(sample());
  const legend = page.getByRole('button', { name: 'Legend', exact: true });
  const shapes = page.getByRole('list', { name: 'Shapes' });
  await expect(legend).toHaveAttribute('aria-expanded', 'false');
  await expect(shapes).toBeHidden();
  await expect(item(map, 'G')).toBeInViewport({ ratio: 1 });
  await legend.click();
  await expect(legend).toHaveAttribute('aria-expanded', 'true');
  await expect(shapes).toBeVisible();
  await legend.click();
  await expect(item(map, 'G')).toBeInViewport({ ratio: 1 });
});

test('omits empty layers and the unused legend when a session stops early', async ({ page, open, map, text }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await open({ stopped: 'Stopped at step 2', items: [{ id: 'P', kind: 'P', text: 'Work drains me.' }] });
  await expect(map.getByRole('heading')).toHaveText([/^Want/]);
  await expect(page.getByRole('button', { name: 'Legend', exact: true })).toBeHidden();
  await expect(text.getByRole('navigation')).toHaveCount(0);
  await expect(text.getByRole('heading', { level: 3 })).toHaveText(['Choice']);
});

test('gives the problem and goal the full width of the question together', async ({ page, open, map }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(large());
  const at = id => item(map, id).boundingBox();
  const [p, g, q] = await Promise.all(['P', 'G', 'Q'].map(at));
  expect(p.y).toBe(g.y);
  expect(Math.abs(p.x - q.x)).toBeLessThan(1);
  expect(Math.abs(g.x + g.width - q.x - q.width)).toBeLessThan(1);
  check(await measure(map));
});

// Everything the eye would catch, measured in the page.
const measure = view => view.evaluate(root => {
  const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
  const cards = [...root.querySelectorAll('button')].map(e => ({ id: e.getAttribute('data-id'), ...box(e) }));
  const texts = [...root.querySelectorAll('h2, button span, p')].filter(e => e.textContent.trim() && e.getBoundingClientRect().width > 2).map(e => ({ text: e.textContent, ...box(e) }));
  const spill = [...root.querySelectorAll('button')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent);
  const lines = [...root.querySelectorAll('path[data-from]')].filter(p => getComputedStyle(p).display !== 'none').map(p => {
    const m = p.getScreenCTM(), points = [];
    for (let d = 0, end = p.getTotalLength(); d <= end; d += 2) {
      const q = p.getPointAtLength(d).matrixTransform(m);
      points.push([q.x, q.y]);
    }
    return { from: p.dataset.from, to: p.dataset.to, width: parseFloat(getComputedStyle(p).strokeWidth), points };
  });
  return { cards, texts, spill, lines };
});

const inside = ([x, y], b, by = 1) => x > b.x + by && x < b.r - by && y > b.y + by && y < b.b - by;
const touches = ([x, y], b) => x > b.x - 9 && x < b.r + 9 && y > b.y - 9 && y < b.b + 9;

function check({ cards, texts, spill, lines }) {
  expect(spill, 'text that spills out of its card').toEqual([]);
  const overlaps = cards.flatMap((a, i) => cards.slice(i + 1)
    .filter(b => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1).map(b => `${a.id} and ${b.id}`));
  expect(overlaps, 'cards that overlap').toEqual([]);
  const through = lines.flatMap(l => [...cards, ...texts].filter(b => l.points.some(p => inside(p, b))).map(b => `${l.from}-${l.to} through ${b.id || b.text}`));
  expect(through, 'lines through cards or text').toEqual([]);
}

for (const [size, data] of [['small', sample], ['large', large]]) {
  for (const width of [1920, 1440, 1100, 760, 360]) {
    test(`a ${size} map is clean at ${width} px`, async ({ page, open, map }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(data());
      check(await measure(map));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'page scrolls sideways').toBeLessThanOrEqual(width);
      await item(map, 'Q').click();
      check(await measure(map));
    });
  }

  test(`a ${size} journey line is clean`, async ({ page, open, line }) => {
    await open(data());
    await showLine(page);
    const m = await measure(line);
    check(m);
    expect(m.lines.length).toBeGreaterThan(5);
  });

  test(`lines to different items never merge in a ${size} map`, async ({ open, map }) => {
    await open(data());
    for (const select of [null, 'Q', 'F1']) {
      if (select) await item(map, select).click();
      const { lines } = await measure(map);
      const merged = new Set();
      lines.forEach((a, i) => lines.slice(i + 1).forEach(b => {
        if (a.to === b.to || (a.from === 'Q' && b.from === 'Q')) return;
        const shared = a.points.filter(p => b.points.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5)).length;
        if (shared > 5) merged.add(`${a.from}-${a.to} and ${b.from}-${b.to}`);
      }));
      expect([...merged], `selected: ${select}`).toEqual([]);
    }
  });
}

test('draws each ref from one item to the other, and the choice’s support heavier', async ({ open, map }) => {
  await open(sample());
  const { cards, lines } = await measure(map);
  const card = id => cards.find(c => c.id === id);
  for (const ref of ['M1-K1', 'M1-F3', 'M1-A2', 'M1-A3', 'K1-F1', 'K1-F2', 'C1-F1', 'M2-L2', 'M3-L1', 'T1-A2', 'O1-L2', 'F5-A1']) {
    const [from, to] = ref.split('-'), l = lines.find(l => l.from === from && l.to === to);
    expect(l, ref).toBeTruthy();
    expect(touches(l.points[0], card(from)), `${ref} starts at ${from}`).toBe(true);
    expect(touches(l.points.at(-1), card(to)), `${ref} ends at ${to}`).toBe(true);
  }
  const width = (from, to) => lines.find(l => l.from === from && l.to === to).width;
  for (const [from, to] of [['M1', 'K1'], ['M1', 'A3'], ['K1', 'F2']]) expect(width(from, to)).toBeGreaterThan(width('C1', 'F1'));
});

test('shows only the lines that matter for a selected item', async ({ open, map }) => {
  await open(sample());
  await item(map, 'K1').click();
  const { lines } = await measure(map);
  expect(lines.map(l => `${l.from}-${l.to}`).sort()).toEqual(['K1-F1', 'K1-F2', 'M1-K1', 'M2-K1', 'Q-K1']);
});

test('lays the map out again when the window changes', async ({ page, open, map }) => {
  await open(large());
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(200);
  check(await measure(map));
});

test('never draws another item’s support as if it were the choice’s', async ({ page, open, map }) => {
  const color = (from, to) => map.locator(`path[data-from="${from}"][data-to="${to}"]`).getAttribute('stroke');
  const legend = page.getByRole('list', { name: 'Lines', exact: true });
  await open(sample());
  const support = await color('M1', 'K1');
  await expect(legend).not.toContainText('selected', { useInnerText: true });
  await item(map, 'M3').click();
  expect(await color('M3', 'A1')).not.toBe(support);
  await expect(legend).toContainText('Linked to the selected item', { useInnerText: true });
  await item(map, 'K1').click();
  expect(await color('M1', 'K1')).toBe(support);
  expect(await color('M2', 'K1')).not.toBe(support);
  const data = sample();
  delete data.chosen;
  await open(data);
  await expect(legend).not.toContainText('Under your choice');
});

test('keeps the choice’s lines on top where lines share an arrow', async ({ open, map }) => {
  await open(sample());
  await item(map, 'K1').click();
  const order = await map.locator('path[data-to="K1"]').evaluateAll(all => all.map(e => e.dataset.from));
  expect(order.at(-1)).toBe('M1');
});
