import { readFileSync } from 'node:fs';
import { test, expect, sample, item, showLine } from './report.js';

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
    await showLine(page);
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

test.describe('an agent that slips up', () => {
  test('still gets the problem and goal in place when they are numbered', async ({ page, open, map, text, details }) => {
    await open({ items: [{ id: 'P1', kind: 'P', text: 'Deployments break.' }, { id: 'G1', kind: 'G', text: 'Quiet weekends.' }], journey: [] });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deployments break.');
    await expect(page.getByRole('banner')).toContainText('Quiet weekends.');
    await item(map, 'P1').click();
    await details.getByRole('button', { name: 'Show in the text' }).click();
    await expect(item(text, 'P1')).toBeFocused();
  });

  test('is told about a second problem, goal or question', async ({ page, open }) => {
    await open({ items: [{ id: 'P', kind: 'P', text: 'One.' }, { id: 'P2', kind: 'P', text: 'Two.' }], journey: [] });
    await expect(page.getByRole('alert')).toContainText('P2 is a second Problem');
  });

  test('gets a warning and no script error when no item is usable', async ({ page, open }) => {
    await open({ items: [{ id: 'R1', kind: 'R', text: 'Some reason.' }], journey: [] });
    await expect(page.getByRole('alert')).toContainText('R1 has an unknown kind');
    await open({ items: [], journey: [] });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thinking report');
  });
});

test('warns about malformed entries and still reports missing refs', async ({ page, open, map }) => {
  await open({
    items: [null, { kind: 'F', text: 'No ID.' }, { id: 'M1', kind: 'M', text: 'Try it.', rests: ['F9'] }],
    journey: [null, { direction: 1 }, { direction: 'start', to: ['M1'] }],
  });
  const alert = page.getByRole('alert');
  for (const fault of ['Item 1', 'Item 2', 'Journey entry 1', 'Journey entry 2', 'M1 refers to F9']) {
    await expect(alert).toContainText(fault);
  }
  await expect(item(map, 'M1')).toBeVisible();
  await open({ items: [null] });
  await expect(alert).toContainText('Item 1');
});

test('the example in the skill makes a sound report that shows every field', async ({ page, open, text, map }) => {
  const guide = readFileSync(new URL('../../skills/thinking/socrates-wraps-up/references/visual-report.md', import.meta.url), 'utf8');
  const data = JSON.parse(guide.match(/```json\n([\s\S]*?)```/)[1]);
  await open(data);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const kinds = { P: 'Problem', G: 'Goal', Q: 'Question', F: 'Fact', K: 'Knowledge', A: 'Assumption',
    L: 'Limit', C: 'Condition', M: 'Method', T: 'Small test', O: 'Still open' };
  const labels = { evidence: 'Evidence', stops: 'Stops holding if', check: 'To check', setBy: 'Set by',
    lifted: 'Lifted', settled: 'Settled', goAheadIf: 'Go ahead if', stopIf: 'Stop if', ifUnclear: 'If unclear', result: 'Result' };
  const refs = { checks: 'Checks', ruledOutBy: 'Ruled out by', fails: 'Fails' };
  for (const { id, kind, text: statement, ...fields } of data.items) {
    const entry = text.locator(`[data-text="${id}"]`);
    await expect(item(map, id)).toHaveAccessibleName(new RegExp(`^${id} ${kinds[kind]}:`));
    await expect(item(entry, id)).toHaveAttribute('title', statement);
    await expect(entry).toContainText(statement.replace(/\.$/, ''));
    for (const [key, value] of Object.entries(fields)) {
      if (key in labels) await expect(entry.locator('.notes')).toContainText(labels[key] + ': ' + value);
      else if (key === 'was' || key === 'mark') await expect(entry).toContainText(key === 'was' ? `(was ${value})` : `(${value})`);
      else if (key === 'wrong') await expect(entry.locator('.statement s')).toHaveCount(value ? 1 : 0);
      else {
        expect(['rests', 'disproves', ...Object.keys(refs)]).toContain(key);
        for (const target of value) {
          const reversed = key === 'disproves';
          const source = reversed ? text.locator(`[data-text="${target}"]`) : entry;
          const label = reversed ? 'Disproved by' : refs[key] || (target.startsWith('A') ? 'Assumes' : 'Rests on');
          await expect(item(source.locator('.notes li').filter({ hasText: label + ':' }), reversed ? id : target)).toBeVisible();
        }
      }
    }
  }
  await expect(text).toContainText(data.stopped);
  const others = text.locator('.intro li').filter({ hasText: 'What others need:' });
  await expect(others).toContainText(data.others.text);
  for (const id of data.others.rests) await expect(item(others, id)).toBeVisible();
  const choice = text.locator('#choice + .meaning + p');
  await expect(item(choice, data.chosen)).toBeVisible();
  await expect(choice).toContainText(data.because);
  await expect(text.locator('p').filter({ hasText: 'Next step:' })).toContainText(data.next);
  const moves = text.locator('ol li');
  await expect(moves).toHaveCount(data.journey.length - 1);
  for (const [i, move] of data.journey.entries()) {
    const line = i ? moves.nth(i - 1) : text.locator('p').filter({ hasText: 'Started with:' });
    if (move.gap) {
      await expect(line).toHaveText('Earlier moves not recorded');
      continue;
    }
    if (move.direction === 'start') await expect(line).toContainText(data.start);
    else {
      await expect(line.locator('.direction')).toHaveText(new RegExp(move.direction, 'i'));
      await expect(line).toContainText(move.ask || 'Test result: “' + move.result + '”');
    }
    const ids = [...(move.from || []), ...move.to];
    if (ids.includes('choice')) await expect(line).toContainText(data.because);
    const shown = await line.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label').split(' ')[0]));
    expect(shown).toEqual(ids.map(id => id === 'choice' ? data.chosen : id));
  }
});
