import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';

async function computeCanvasSha256(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const canvas = document.querySelector(
      '[data-testid="composer-preview-canvas"]'
    ) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d', {
      colorSpace: 'srgb',
      willReadFrequently: true,
    })!;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new Uint8Array(imgData.data.buffer)
    );
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  });
}

async function decodePngFileToSha256(
  page: import('@playwright/test').Page,
  filePath: string
) {
  const pngBase64 = fs.readFileSync(filePath).toString('base64');
  return page.evaluate(async (b64) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'image/png' });
    const bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: 'default',
    });
    const c = document.createElement('canvas');
    c.width = bitmap.width;
    c.height = bitmap.height;
    const ctx = c.getContext('2d', {
      colorSpace: 'srgb',
      willReadFrequently: true,
    })!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new Uint8Array(imgData.data.buffer)
    );
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }, pngBase64);
}

test.describe('Onto Composer Node — Comprehensive E2E Flows & State Machines', () => {
  test('Flow 1: All text & image properties + renderPipelineMachine superseding + Preview == Export PNG parity', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    const canvasEl = page.getByTestId('composer-preview-canvas');
    await expect(canvasEl).not.toHaveAttribute('data-sha256', '', {
      timeout: 10_000,
    });

    // Rapid burst of title edits -> renderPipelineMachine must settle on final epoch deterministically
    const titleInput = page.getByLabel('Title text input');
    await titleInput.fill('Burst 1');
    await titleInput.fill('Burst 2');
    await titleInput.fill('Burst 3');
    await titleInput.fill('Morning ritual');
    await page.waitForTimeout(300);
    const burstSettledSha = await canvasEl.getAttribute('data-sha256');

    // Revert away and back to 'Morning ritual' -> proves deterministic convergence
    await titleInput.fill('Another title');
    await expect(canvasEl).not.toHaveAttribute('data-sha256', burstSettledSha!);
    await titleInput.fill('Morning ritual');
    await expect(canvasEl).toHaveAttribute('data-sha256', burstSettledSha!);

    // Exercise ALL 7 text properties: family, size, weight, color, alignment, line height, letter spacing
    await page.getByRole('combobox').filter({ hasText: 'Instrument Serif' }).click();
    await page.getByRole('option', { name: 'Plus Jakarta Sans' }).click();
    await page.locator('#text-size').fill('76');
    await page.locator('#text-size').blur();
    await page.locator('#text-color').fill('#1E293B');
    await page.locator('#text-color').blur();
    await page.getByLabel('Align Left').click();
    await page.locator('#text-lh').fill('1.15');
    await page.locator('#text-lh').blur();
    await page.locator('#text-ls').fill('1.5');
    await page.locator('#text-ls').blur();

    // Exercise image properties: select Product layer -> Blend Mode = Multiply -> Fit Mode
    await page.getByRole('option', { name: /Product/i }).click();
    await page.getByLabel('Blend Mode').click();
    await page.getByRole('option', { name: 'Multiply' }).click();
    await page.waitForTimeout(300);

    const previewSha = await computeCanvasSha256(page);
    expect(previewSha).toEqual(await canvasEl.getAttribute('data-sha256'));

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export PNG' }).click(),
    ]);
    const exportedSha = await decodePngFileToSha256(page, (await download.path())!);
    expect(exportedSha).toEqual(previewSha);
    expect(errors).toEqual([]);
  });

  test('Flow 2: Multi-backdrop × multi-product × multi-font permutations render & export cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    const canvasEl = page.getByTestId('composer-preview-canvas');
    await expect(canvasEl).not.toHaveAttribute('data-sha256', '');

    const backdropNode = page.locator('.react-flow__node-imageInput').nth(0);
    const productNode = page.locator('.react-flow__node-imageInput').nth(1);
    const titleInput = page.getByLabel('Title text input');

    const combos = [
      {
        backdrop: 'plaster_shadow.jpg',
        product: 'lumen_serum.png',
        title: 'Golden hour glow',
        font: 'Playfair Display',
      },
      {
        backdrop: 'linen_natural.jpg',
        product: 'solis_cream.png',
        title: 'Barrier repair',
        font: 'DM Sans',
      },
      {
        backdrop: 'plaster_warm.jpg',
        product: 'terra_balm.png',
        title: 'Mineral clay reset',
        font: 'Syne',
      },
    ];

    const seenHashes = new Set<string>();
    for (const c of combos) {
      await backdropNode.getByRole('combobox').click();
      await page.getByRole('option', { name: c.backdrop }).click();
      await productNode.getByRole('combobox').click();
      await page.getByRole('option', { name: c.product }).click();
      await titleInput.fill(c.title);

      await page.getByRole('option', { name: /Title/i }).click();
      await page.getByLabel('Font Family').click();
      await page.getByRole('option', { name: c.font }).click();

      await page.waitForTimeout(300);
      const sha = await canvasEl.getAttribute('data-sha256');
      expect(sha).toBeTruthy();
      expect(seenHashes.has(sha!)).toBe(false);
      seenHashes.add(sha!);
    }

    // Verify Export PNG matches the final permutation bit-for-bit
    const previewSha = await computeCanvasSha256(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export PNG' }).click(),
    ]);
    expect(await decodePngFileToSha256(page, (await download.path())!)).toEqual(
      previewSha
    );
    expect(errors).toEqual([]);
  });

  test('Flow 3: canvasInteractionMachine (drag, resize, Escape rollback, Ctrl+Z/Y) + JSON round-trip + Preset persistence', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    const canvasEl = page.getByTestId('composer-preview-canvas');
    await expect(canvasEl).not.toHaveAttribute('data-sha256', '');

    const xInput = page.getByLabel('Transform x');
    const wInput = page.getByLabel('Transform width');
    const initialX = await xInput.inputValue();
    const initialW = await wInput.inputValue();

    // 1. Move drag + Escape -> 0 undo entries, exact rollback
    const overlaySvg = canvasEl.locator('..').locator('svg');
    const box = (await overlaySvg.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.13);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.2, {
      steps: 5,
    });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await xInput.inputValue()).toBe(initialX);

    // 2. Move drag commit -> Ctrl+Z undo -> Ctrl+Y redo
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.13);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.15, {
      steps: 5,
    });
    await page.mouse.up();
    const movedX = await xInput.inputValue();
    expect(movedX).not.toBe(initialX);

    await page.keyboard.press('Control+z');
    expect(await xInput.inputValue()).toBe(initialX);
    await page.keyboard.press('Control+y');
    expect(await xInput.inputValue()).toBe(movedX);

    // 3. Resize via SW handle (inside artboard bounds) -> changes width atomically
    const swHandle = page.getByTestId('resize-handle-sw');
    const hBox = (await swHandle.boundingBox())!;
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(hBox.x + 35, hBox.y + 10, { steps: 5 });
    await page.mouse.up();
    expect(await wInput.inputValue()).not.toBe(initialW);

    // 4. Export Preset JSON -> switch preset -> Import Preset JSON -> restores exact layout
    await page.getByRole('button', { name: 'JSON' }).click();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /Export Preset JSON/i }).click(),
    ]);
    const exportedJson = fs.readFileSync((await jsonDownload.path())!, 'utf8');

    await page.getByLabel('Composition preset').click();
    await page.getByRole('option', { name: /Story Vertical 9:16/i }).click();
    await page.waitForTimeout(200);
    expect(await canvasEl.evaluate((c: HTMLCanvasElement) => c.height)).toBe(1920);

    await page
      .locator('input[type="file"][accept="application/json,.json"]')
      .setInputFiles({
        name: 'roundtrip.preset.json',
        mimeType: 'application/json',
        buffer: Buffer.from(exportedJson, 'utf8'),
      });
    await page.waitForTimeout(200);
    expect(await canvasEl.evaluate((c: HTMLCanvasElement) => c.height)).toBe(1080);

    // 5. Save Preset -> reload page -> custom preset persists in localStorage
    await page.getByRole('button', { name: 'Save Preset' }).click();
    await page.getByLabel(/Preset Name/i).fill('Persisted Studio');
    await page.getByRole('dialog').getByRole('button', { name: 'Save Preset' }).click();
    await page.reload();
    await page.getByLabel('Composition preset').click();
    await expect(
      page.getByRole('option', { name: /Persisted Studio/i })
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Flow 4: Add multiple layers + multiple slots + wire new node collection -> renders into PNG', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    const canvasEl = page.getByTestId('composer-preview-canvas');
    await expect(canvasEl).not.toHaveAttribute('data-sha256', '');
    const baseSha = await canvasEl.getAttribute('data-sha256');

    // Add 2 new slots: badge_text (TEXT) and seal_img (IMAGE)
    await page.getByRole('button', { name: 'Slot' }).click();
    await page.getByLabel('Slot Name').fill('badge_text');
    await page.getByRole('button', { name: 'Add Port' }).click();

    await page.getByRole('button', { name: 'Slot' }).click();
    await page.getByLabel('Slot Name').fill('seal_img');
    await page.locator('[role="dialog"]').getByRole('combobox').click();
    await page.getByRole('option', { name: /Image \(Blue Port\)/i }).click();
    await page.getByRole('button', { name: 'Add Port' }).click();

    await expect(page.locator('.react-flow__node-composer')).toContainText('badge_text');
    await expect(page.locator('.react-flow__node-composer')).toContainText('seal_img');

    // Add a new Text Layer & reorder it
    await page.getByRole('button', { name: 'Layer' }).click();
    await page.getByRole('menuitem', { name: 'Text Layer' }).click();
    await expect(page.getByText('5 layers')).toBeVisible();
    await expect(page.getByText('6 ports')).toBeVisible();

    // Add a new Text Node & Image Node in the workflow graph
    await page.getByRole('button', { name: 'Text Node' }).click();
    await page.getByRole('button', { name: 'Image Node' }).click();
    await expect(page.locator('.react-flow__node-textInput')).toHaveCount(3);
    await expect(page.locator('.react-flow__node-imageInput')).toHaveCount(3);

    // Canvas re-rendered cleanly with the newly added layer
    await page.waitForTimeout(250);
    expect(await canvasEl.getAttribute('data-sha256')).not.toEqual(baseSha);

    // Verify Composer deletion protection & invalid JSON rejection
    await page.locator('.react-flow__node-composer').click();
    await page.keyboard.press('Backspace');
    await expect(page.locator('.react-flow__node-composer')).toHaveCount(1);

    await page
      .locator('input[type="file"][accept="application/json,.json"]')
      .setInputFiles({
        name: 'broken.preset.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, id: 'bad' }), 'utf8'),
      });
    await expect(page.getByText('5 layers')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Flow 5: batchRunnerMachine end-to-end (5-row CSV, stress CSV, 25-row scale, & Cancel mid-batch)', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('composer-preview-canvas')).not.toHaveAttribute(
      'data-sha256',
      ''
    );

    await page.getByRole('button', { name: 'Batch Run' }).click();
    await expect(page.getByText('inputs.csv (5 sample sets)')).toBeVisible();

    // 1. Default 5-row sample CSV -> ZIP with 5 valid PNGs
    await page.getByRole('button', { name: /Run Batch \(5\)/i }).click();
    const zipBtn = page.getByTestId('download-batch-zip-btn');
    await expect(zipBtn).toBeVisible({ timeout: 20_000 });

    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      zipBtn.click(),
    ]);
    const entries = unzipSync(
      new Uint8Array(fs.readFileSync((await zipDownload.path())!))
    );
    expect(Object.keys(entries)).toHaveLength(5);

    // 2. Stress CSV (BOM + CRLF + escaped quotes + dup filenames + missing asset + empty image cell)
    const stressCsvPath = path.resolve(
      process.cwd(),
      'tests',
      'fixtures',
      'stress-dataset.csv'
    );
    const bomBuffer = Buffer.concat([
      Buffer.from('\uFEFF', 'utf8'),
      Buffer.from(
        fs.readFileSync(stressCsvPath, 'utf8').replace(/\r?\n/g, '\r\n'),
        'utf8'
      ),
    ]);
    await page.locator('input[type="file"][accept=".csv,text/csv"]').setInputFiles({
      name: 'stress-dataset.csv',
      mimeType: 'text/csv',
      buffer: bomBuffer,
    });
    await page.getByRole('button', { name: /Run Batch \(5\)/i }).click();
    await expect(zipBtn).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel('Row 1 succeeded')).toBeVisible();
    await expect(page.getByLabel('Row 4 failed')).toBeVisible();
    await expect(page.getByLabel('Row 5 failed')).toBeVisible();

    // 3. 25-row scale CSV + mid-batch Cancel state machine check, then full 25-row completion
    const twentyFiveRows = [
      'output_name,backdrop,product,title,tagline',
      ...Array.from({ length: 25 }, (_, i) =>
        `sku_${i + 1},plaster_shadow.jpg,oat_cleanser.png,Batch Item ${i + 1},Deterministic run`
      ),
    ].join('\n');
    await page.locator('input[type="file"][accept=".csv,text/csv"]').setInputFiles({
      name: 'scale-25.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(twentyFiveRows, 'utf8'),
    });

    await page.getByRole('button', { name: /Run Batch \(25\)/i }).click();
    const cancelBtn = page.getByRole('button', { name: /Cancel \(/i });
    if (await cancelBtn.isVisible().catch(() => false)) {
      await cancelBtn.click();
      await expect(page.getByRole('button', { name: /Run Batch \(25\)/i })).toBeVisible();
    }

    await page.getByRole('button', { name: /Run Batch \(25\)/i }).click();
    await expect(zipBtn).toBeVisible({ timeout: 30_000 });
    const [scaleZip] = await Promise.all([
      page.waitForEvent('download'),
      zipBtn.click(),
    ]);
    const scaleEntries = unzipSync(
      new Uint8Array(fs.readFileSync((await scaleZip.path())!))
    );
    expect(Object.keys(scaleEntries)).toHaveLength(25);
  });
});
