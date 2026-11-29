import { test, expect } from '@playwright/test';

test.describe('Compositions Home, Unified Studio & Batch Output Review', () => {
  test('home entry, blank canvas creation, CSV import validation, mode switch, row stepper, live copy sync, review, and export', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Starts on Compositions Home
    await expect(page.getByRole('heading', { name: 'Your compositions' })).toBeVisible();
    await expect(page.locator('#home-grid [data-comp-card]')).toHaveCount(3);

    // Search filter works
    await page.locator('#home-search-input').fill('Story');
    await expect(page.locator('#home-grid [data-comp-card]')).toHaveCount(1);
    await page.locator('#home-search-input').fill('');
    await expect(page.locator('#home-grid [data-comp-card]')).toHaveCount(3);

    // 2. New Composition -> Blank Canvas -> Layout Editor (0 layers)
    await page.click('#home-new-btn');
    await expect(page.getByRole('heading', { name: 'Start a new composition' })).toBeVisible();
    await page.locator('#new-comp-name').fill('My Blank Poster');
    await page.locator('[data-ratio-opt="9:16"]').click();
    await page.click('#create-blank-btn');

    await expect(page.locator('#mode-tab-editor')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('0 layers')).toBeVisible();
    await expect(page.getByText('1080 × 1920 · 9:16')).toBeVisible();

    // Return to Compositions Home via Onto logo
    await page.click('#studio-home-btn');
    await expect(page.locator('#home-grid [data-comp-card]')).toHaveCount(4);

    // Switch back to Hero Square and open Composer Flow via New Composition -> Import Batch CSV
    await page.click('#home-new-btn');
    await page.getByRole('button', { name: 'Use sample inputs.csv' }).click();
    await expect(page.getByText('5 rows parsed')).toBeVisible();
    await page.click('#entry-open-flow-link');

    //Wait: active preset was My Blank Poster, switch to Hero Square in TopBar
    await page.getByLabel('Composition preset').click();
    await page.getByRole('option', { name: /Hero Square/ }).click();

    // 3. Composer Flow with Row 1 / 5 stepper
    await expect(page.locator('#mode-tab-flow')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#batch-row-counter')).toHaveText('1 / 5');
    await expect(page.locator('#header-batch-btn')).toContainText('Review (5)');

    // Step to Row 2 and back to Row 1
    await page.click('#batch-next-btn');
    await expect(page.locator('#batch-row-counter')).toHaveText('2 / 5');
    await expect(page.getByLabel('Title text input')).toHaveValue('Brighter days, pure glow');
    await page.click('#batch-prev-btn');
    await expect(page.locator('#batch-row-counter')).toHaveText('1 / 5');
    await expect(page.getByLabel('Title text input')).toHaveValue('Slow mornings');

    // Edit Title in Composer Flow -> syncs to Layout Editor & Review
    await page.getByLabel('Title text input').fill('Golden hour');

    // Switch to Layout Editor via Composer's Edit Layout button
    await page.click('#composer-edit-btn');
    await expect(page.locator('#mode-tab-editor')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#layout-editor-section')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Connected Input' })).toBeVisible();
    await expect(page.getByText('Golden hour')).toBeVisible();

    // Switch to Batch Output Review
    await page.click('#header-batch-btn');
    await expect(page.getByRole('tab', { name: 'All (5)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Pending (5)' })).toBeVisible();
    await expect(page.locator('#export-approved-btn')).toBeDisabled();

    // Detail inspector reflects edited Row 1 title
    await expect(page.locator('#detail-input-title')).toHaveValue('Golden hour');
    await expect(page.getByText('Pending review')).toBeVisible();

    // Press 'A' to approve Row 1 -> Approved (1)
    await page.keyboard.press('a');
    await expect(page.getByText('Approved for export')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Approved (1)' })).toBeVisible();

    // Step to Row 5 (long title from inputs.csv) via ArrowLeft -> check shrunk badge
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByText('Row 5 Output')).toBeVisible();
    await expect(page.getByText('(shrunk)')).toBeVisible();

    // Disapprove Row 5 with 'X'
    await page.keyboard.press('x');
    await expect(page.getByText('Not Approved — needs revision')).toBeVisible();

    // Open in Layout Editor on Row 5
    await page.click('#open-layout-editor-link');
    await expect(page.locator('#mode-tab-editor')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#batch-row-counter')).toHaveText('5 / 5');

    // Return to Review and test Export Approved popover
    await page.click('#header-batch-btn');
    await page.click('#export-approved-btn');
    await expect(page.getByText('3 rows are still Pending.')).toBeVisible();
    await expect(page.getByText('row-01_golden-hour.png')).toBeVisible();

    // Trigger validated PNG download for the 1 approved row + Export Complete dialog + CSV Report
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export 1 PNG' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('row-01_golden-hour.png');
    await expect(page.getByRole('heading', { name: /Export Complete/ })).toBeVisible();

    const reportDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV Report' }).click();
    const reportDownload = await reportDownloadPromise;
    expect(reportDownload.suggestedFilename()).toBe('hero-square-export-report.csv');

    await page.getByRole('button', { name: 'Keep Reviewing' }).click();
    await expect(page.locator('#export-status-pill')).toContainText('1 PNG exported');

    // Add Row manually without CSV
    await page.click('#add-batch-row-btn');
    await expect(page.getByRole('tab', { name: 'All (6)' })).toBeVisible();

    // Switch to List & Slots and test real CSV file upload replacement
    await page.click('#view-tab-list');
    await expect(page.locator('#csv-filename-label')).toHaveText('inputs.csv');
    await page.click('#replace-csv-btn');

    const csvPayload = [
      'backdrop,product,title,tagline',
      'yoshi-cgi-Y-sBAmLY-u4-unsplash.jpg,the-cosmetics-package-for-beauty-or-skin-care-concept-3d-rendering-png.webp,Winter calm,Rich ceramide cream',
      'plain-yellow-wall-product-background.jpg,pngtree-3d-skin-care-product-images-on-transparent-background-png-image_12725015.png,Velvet mist,Rosewater hydrosol',
    ].join('\n');

    await page.locator('input[type="file"][accept=".csv,text/csv"]').setInputFiles({
      name: 'winter_upload.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf-8'),
    });

    await expect(page.locator('#csv-filename-label')).toHaveText('winter_upload.csv');
    await expect(page.getByRole('tab', { name: 'All (2)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
    await expect(page.locator('#export-approved-btn')).toBeDisabled();

    // Approve both rows and test multi-row ZIP export in JPG format
    await page.keyboard.press('a');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('a');
    await expect(page.getByRole('tab', { name: 'Approved (2)' })).toBeVisible();

    await page.click('#export-approved-btn');
    await page.getByLabel('Export format').selectOption('jpg');
    const zipDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export 2 JPGs' }).click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toBe('hero-square-approved-2.zip');
    await page.getByRole('button', { name: 'Keep Reviewing' }).click();

    // Verify auto-save persistence across full page reload
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Approved (2)' })).toBeVisible();
    await page.click('#view-tab-list');
    await expect(page.locator('#csv-filename-label')).toHaveText('winter_upload.csv');
  });
});
