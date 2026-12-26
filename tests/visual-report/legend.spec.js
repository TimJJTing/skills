import { readFileSync } from 'node:fs';
import { test, expect, sample, item, showLine } from './report.js';

test('explains every visible symbol on hover', async ({ page, open, map }) => {
  await open(sample());
  await item(map, 'P').click();
  const tooltip = page.getByRole('tooltip');
  for (const [name, count] of [['Colors and outlines', 5], ['Shapes', 8], ['Lines', 6], ['Moves', 3]]) {
    if (name === 'Moves') await showLine(page);
    const symbols = page.getByRole('list', { name, exact: true }).getByRole('button');
    await expect(symbols).toHaveCount(count);
    for (const symbol of await symbols.all()) {
      await symbol.locator('svg').hover();
      await expect(tooltip).toBeInViewport({ ratio: 1 });
      const meaning = await tooltip.innerText();
      expect(meaning.length).toBeGreaterThan(30);
      await expect(symbol).toHaveAccessibleDescription(meaning);
      await page.mouse.move(0, 0);
      await expect(tooltip).toBeHidden();
    }
  }
});

test('uses the glossary definitions for shapes and moves', async ({ page, open }) => {
  const glossary = readFileSync(new URL('../../skills/thinking/GLOSSARY.md', import.meta.url), 'utf8');
  await open(sample());
  await showLine(page);
  for (const name of ['Condition', 'Limit', 'Method', 'Knowledge', 'Fact', 'Assumption', 'Dive', 'Climb']) {
    const definition = glossary.split('**' + name + '**:\n')[1].split('\n')[0];
    await page.getByRole('button', { name, exact: true }).hover();
    await expect(page.getByRole('tooltip')).toContainText(definition);
    await page.mouse.move(0, 0);
  }
  await page.getByRole('button', { name: 'Across', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toContainText('same layer');
});

test('Escape dismisses a focused definition before closing the selected item', async ({ page, open, map }) => {
  await open(sample());
  const problem = item(map, 'P');
  await problem.click();
  await page.getByRole('link', { name: 'Read full text' }).focus();
  await page.keyboard.press('Tab');
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toContainText('method');
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(problem).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(problem).toHaveAttribute('aria-pressed', 'false');
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 660 } });
  test('opens definitions on tap, fits the screen and closes on an outside tap', async ({ page, open }) => {
    await open(sample());
    await page.getByRole('button', { name: 'Legend', exact: true }).tap();
    const fact = page.getByRole('button', { name: 'Fact', exact: true });
    await fact.tap();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText('evidence you have checked');
    await expect(tooltip).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.getByRole('heading', { level: 1 }).tap();
    await expect(tooltip).toBeHidden();
  });
});
