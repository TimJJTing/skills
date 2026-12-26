import { test, expect, sample, item, showLine } from './report.js';

const only = (...items) => ({ items, journey: [] });
const glyphColor = card => card.locator('svg').first().evaluate(svg => getComputedStyle(svg.querySelector('g')).stroke);
const isGray = rgb => new Set(rgb.match(/\d+/g).slice(0, 3)).size === 1;

test('arranges the items in five layers, each check beside what it checks', async ({ open, map }) => {
  await open(sample());
  await expect(map.getByRole('heading', { level: 2 })).toHaveText([/^Want/, /^Question/, /^Answer/, /^Knowledge/, /^Ground/]);
  const layers = { Want: ['P', 'G'], Question: ['Q', 'C1', 'L2', 'O1'], Answer: ['M1', 'M2', 'M3'], Knowledge: ['K1'], Ground: ['F1', 'A2', 'T1'] };
  for (const [name, ids] of Object.entries(layers)) {
    for (const id of ids) await expect(item(map.getByRole('region', { name }), id), `${id} in ${name}`).toBeVisible();
  }
  for (const [check, target] of [['T1', 'A2'], ['O1', 'L2']]) {
    const a = await item(map, check).boundingBox(), b = await item(map, target).boundingBox();
    expect(a.y).toBe(b.y);
    expect(a.x - (b.x + b.width)).toBeLessThan(50);
  }
});

test('says exactly what an item is, and no more', async ({ open, map }) => {
  await open(sample());
  await expect(item(map, 'C2')).toHaveText('C2C2 Condition: Both parents sleep until 7 on those days too.Condition');
  await expect(item(map, 'F4')).toHaveText(/^F4F4 Fact: We have 400 euros left this month\.✓\sChecked$/);
  await expect(item(map, 'L2')).toHaveText(/windows\.Inherited limit · \?\sUnchecked$/);
  await expect(item(map, 'M1')).toHaveText(/back\.Your choice · ◐\sRests on something unchecked$/);
});

test.describe('state', () => {
  const says = (map, id, words) => expect(item(map, id), id).toContainText(words);

  test('follows the rules in order', async ({ open, map }) => {
    await open(sample());
    for (const id of ['F1', 'K1', 'L1']) await says(map, id, '✓ Checked');
    for (const id of ['A2', 'A3', 'L2']) await says(map, id, '? Unchecked');
    for (const id of ['M1', 'Q']) await says(map, id, '◐ Rests on something unchecked');
    await says(map, 'A1', '✕ Wrong, or rests on something wrong');
    await says(map, 'M3', '⊘ Wrong, or rests on something wrong');
    for (const id of ['P', 'G', 'C1', 'C2', 'L3', 'T1', 'O1']) {
      await expect(item(map, id), id).not.toContainText(/checked|wrong/i);
    }
  });

  test('passes doubt and error up through several items', async ({ open, map }) => {
    await open(only(
      { id: 'A1', kind: 'A', text: 'Doubtful.' },
      { id: 'A2', kind: 'A', text: 'Disproved.', wrong: true },
      { id: 'F1', kind: 'F', text: 'One.', rests: ['A1'] },
      { id: 'F2', kind: 'F', text: 'Two.', rests: ['F1'] },
      { id: 'K1', kind: 'K', text: 'Three.', rests: ['F2'] },
      { id: 'M1', kind: 'M', text: 'Four.', rests: ['K1'] },
      { id: 'A3', kind: 'A', text: 'Unchecked, but on wrong ground.', rests: ['A2'] },
      { id: 'M2', kind: 'M', text: 'Doubt and error.', rests: ['A1', 'A3'] },
    ));
    for (const id of ['F1', 'F2', 'K1', 'M1']) await says(map, id, 'Rests on something unchecked');
    for (const id of ['A3', 'M2']) await says(map, id, 'Wrong, or rests on something wrong');
  });

  test('survives items that rest on each other', async ({ open, map }) => {
    await open(only({ id: 'F1', kind: 'F', text: 'One.', rests: ['F2'] }, { id: 'F2', kind: 'F', text: 'Two.', rests: ['F1'] }));
    await says(map, 'F1', 'Checked');
  });

  test('treats a disproved notion as wrong, and a lifted limit as gone', async ({ open, map }) => {
    await open(only(
      { id: 'A1', kind: 'A', text: 'Too small.' },
      { id: 'F1', kind: 'F', text: 'Slept well in a smaller one.', disproves: ['A1'] },
      { id: 'L1', kind: 'L', mark: 'inherited', text: 'No pets.', lifted: 'the landlord, 3 May' },
      { id: 'M1', kind: 'M', text: 'Get a cat.', rests: ['L1'] },
    ));
    await says(map, 'A1', 'Disproved by F1');
    await says(map, 'A1', 'Wrong');
    await says(map, 'L1', 'Lifted');
    await expect(item(map, 'L1')).not.toContainText('Unchecked');
    await says(map, 'M1', 'Rests on nothing unchecked');
  });

  test('grays a method that is ruled out or fails, and says why', async ({ open, map }) => {
    await open(sample());
    await says(map, 'M2', 'Ruled out by L2');
    await says(map, 'M3', 'Fails L1');
    for (const id of ['M2', 'M3']) expect(isGray(await glyphColor(item(map, id))), id).toBe(true);
    for (const id of ['M1', 'F1', 'A2', 'A1']) expect(isGray(await glyphColor(item(map, id))), id).toBe(false);
  });

  test('shows in the outline too, without color', async ({ open, map }) => {
    await open(sample());
    const outlines = [];
    for (const id of ['F1', 'A2', 'M1', 'A1', 'C1', 'M2']) {
      outlines.push(await item(map, id).locator('svg g').first().evaluate(g => {
        const s = getComputedStyle(g);
        return `${s.strokeWidth} ${s.strokeDasharray}`;
      }));
    }
    expect(new Set(outlines).size).toBe(outlines.length);
  });
});

