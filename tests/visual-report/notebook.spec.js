import { test, expect, sample, contrast } from './report.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const guide = new URL('../../skills/thinking/thinking-guide/', import.meta.url);
const read = path => readFileSync(path, 'utf8');
const example = () => JSON.parse(read(new URL('references/notebook.md', guide)).split('```json')[1].split('```')[0]);

test.use({ hasTouch: true });

async function fromDisk(page, file) {
  // WebKit's offline mode also blocks file URLs. Block network traffic separately.
  await page.route(/^https?:/, route => route.abort());
  await page.goto(pathToFileURL(file).href);
}

async function open(page, info, data = example()) {
  const file = info.outputPath('original.html');
  const template = read(new URL('assets/notebook.html', guide));
  writeFileSync(file, template + (typeof data === 'string' ? data : JSON.stringify(data)));
  await fromDisk(page, file);
  return file;
}

test('the notebook follows the visual report in light and dark mode', async ({ page, open: openReport }, info) => {
  const appearance = async card => ({
    page: await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
    heading: await page.getByRole('heading', { level: 1 }).evaluate(el => {
      const { color, fontFamily, fontSize, fontWeight } = getComputedStyle(el);
      return { color, fontFamily, fontSize, fontWeight };
    }),
    card: await card.evaluate(el => {
      const { backgroundColor, color, borderRadius } = getComputedStyle(el);
      return { backgroundColor, color, borderRadius };
    }),
  });
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({ colorScheme });
    await openReport(sample());
    const report = await appearance(page.getByRole('region', { name: 'What it stands on' }).getByRole('button').first());
    await open(page, info);
    const step = page.getByRole('region', { name: 'Recommended path' }).getByRole('button').first();
    expect(await appearance(step)).toEqual(report);
  }
});

test('legend symbols and text stay legible across all traditions and themes', async ({ page }, info) => {
  const data = example();
  for (const [skill, term, tradition] of [
    ['find-patterns', 'Pattern Recognition', 'Computational thinking'],
    ['find-goal', 'Goal clarification', 'Reasoning'],
    ['socrates-asks', 'Socratic interview', 'Socratic questioning'],
  ]) {
    data.steps.push({ ...data.steps[1], id: skill, skill, term, tradition, next: [] });
    data.alternatives.push(skill);
  }
  await open(page, info, data);
  await page.getByRole('button', { name: 'Legend' }).click();
  const legend = page.getByRole('group', { name: 'Map legend' });
  for (const step of data.steps) await expect(legend).toContainText(step.tradition);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const pairs = await legend.locator('.gl path').evaluateAll(paths => paths.map(path => {
      const { stroke, fill } = getComputedStyle(path);
      return [stroke, fill];
    }));
    expect(pairs).toHaveLength(7);
    for (const [stroke, fill] of pairs) expect(contrast(stroke, fill)).toBeGreaterThanOrEqual(3);
    const background = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
    const ink = await legend.getByRole('list').first().evaluate(el => getComputedStyle(el).color);
    expect(contrast(ink, background)).toBeGreaterThanOrEqual(4.5);
  }
});

test('Tab reaches the views, legend, download, steps and branches', async ({ page }, info) => {
  await open(page, info);
  const missing = new Set(await page.getByRole('button').allTextContents());
  for (let i = 0; i < 16 && missing.size; i++) {
    await page.keyboard.press('Tab');
    missing.delete(await page.evaluate(() => document.activeElement.textContent));
  }
  expect([...missing]).toEqual([]);
});

test('Tab reaches every edit field and Escape returns to the selected step', async ({ page }, info) => {
  await open(page, info);
  const step = page.getByRole('button', { name: /^S2.*Define/ });
  await step.press('Enter');
  for (const label of ['Progress', 'Observations and notes', 'Decision', 'Trial results']) {
    await page.keyboard.press('Tab');
    await expect(page.getByLabel(label)).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(step).toBeFocused();
});

test('switching to history and back keeps the selected step and unsaved notes', async ({ page }, info) => {
  await open(page, info);
  const step = page.getByRole('button', { name: /^S2.*Define/ });
  await step.click();
  const note = '入口で待つ\nThe visitor paused at the entrance.';
  await page.getByLabel('Observations and notes').fill(note);
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.getByText('No earlier recommendations.')).toBeVisible();
  await expect(step).toBeHidden();
  await expect(page.getByRole('status')).toContainText('Unsaved changes');
  await page.getByRole('button', { name: 'Thinking map' }).click();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Observations and notes')).toHaveValue(note);
});

