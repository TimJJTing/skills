import { test, expect, sample, item, showLine } from './report.js';
import { large } from './large.js';

test('switches between the map and the journey line', async ({ page, open, map, line }) => {
  await open(sample());
  await expect(map).toBeVisible();
  await expect(line).toBeHidden();
  await showLine(page);
  await expect(map).toBeHidden();
  await expect(line).toBeVisible();
  await expect(page.getByRole('button', { name: 'How you got here' })).toHaveAttribute('aria-pressed', 'true');
});

test('tells the journey in order, from the opening words to here', async ({ page, open, line }) => {
  await open(sample());
  await showLine(page);
  await expect(line.getByRole('columnheader')).toHaveText([
    /Start.*“We need a bigger flat/, /1\. ↑ Climb.*What would a bigger flat give you\?/, /2\. ↓ Dive/, /3\. → Across/,
    /4\. ↑ Climb/, /5\. ↑ Climb/, /6\. ↓ Dive/, /7\. ↓ Dive/, /8\. → Across.*cheapest way/,
  ]);
  await expect(line).toContainText(/You are here/);
  await expect(line).toContainText('Swap the bedrooms from Monday 4');
  for (const id of ['M3', 'P', 'G', 'F5', 'L3', 'A3', 'T1']) await expect(item(line, id), id).toBeVisible();
});

test('puts later moves further right, and higher layers further up', async ({ page, open, line }) => {
  await open(sample());
  await showLine(page);
  const at = async id => item(line, id).boundingBox();
  const [m3, g, a1, f5, k1, q, t1] = await Promise.all(['M3', 'G', 'A1', 'F5', 'K1', 'Q', 'T1'].map(at));
  const right = [m3, g, a1, f5, k1, q, t1].map(b => b.x);
  expect(right).toEqual([...right].sort((a, b) => a - b));
  const down = [g, q, m3, k1, a1].map(b => b.y);
  expect(down).toEqual([...down].sort((a, b) => a - b));
});

test('marks gaps, and quotes a test result as one', async ({ page, open, line, text }) => {
  const data = large();
  data.journey.push({ result: 'they wrote 38 percent less', direction: 'across', from: ['T1'], to: ['F9'] });
  await open(data);
  await expect(text).toContainText('Earlier moves not recorded');
  await expect(text).toContainText('Test result: “they wrote 38 percent less”');
  await showLine(page);
  await expect(line).toContainText('Earlier moves not recorded');
  await expect(line).toContainText('Test result: “they wrote 38 percent less”');
});

test('selects an item from the journey', async ({ page, open, line, map, details }) => {
  await open(sample());
  await showLine(page);
  await item(line, 'F5').click();
  await expect(details).toContainText('both parents were there');
  await details.getByRole('button', { name: 'Show on the map' }).click();
  await expect(map).toBeVisible();
  await expect(item(map, 'F5')).toBeFocused();
});

test('fits a normal session on a normal screen, and keeps long statements short', async ({ page, open, line }) => {
  await open(sample());
  await showLine(page);
  expect((await line.boundingBox()).width).toBeGreaterThan(1300);
  expect((await item(line, 'Q').boundingBox()).height).toBeLessThan(200);
  const scroller = line.getByRole('group', { name: /^Moves/ });
  expect(await scroller.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await expect(item(line, 'Q')).toHaveAccessibleName(/within 400 euros and the landlord's rules\./);
});

test('names where a move came from when no earlier move reached it', async ({ page, open, line }) => {
  const data = sample();
  data.journey.splice(1, 6, { gap: true });
  await open(data);
  await showLine(page);
  const move = line.getByRole('columnheader', { name: /^1\. ↓ Dive/ });
  await expect(move).toContainText('From');
  await expect(item(move, 'M1')).toBeVisible();
  await expect(line.getByRole('columnheader', { name: /^2\./ })).not.toContainText('From');
});

test('distinguishes the choice from the method and links both to the same item', async ({ page, open, line, text, details, map }) => {
  const data = sample();
  data.journey = [
    { direction: 'start', to: ['M1'] },
    { direction: 'across', from: ['M1'], ask: 'Which will you try?', to: ['choice'] },
  ];
  await open(data);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(text.locator('ol li')).toContainText('Choice: Swap the bedrooms');
  await expect(text.locator('ol li')).toContainText(data.because);
  await showLine(page);
  await expect(line.locator('p').filter({ hasText: 'You are here:' })).toContainText(data.because);
  const cards = line.getByRole('table').getByRole('button', { name: /^M1\b/ });
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).not.toContainText(data.because);
  await expect(cards.last()).toContainText(data.because);
  await cards.last().click();
  await expect(details).toContainText(data.because);
  await details.getByRole('button', { name: 'Show on the map' }).click();
  await expect(item(map, 'M1')).toBeFocused();
  delete data.chosen;
  await open(data);
  await expect(page.getByRole('alert')).toContainText('choice');
});
