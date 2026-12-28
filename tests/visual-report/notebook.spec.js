import { test, expect } from '@playwright/test';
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

test('the map explains both directions and exposes the evidence on a narrow touch screen', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const data = example();
  await open(page, info, data);
  await expect(page.getByRole('heading', { name: data.question })).toBeVisible();
  for (const text of [data.reason, ...data.goals, ...data.assumptions, ...data.open,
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
}

test('edits and history survive two independent downloads without changing evidence or the original', async ({ page, browser }, info) => {
  const data = example();
  const original = await open(page, info, data);
  const before = read(original);
  const notes = 'Three visitors told me they thought the installation was switched off.';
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
  await expect(fresh.getByText(data.reason, { exact: false })).toHaveCount(2);
  await fresh.getByLabel('Decision').fill('Check other accounts');
  const third = info.outputPath('third.html');
  await download(fresh, third);
  await fresh.close();
  await fromDisk(page, third);
  await expect(page.getByLabel('Decision')).toHaveValue('Check other accounts');
  await expect(page.getByLabel('Trial results')).toHaveValue(trial);
  await expect(page.getByText('Revision 3', { exact: true })).toBeVisible();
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