test('the legend explains the map symbols and stays with the map when changing views', async ({ page }, info) => {
  await open(page, info);
  const toggle = page.getByRole('button', { name: 'Legend', exact: true });
  await toggle.press('Enter');
  const legend = page.getByRole('group', { name: 'Map legend' });
  const entries = legend.getByRole('listitem');
  for (const key of [/Finding with evidence/, /Assumption/, /Open question/,
    /Design thinking/, /Selected step/, /branch/i]) {
    await expect(entries.filter({ hasText: key })).toBeVisible();
  }
  await expect(entries).toHaveCount(6);
  await expect(legend).not.toContainText(/S1|F1|A1|O1/);
  await expect(legend.locator('.gl[aria-hidden=true]')).toHaveCount(4);
  await expect(legend.getByRole('list', { name: 'Records' }).locator('.gl')).toHaveText(['F', 'A', 'O']);
  expect((await legend.ariaSnapshot()).match(/Thinking traditions/g)).toHaveLength(1);
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(legend).toBeHidden();
  await page.getByRole('button', { name: 'Thinking map' }).click();
  await expect(legend).toBeVisible();
  await toggle.press('Space');
  await expect(legend).toBeHidden();
});

test('the legend skips unused record types and branches', async ({ page }, info) => {
  const data = example();
  data.steps = [{ ...data.steps[0], next: [] }];
  data.alternatives = [];
  data.findings = [];
  data.open = [];
  await open(page, info, data);
  const toggle = page.getByRole('button', { name: 'Legend', exact: true });
  await toggle.click();
  const legend = page.getByRole('group', { name: 'Map legend' });
  await expect(legend.getByRole('list', { name: 'Records' })).toHaveText(/Assumption/);
  await expect(legend).not.toContainText(/Finding|Open question|branch/i);
  data.assumptions = [];
  await open(page, info, data);
  await toggle.click();
  await expect(legend.getByRole('list', { name: 'Records' })).toHaveCount(0);
  await expect(legend.getByRole('listitem')).toHaveCount(2);
});

