import { expect, test } from '@playwright/test';

test('visitor can navigate between the main sections', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Adventure Book' })).toBeVisible();

  for (const [label, path] of [
    ['Gallery', '/gallery/'],
    ['Media', '/media/'],
    ['Video', '/video/'],
    ['Adventures', '/adventures/'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path.replaceAll('/', '\\/')}$`));
    await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible();
  }
});

test('adventures page displays its entries and centered closing message', async ({ page }) => {
  await page.goto('/adventures/');

  await expect(page.getByRole('heading', { name: 'Adventures', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Our First Adventure' })).toBeVisible();
  await expect(page.locator('.adventure-card time')).toHaveAttribute('datetime', '2023-01-01');

  const closingMessage = page.getByText('And many more to come :)');
  await expect(closingMessage).toBeVisible();
  await expect(closingMessage).toHaveCSS('text-align', 'center');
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

test('media page avoids duplicate song art and reserves poster slots for screen media', async ({ page }) => {
  await page.goto('/media/');
  await expect(page.getByText('[SONG TITLE]', { exact: true })).toBeVisible();
  await expect(page.getByText('[SONG DESCRIPTION]', { exact: true })).toBeVisible();
  await expect(page.locator('.media-card-song img, .media-card-song .media-art')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Playlists', exact: true })).toBeVisible();
  await expect(page.getByText('Adventure Book: Melodies', { exact: true })).toBeVisible();
  await expect(
    page.getByTitle('Spotify playlist player for Adventure Book: Melodies'),
  ).toHaveAttribute('src', /open\.spotify\.com\/embed\/playlist/);
  await expect(page.locator('.media-card-screen .media-poster-placeholder')).toHaveCount(8);
});

test('video page keeps personal content as placeholders until supplied', async ({ page }) => {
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

test('featured photographs are optimized and gallery images render', async ({ page }) => {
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
  const galleryImage = page.locator('.gallery-card img').first();
  await expect(galleryImage).toHaveAttribute('src', '/images/gallery/DWLW5597.jpg');
  await expect(galleryImage).toHaveAttribute('loading', 'lazy');
});
