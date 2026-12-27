import { expect, test, type Page } from '@playwright/test';
import { bodySection, readJson } from './helpers';

/**
 * Roadmap 2, Phase 13.7: faces. Body → Face → Face type sets the face in one
 * step (the body unchanged), and every slider stays editable after it; a
 * section's header counts its changed sliders; Vary nudges the face and is
 * one undo step; women's and men's types are both a tap away.
 */

interface Shape {
  type: string | null;
  values: Record<string, number>;
}
const shape = (page: Page) => readJson<Shape | null>(page, 'data-shape');

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

test.describe('Phase 13.7 — faces', () => {
  test('a face type, then a slider, then Vary; undo; the women’s types', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'face');
    await expect(page.getByTestId('face-type-stock')).toHaveAttribute('aria-pressed', 'true');
    // The man's own types first.
    await expect(page.getByTestId('face-types-masculine')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('face-type-rugged').click();
    await expect(page.getByTestId('face-type-rugged')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await shape(page))?.values.jaw).toBe(1);
    await expect(page.getByTestId('face-type-note')).toContainText('heavy brow');
    await expect(page.getByTestId('face-group-chin')).toContainText('3 changed');
    // A slider after the type: the face is the user's own now.
    await page.getByTestId('face-group-eyes').locator('summary').click();
    await page.getByTestId('shape-eyeSize').locator('input[type="number"]').fill('40');
    await page.getByTestId('shape-eyeSize').locator('input[type="number"]').press('Enter');
    await expect.poll(async () => (await shape(page))?.values.eyeSize).toBe(0.4);
    await expect(page.getByTestId('face-type-rugged')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('face-type-note')).toContainText('Your own face');
    // Vary: the face nudged, the jaw still near the type's; one step back.
    const before = (await shape(page))!.values;
    await page.getByTestId('face-vary').click();
    await expect.poll(async () => JSON.stringify((await shape(page))?.values)).not.toBe(JSON.stringify(before));
    const varied = (await shape(page))!.values;
    expect(Math.abs(varied.jaw! - 1)).toBeLessThan(0.11);
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await shape(page))?.values).toEqual(before);
    // The women's types, on the man too.
    await page.getByTestId('face-types-feminine').click();
    await page.getByTestId('face-type-cute').click();
    await expect(page.getByTestId('face-type-cute')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await shape(page))?.values.eyeSize).toBe(0.8);
    expect(errors).toEqual([]);
  });

  test('the vanaras’ polish: the ape head built in a worker, then worn; the tail and the body furred', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'desktop flow');
    test.setTimeout(120000);
    const workers: string[] = [];
    page.on('worker', (w) => workers.push(w.url()));
    const errors = await open(page);
    await bodySection(page, 'type');
    await page.getByTestId('character-class-vanara').click();
    await page.getByTestId('character-hanuman').click();
    await expect(page.getByTestId('character-hanuman')).toHaveAttribute('aria-pressed', 'true');
    const cost = () => page.evaluate(() => window.__akritiE2E!.sceneCost());
    await expect.poll(async () => Object.keys(await cost()), { timeout: 30000 }).toEqual(expect.arrayContaining(['item:vanara-head', 'item:vanara-tail']));
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.itemBuilds()), { timeout: 30000 }).toBe(0);
    // Built off the main thread.
    expect(workers.some((u) => u.includes('item.worker'))).toBe(true);
    // The tail: its tube and a strand of fur for each of its 1400 (three segments, two triangles each).
    expect((await cost())['item:vanara-tail']!.triangles).toBeGreaterThan(1400 * 6);
    // The body's fur: 18,000 strands of three segments at the usual detail.
    await expect.poll(async () => (await cost())['item:vanara-fur']?.triangles ?? 0).toBeGreaterThanOrEqual(18000 * 6);
    expect(errors).toEqual([]);
  });
});
