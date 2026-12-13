import { expect, test } from '@playwright/test';

test('visitor can navigate between the main sections', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Adventure Book' })).toBeVisible();

  for (const [label, path] of [
    ['Gallery', '/gallery/'],
    ['Media', '/media/'],
    ['Video', '/video/'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path.replaceAll('/', '\\/')}$`));
    await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
  }
});

test('visitor can move through photo placeholders in the lightbox and close it', async ({ page }) => {
  await page.goto('/gallery/');
  await page.getByRole('button', { name: 'Open [PHOTO CAPTION] in lightbox' }).click();

  const lightbox = page.getByRole('dialog');
  await expect(lightbox).toBeVisible();
  await expect(lightbox).toContainText('[PHOTO CAPTION]');
  await lightbox.getByRole('button', { name: 'Next item' }).click();
  await expect(lightbox).toContainText('[PHOTO CAPTION 02]');
  await page.keyboard.press('ArrowLeft');
  await expect(lightbox).toContainText('[PHOTO CAPTION]');

  await page.keyboard.press('Escape');
  await expect(lightbox).not.toBeVisible();
});

test('media and video pages keep personal content as placeholders until supplied', async ({ page }) => {
  await page.goto('/media/');
  await expect(page.getByText('[SONG TITLE]', { exact: true })).toBeVisible();
  await expect(page.getByText('[SONG DESCRIPTION]', { exact: true })).toBeVisible();

  await page.goto('/video/');
  await expect(page.getByText('[VIDEO INTRODUCTION]', { exact: true })).toBeVisible();
  await expect(page.getByText('[VIDEO FILE]', { exact: true })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download video' })).toHaveCount(0);
  await expect(page.locator('a[href=""]')).toHaveCount(0);
});

test('gallery layout fits a narrow iPhone-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/gallery/');

  const documentWidth = await page.locator('html').evaluate((element) => element.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(375);
  await expect(page.getByRole('heading', { name: 'Gallery' })).toBeVisible();
});

test('local photographs are optimized into responsive formats', async ({ page }) => {
  await page.goto('/');
  const featuredPicture = page.locator('.featured-frame picture');
  await expect(featuredPicture.locator('source[type="image/avif"]')).toHaveAttribute(
    'srcset',
    /\d+w/,
  );
  const featuredImage = featuredPicture.locator('img');
  await expect(featuredImage).toHaveAttribute('src', /\S+/);
  await expect(featuredImage).toHaveAttribute('fetchpriority', 'high');

  await page.goto('/gallery/');
  const galleryPicture = page.locator('.gallery-card picture').first();
  await expect(galleryPicture.locator('source[type="image/avif"]')).toHaveAttribute(
    'srcset',
    /\d+w/,
  );
  await expect(galleryPicture.locator('img')).toHaveAttribute('loading', 'lazy');
});