test('the legend explains the traditions in a mixed path and leaves long labels readable on a phone', async ({ page }, info) => {
  const data = example();
  const other = data.steps[1];
  Object.assign(other, {
    id: 'compare-arrivals-with-previous-installations', skill: 'find-known-method',
    term: 'Method recognition and transfer', tradition: 'Computational thinking',
  });
  data.alternatives = [other.id];
  data.steps[0].next[0].to = other.id;
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, info, data);
  const toggle = page.getByRole('button', { name: 'Legend', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.tap();
  const legend = page.getByRole('list', { name: 'Thinking traditions' });
  for (const step of data.steps) await expect(legend).toContainText(step.tradition);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await toggle.tap();
  await expect(legend).toBeHidden();
  const branch = page.getByRole('button', { name: /If visitors describe confusion.*compare-arrivals/ });
  await branch.tap();
  await expect(page.getByRole('heading', { name: new RegExp(other.id + '.*' + other.term) })).toBeInViewport();
  const back = page.getByRole('button', { name: 'Back to map' });
  await expect(back).toBeInViewport();
  await back.tap();
  const selected = page.getByRole('region', { name: 'Alternatives' }).getByRole('button', { pressed: true });
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a phone shows the command, choices and unsaved edits alongside the editor', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const data = example();
  await open(page, info, data);
  await page.getByRole('button', { name: /^S1.*Empathize/ }).tap();
  const detail = page.getByRole('complementary');
  await expect(detail).toContainText('$empathize');
  await expect(detail).toContainText(data.steps[0].next[0].when);
  await detail.getByLabel('Decision').fill('Ask about the wait.');
  await expect(detail.getByText(/Unsaved changes/)).toBeInViewport();
  const copy = page.waitForEvent('download');
  await detail.getByRole('button', { name: 'Download changes' }).tap();
  expect((await copy).suggestedFilename()).toMatch(/\.html$/);
  await expect(detail.getByText(/Unsaved changes/)).toBeHidden();
});

test('the map explains both directions and exposes the evidence on a narrow touch screen', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const data = example();
  await open(page, info, data);
  await expect(page.getByRole('heading', { name: data.question })).toBeVisible();
  for (const text of [data.reason, ...data.goals, ...data.limits, ...data.assumptions, ...data.open,
    data.findings[0].text, data.findings[0].evidence]) {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  const path = page.getByRole('region', { name: 'Recommended path' });
  await expect(path).toContainText('$empathize');
  await expect(path).toContainText('Design thinking');
  await expect(path).toContainText('Recommended');
  const branch = path.getByRole('button', { name: /If visitors describe confusion.*S2/ });
  await branch.tap();
  await expect(page.getByRole('heading', { name: /S2.*Define/ })).toBeVisible();
  await expect(page.getByText(data.steps[1].result, { exact: true })).toBeVisible();
  const back = page.getByRole('button', { name: /If the accounts conflict.*S1/ });
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /S1.*Empathize/ })).toBeVisible();
  await expect(page.getByText(data.steps[0].why, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

async function download(page, file) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a copy' }).click();
  const copy = await pending;
  expect(copy.suggestedFilename()).toMatch(/\.html$/);
  await copy.saveAs(file);
  const chunks = read(file).split(/^<plaintext id="notebook" hidden>$/m);
  expect(chunks).toHaveLength(2);
  expect(JSON.parse(chunks[1])).toMatchObject({ format: 'thinking-guide/1', offline: true });
}

test('edits and history survive two independent downloads without changing evidence or the original', async ({ page, browser }, info) => {
  const data = example();
  const original = await open(page, info, data);
  const before = read(original);
  const notes = 'Three visitors told me they thought the installation was switched off.\n入口で待つ';
  const trial = '</textarea></plaintext><script>document.title="unsafe"</script><img src="https://example.org/"> & ♪';
  await page.getByLabel('Observations and notes').fill(notes);
  await page.getByLabel('Decision').fill('Revisit the need');
  await page.getByLabel('Trial results').fill(trial);
  await page.getByLabel('Progress').selectOption('completed');
  await page.getByRole('button', { name: /^S2.*Define/ }).click();
  await page.getByLabel('Progress').selectOption('skipped');
  const second = info.outputPath('second.html');
  await download(page, second);
  expect(read(original)).toBe(before);
  const fresh = await browser.newPage();
  await fromDisk(fresh, second);
  await expect(fresh.getByRole('region', { name: 'Recommended path' })).toContainText('Completed');
  await expect(fresh.getByRole('region', { name: 'Alternatives' })).toContainText('Skipped');
  await expect(fresh.getByLabel('Observations and notes')).toHaveValue(notes);
  await expect(fresh.getByLabel('Decision')).toHaveValue('Revisit the need');
  await expect(fresh.getByLabel('Trial results')).toHaveValue(trial);
  await expect(fresh.locator('img')).toHaveCount(0);
  await expect(fresh).toHaveTitle('Thinking notebook');
  await expect(fresh.getByText(notes, { exact: true })).toHaveCount(0);
  await expect(fresh.getByText(data.findings[0].evidence)).toBeVisible();
  await fresh.getByText('History', { exact: true }).click();
  await expect(fresh.getByText(/S1.*empathize/i).last()).toBeVisible();
  const history = fresh.getByRole('region', { name: 'History' });
  await expect(history.getByText(data.reason, { exact: true })).toBeVisible();
  await expect(history).not.toContainText('Offline copy');
  await expect(fresh.getByText(/Revision 2.*Offline copy/)).toBeVisible();
  await fresh.getByRole('button', { name: 'Thinking map' }).click();
  await fresh.getByLabel('Decision').fill('Check other accounts');
  const third = info.outputPath('third.html');
  await download(fresh, third);
  await fresh.close();
  await fromDisk(page, third);
  await expect(page.getByLabel('Decision')).toHaveValue('Check other accounts');
  await expect(page.getByLabel('Trial results')).toHaveValue(trial);
  await expect(page.getByText(/Revision 3.*Offline copy/)).toBeVisible();
  await expect(page.getByLabel('Observations and notes')).toHaveValue(notes);
  await expect(page.getByText(data.limits[0], { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  const earlier = page.getByRole('region', { name: 'History' });
  await expect(earlier.getByRole('heading', { name: /Revision 2.*Offline copy/ })).toBeVisible();
  await expect(earlier.getByRole('heading', { name: 'Revision 1', exact: true })).toBeVisible();
});

test('reopen a copy and undo progress without moving steps between routes', async ({ page }, info) => {
  await open(page, info);
  const progress = page.getByLabel('Progress');
  await progress.selectOption('completed');
  await page.getByRole('button', { name: /^S2.*Define/ }).click();
  await progress.selectOption('skipped');
  const file = info.outputPath('restore.html');
  await download(page, file);
  await fromDisk(page, file);
  await progress.selectOption('recommended', { timeout: 2000 });
  await page.getByRole('button', { name: /^S2.*Define/ }).click();
  await progress.selectOption('alternative', { timeout: 2000 });
  await expect(page.getByRole('region', { name: 'Recommended path' })).toContainText('Recommended');
  await expect(page.getByRole('region', { name: 'Alternatives' })).toContainText('Alternative');
});

test('a missing data block or blank question explains what could be recovered', async ({ page }, info) => {
  const file = info.outputPath('incomplete.html');
  writeFileSync(file, read(new URL('assets/notebook.html', guide)).split('<plaintext id="notebook" hidden>')[0]);
  await fromDisk(page, file);
  await expect(page.getByRole('alert')).toContainText(/data block is missing/i);
  await open(page, info, { ...example(), question: '  ' });
  await expect(page.getByText('No question could be recovered.')).toBeVisible();
});

test('damaged or unfamiliar data gives recovery guidance without a new download', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const data = example();
  const firstStep = changes => ({ ...data, steps: [{ ...data.steps[0], ...changes }, data.steps[1]] });
  for (const [input, problem] of [
    ['{"question":', /JSON/i],
    [{ ...data, format: 'other/2' }, /format/i],
    [{ ...data, path: ['S9'] }, /S9/],
    [{ ...data, limits: [42] }, /limits/i],
    [{ ...data, offline: 'no' }, /offline/i],
    [{ ...data, steps: [...data.steps, data.steps[0]] }, /S1/],
    [{ ...data, findings: [{ text: 'Everyone is bored' }] }, /evidence/i],
    [firstStep({ status: 'superseded' }), /S1/],
    [{ ...data, path: [] }, /S1/],
    [firstStep({ term: 'Define' }), /S1/],
    [{ ...data, history: [{ revision: 2, recommendation: 'S1', reason: 'No accounts' }] }, /revision/i],
  ]) {
    await open(page, info, input);
    const message = page.getByRole('alert');
    await expect(message).toContainText(problem);
    await expect(message).toContainText(/original/i);
    await expect(page.getByRole('button', { name: 'Download a copy' })).toHaveCount(0);
    if (input.path) await expect(page.getByText(data.question, { exact: true })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('a revised path leads with the new recommendation and preserves earlier reasons as text', async ({ page }, info) => {
  const data = example();
  delete data.limits; // Earlier copies have no separate limits field.
  const raw = '</plaintext><img src="https://example.org/" onerror="document.title=1">';
  data.question += raw;
  data.history.push({ revision: 1, recommendation: 'S1 · empathize', reason: data.reason + raw });
  data.reason = 'Three visitors thought the installation was off.';
  data.revision = 2;
  data.path = ['S2'];
  data.alternatives = [];
  data.steps[0].status = 'superseded';
  data.steps[1].status = 'current';
  data.agent = 'Antigravity CLI';
  await open(page, info, data);
  await expect(page.getByRole('heading', { name: data.question })).toBeVisible();
  const path = page.getByRole('region', { name: 'Recommended path' });
  await expect(path).toContainText('Current');
  await expect(path).toContainText('/define-problem');
  await expect(page.getByRole('region', { name: 'Past steps' })).toContainText('Superseded');
  await expect(page.getByText(data.steps[1].fallback, { exact: true })).toBeVisible();
  await page.getByText('History', { exact: true }).click();
  await expect(page.getByText(data.history[0].reason)).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
});

test('one blocked step works alone and offers a local fallback', async ({ page }, info) => {
  const data = example();
  data.steps.length = 1;
  data.alternatives = [];
  Object.assign(data.steps[0], {
    next: [], status: 'blocked', availability: 'missing',
    why: 'Wait for permission to observe an arrival.',
    fallback: 'Invite one visitor to talk through their arrival.'
  });
  await open(page, info, data);
  await expect(page.getByRole('region', { name: 'Alternatives' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /S1.*Blocked/ })).toBeVisible();
  await expect(page.getByText(data.steps[0].fallback)).toBeVisible();
  await expect(page.getByText('npx skills add TimJJTing/skills --skill empathize')).toBeVisible();
  await page.getByLabel('Progress').selectOption('current');
  await expect(page.getByRole('button', { name: /S1.*Current/ })).toBeVisible();
});
