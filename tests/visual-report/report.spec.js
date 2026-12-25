import { readFileSync } from 'node:fs';
import { test, expect, sample, item } from './report.js';

test.describe('opening the report', () => {
  test('gives the problem, goal, choice and next step first', async ({ page, open }) => {
    await open(sample());
    const top = page.getByRole('banner');
    await expect(top.getByRole('heading', { level: 1 })).toHaveText(/^The kids wake at 6 every weekday/);
    await expect(top).toContainText('Everyone sleeps until 7 on weekdays.');
    await expect(top).toContainText('Swap the bedrooms, so the kids sleep at the back.');
    await expect(top).toContainText('Swap the bedrooms from Monday 4 to Friday 8 January');
    await expect(page).toHaveTitle(/The kids wake at 6 every weekday/);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('says so when no method is chosen and the session stopped early', async ({ page, open }) => {
    await open({
      start: 'I want to quit.', next: 'Ask for the numbers.', stopped: 'Stopped at step 4',
      items: [{ id: 'P', kind: 'P', text: 'Work drains me.' }, { id: 'A1', kind: 'A', text: 'It will not change.' }],
      journey: [{ direction: 'start', to: ['P'] }],
    });
    await expect(page.getByRole('banner')).toContainText('No method chosen yet');
    await expect(page.getByRole('banner')).toContainText('Stopped at step 4');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('private text', () => {
  const nasty = '</script></plaintext><!--<script><img src="https://example.com/x.png" onerror="window.hacked=1"><b>bold</b> &amp; "quoted" \\ [F1]';

  test('shows markup as text, wherever it appears', async ({ page, open, map, text }) => {
    const data = sample();
    for (const key of ['start', 'next', 'because']) data[key] = nasty;
    data.others.text = nasty;
    for (const x of data.items) for (const key of Object.keys(x)) {
      if (typeof x[key] === 'string' && !['id', 'kind', 'mark'].includes(key)) x[key] = nasty;
    }
    for (const move of data.journey) if (move.ask) move.ask = nasty;
    await open(data);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nasty);
    await expect(item(map, 'F1')).toContainText(nasty);
    await expect(text).toContainText(nasty);
    await expect(page.locator('img, b:text-is("bold")')).toHaveCount(0);
    expect(await page.evaluate(() => window.hacked)).toBeUndefined();
  });

  test('loads nothing, and cannot', async ({ page, open }) => {
    const requests = [];
    page.on('request', r => requests.push(r.url()));
    await open(sample());
    await page.getByRole('button', { name: 'How you got here' }).click();
    expect(requests.filter(url => !url.endsWith('/report.html'))).toEqual([]);
    const refused = await page.evaluate(() => new Promise(done => {
      addEventListener('securitypolicyviolation', e => done(e.blockedURI));
      document.body.append(Object.assign(new Image(), { src: 'https://example.com/x.png' }));
    }));
    expect(refused).toBe('https://example.com/x.png');
  });
});

test.describe('a broken report', () => {
  test('warns about data it cannot read', async ({ page, open }) => {
    await open('{"items": [');
    await expect(page.getByRole('alert')).toContainText('can’t be read');
  });

  test('warns about each ref to a missing item', async ({ page, open }) => {
    const data = sample();
    data.items.find(x => x.id === 'M1').rests.push('F9');
    data.journey[2].to.push('A8');
    await open(data);
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('M1 refers to F9');
    await expect(alert).toContainText('Move 2 refers to A8');
  });

  test('warns about two items with one ID', async ({ page, open }) => {
    const data = sample();
    data.items.push({ id: 'F1', kind: 'F', text: 'Something else.' });
    await open(data);
    await expect(page.getByRole('alert')).toContainText('F1 is used for more than one item');
  });
});

test('the example in the skill makes a sound report that shows every field', async ({ page, open, text }) => {
  const guide = readFileSync(new URL('../../skills/thinking/socrates-wraps-up/references/visual-report.md', import.meta.url), 'utf8');
  const example = guide.match(/```json\n([\s\S]*?)```/)[1];
  await open(example);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const flat = (await text.innerText()).replace(/\s+/g, ' ');
  const skip = ['id', 'kind', 'direction'];
  JSON.parse(example, (key, value) => {
    if (typeof value === 'string' && !skip.includes(key)) expect(flat, key).toContain(value.replace(/\.$/, ''));
    return value;
  });
});