test.describe('before anything is selected', () => {
  test('emphasises what the choice stands on', async ({ open, map }) => {
    await open(sample());
    await expect(item(map, 'M1')).toContainText('Your choice');
    const border = id => item(map, id).evaluate(e => getComputedStyle(e).borderTopColor);
    const plain = await border('F4');
    for (const id of ['K1', 'F1', 'F2', 'F3', 'A2', 'A3']) expect(await border(id), id).not.toBe(plain);
    for (const id of ['F5', 'C1', 'M2']) expect(await border(id), id).toBe(plain);
  });

  test('lists the unchecked items under the choice', async ({ open, details }) => {
    await open(sample());
    await expect(details).toContainText('4 checked and 2 unchecked items');
    await expect(details.getByRole('listitem')).toHaveText([/kids will settle/, /parents can sleep/]);
  });

  test('says when there is no choice', async ({ open, details }) => {
    const data = sample();
    delete data.chosen;
    delete data.because;
    await open(data);
    await expect(details).toContainText('No method chosen yet');
  });
});

test.describe('selecting an item', () => {
  const group = (details, name) => details.getByRole('list', { name }).getByRole('listitem');

  test('shows its details, what it rests on, and everything that falls with it', async ({ open, map, details }) => {
    await open(sample());
    await item(map, 'K1').click();
    await expect(details).toContainText('Stops holding if: the sweeper');
    await expect(group(details, 'Rests on')).toHaveText([/^F1/, /^F2/]);
    await expect(group(details, 'If this is wrong, these fall too')).toHaveText([/^Q/, /^M1/, /^M2/]);
    await item(map, 'F1').click();
    await expect(details).toContainText('Evidence: sleep diary, two weeks');
    await expect(group(details, 'If this is wrong, these fall too')).toHaveText([/^Q/, /^C1/, /^M1/, /^M2/, /^K1/]);
    await item(map, 'F1').click();
    await expect(details).toContainText('What your choice stands on');
  });

  test('shows every other kind of ref from both ends', async ({ open, map, details }) => {
    await open(sample());
    for (const [id, name, other] of [
      ['T1', 'Checks', 'A2'], ['A2', 'Checked by', 'T1'], ['O1', 'Checks', 'L2'], ['L2', 'Still open', 'O1'],
      ['M2', 'Ruled out by', 'L2'], ['L2', 'Rules out', 'M2'], ['M3', 'Fails', 'L1'], ['L1', 'Failed by', 'M3'],
      ['F5', 'Disproves', 'A1'], ['A1', 'Disproved by', 'F5'],
    ]) {
      await item(map, id).click();
      await expect(group(details, name), `${id}: ${name}`).toHaveText([new RegExp(`^${other}`)]);
    }
  });

  test('works from the keyboard and keeps the focus somewhere useful', async ({ page, open, map, details }) => {
    await open(sample());
    await item(map, 'K1').focus();
    await page.keyboard.press('Enter');
    await expect(item(map, 'K1')).toBeFocused();
    await expect(item(map, 'K1')).toHaveAttribute('aria-pressed', 'true');
    await item(details, 'F1').focus();
    await page.keyboard.press('Enter');
    await expect(details.getByRole('heading', { name: /The kids woke at about 6/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(item(map, 'F1')).toHaveAttribute('aria-pressed', 'false');
    await expect(item(map, 'K1')).toBeFocused();
  });

  test('gives a screen reader the kind, full statement and state', async ({ open, map }) => {
    await open(sample());
    await expect(item(map, 'A2')).toHaveAccessibleName(/^A2 Assumption: The kids will settle in the smaller back room\. .*Unchecked/);
  });
});

test('the details give the state of every item they list', async ({ open, map, details }) => {
  await open(sample());
  await expect(item(details, 'A2')).toHaveAccessibleName(/back room\. .*Unchecked/);
  await item(map, 'M1').click();
  await expect(details.getByRole('list', { name: 'Rests on' }).getByRole('listitem')).toContainText([/^K1.*✓\sChecked/, /^F3.*✓\sChecked/]);
  await expect(details.getByRole('list', { name: 'Assumes' }).getByRole('listitem')).toContainText([/^A2.*\?\sUnchecked/, /^A3.*\?\sUnchecked/]);
  await item(map, 'L2').click();
  await expect(item(details, 'M2')).toContainText('Ruled out by L2');
});

test('never claims checked support for a method that rests on nothing', async ({ open, map }) => {
  await open(only({ id: 'M1', kind: 'M', text: 'Do a thing.' }));
  await expect(item(map, 'M1')).not.toContainText('checked items');
});

test('the details have icon buttons in the corners, with a hint on hover and focus', async ({ page, open, map, details }) => {
  await open(sample());
  await item(map, 'K1').click();
  const button = name => details.getByRole('button', { name, exact: true });
  const panel = await details.boundingBox(), title = await details.getByRole('heading', { level: 2 }).boundingBox();
  const [toMap, toText, close] = await Promise.all(['Show on the map', 'Show in the text', 'Close'].map(n => button(n).boundingBox()));
  for (const b of [toMap, toText, close]) {
    expect(b.width).toBeLessThan(40);
    expect(b.y).toBe(toMap.y);
    expect(b.y - panel.y).toBeLessThan(20);
  }
  expect(toMap.x - panel.x).toBeLessThan(20);
  expect(toText.x).toBeGreaterThan(toMap.x);
  expect(panel.x + panel.width - close.x - close.width).toBeLessThan(20);
  for (const name of ['Show on the map', 'Show in the text', 'Close']) {
    const hint = button(name).getByText(name);
    await page.mouse.move(0, 0);
    await expect(hint).toBeHidden();
    await button(name).hover();
    await expect(hint).toBeVisible();
    const h = await hint.boundingBox();
    expect(h.y + h.height, 'covers the title').toBeLessThanOrEqual(title.y);
    expect(h.x >= toText.x + toText.width && h.x + h.width <= close.x, 'covers an icon').toBe(true);
  }
  await page.mouse.move(0, 0);
  await item(details, 'F1').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(button('Close').getByText('Close')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(item(map, 'K1')).toBeFocused();
});

test('includes what others need when its direct or indirect support falls', async ({ open, map, details }) => {
  const data = sample();
  data.items.find(x => x.id === 'F6').rests = ['F3'];
  await open(data);
  const falls = details.getByRole('list', { name: 'If this is wrong, these fall too' });
  for (const id of ['F6', 'F3']) {
    await item(map, id).click();
    await expect(falls).toContainText('What others need: ' + data.others.text);
  }
  await expect(item(falls, 'F6')).toBeVisible();
  await item(map, 'F1').click();
  await expect(falls).not.toContainText('What others need');
});

test('uses the unavailable icon for ruled-out and failed methods in every view', async ({ page, open, map, line, text, details }) => {
  const data = sample();
  data.journey.push({ direction: 'across', ask: 'Which option fails?', from: ['M2'], to: ['M3'] });
  await open(data);
  for (const id of ['M2', 'M3']) {
    await expect(item(map, id)).toContainText('⊘');
    await expect(item(text, id)).toContainText('⊘');
    await item(map, id).click();
    await expect(details.locator('p').first()).toContainText('⊘');
    await expect(details.locator('p').first()).not.toContainText('✓');
  }
  await showLine(page);
  for (const id of ['M2', 'M3']) await expect(item(line, id)).toContainText('⊘');
});
