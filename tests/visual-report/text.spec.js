import { test, expect, sample, item } from './report.js';

test('has every section of the text page that applies', async ({ open, text }) => {
  await open(sample());
  await expect(text.getByRole('heading', { level: 3 })).toHaveText(
    ['Facts', 'Knowledge', 'Assumptions', 'Limits', 'Question', 'Methods', 'Choice', 'Small test', 'Still open', 'Journey']);
  await open({ next: 'Ask.', items: [{ id: 'A1', kind: 'A', text: 'It will not change.' }], journey: [] });
  await expect(text.getByRole('heading', { level: 3 })).toHaveText(['Assumptions', 'Choice', 'Journey']);
});

test('gives each detail and the full statement of each ref', async ({ open, text }) => {
  await open(sample());
  const flat = (await text.innerText()).replace(/\s+/g, ' ');
  for (const part of [
    'Goal: Everyone sleeps until 7 on weekdays.',
    'What others need: The kids want to stay in the same room. The kids like sharing a room F6',
    'Evidence: sleep diary, two weeks.',
    'F6 ✓ (was A4) The kids like sharing a room.',
    'Stops holding if: the sweeper\'s route or time changes.',
    'To check: one parent sleeps there on a weekday.',
    'Disproved by: The kids slept until 7:30 all week in their grandparents\' smaller flat F5',
    'We may not change anything on the windows (inherited). Set by: the landlord.',
    'Rests on: We have 400 euros left this month F4',
    'Assumes: The kids will settle in the smaller back room A2',
    'Ruled out by: We may not change anything on the windows L2',
    'Fails: We can spend at most 400 euros on this L1',
    'because it uses the quiet room we already have',
    'Go ahead if: the kids sleep until 7 on four days.',
    'Stop if: they wake before 6:30 twice.',
    'If unclear: run it for one more week.',
    'Started with: “We need a bigger flat.',
    'You are here: Swap bedrooms for five nights, by 8 January, at no cost T1',
    'Next step: Swap the bedrooms from Monday 4',
  ]) expect(flat).toContain(part);
});

test('shows what came back from a test', async ({ open, text }) => {
  const data = sample();
  Object.assign(data.items.find(x => x.id === 'T1'), { result: 'they slept until 7 on five days' });
  Object.assign(data.items.find(x => x.id === 'O1'), { settled: 'the landlord allows it' });
  Object.assign(data.items.find(x => x.id === 'L2'), { lifted: 'the landlord, 9 January' });
  await open(data);
  await expect(text).toContainText('Result: they slept until 7 on five days.');
  await expect(text).toContainText('Settled: the landlord allows it.');
  await expect(text).toContainText('Lifted: the landlord, 9 January.');
});

test('shows each ref in its item’s shape and color, and selects the item', async ({ page, open, text, map, details }) => {
  await open(sample());
  const look = e => e.locator('svg').evaluate(svg => {
    const g = svg.querySelector('g');
    return g.innerHTML + getComputedStyle(g).stroke + getComputedStyle(g).strokeDasharray;
  });
  const ref = text.getByRole('listitem').filter({ hasText: /^Assumes: The kids will settle/ }).getByRole('button');
  expect(await look(ref)).toBe(await look(item(map, 'A2')));
  await expect(ref).toHaveAccessibleName(/^A2 Assumption, unchecked/i);
  await ref.click();
  await expect(details.getByRole('heading', { name: /kids will settle/ })).toBeInViewport();
  await expect(item(map, 'A2')).toHaveAttribute('aria-pressed', 'true');
  await details.getByRole('button', { name: 'Show on the map' }).click();
  await expect(item(map, 'A2')).toBeInViewport();
  await details.getByRole('button', { name: 'Show in the text' }).click();
  await expect(text.getByText('To check: the small test')).toBeInViewport();
});

test('never puts a check mark on a method that is ruled out', async ({ open, text }) => {
  await open(sample());
  const m2 = item(text, 'M2');
  await expect(m2).toHaveText('M2⊘');
  await expect(m2).toHaveAccessibleName(/^M2 Method, ruled out by L2, rests on nothing unchecked/);
});

test('lists what the goal rests on', async ({ open, text }) => {
  const data = sample();
  data.items.find(x => x.id === 'G').rests = ['A2'];
  await open(data);
  await expect(text.getByRole('listitem').filter({ hasText: /^Goal:/ })).toContainText('Assumes: The kids will settle in the smaller back room');
});
