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

test('gallery videos open in a player and render playable frames', async ({ page }) => {
  await page.goto('/gallery/');

  const videoCards = page.locator('.gallery-video-trigger');
  await expect(videoCards).toHaveCount(6);
  const firstPoster = videoCards.first().locator('img');
  await expect(firstPoster).toHaveAttribute('src', '/images/gallery/IMG_2007-poster.jpg');
  await expect
    .poll(() => firstPoster.evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);

  const openVideo = page.getByRole('button', { name: 'Open Gallery video in lightbox' }).first();
  await expect(openVideo).toBeVisible();
  await openVideo.click();

  const dialog = page.getByRole('dialog', { name: 'Gallery video' });
  await expect(dialog).toBeVisible();
  const video = dialog.locator('video');
  await expect(video).toHaveAttribute('controls', '');
  await expect(video).toHaveAttribute('src', /IMG_2007\.mp4$/);

  const playback = await video.evaluate(async (element) => {
    element.muted = true;
    try {
      await element.play();
    } catch (error) {
      return {
        error: String(error),
        currentTime: element.currentTime,
        videoWidth: element.videoWidth,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 750));
    return { error: '', currentTime: element.currentTime, videoWidth: element.videoWidth };
  });
  expect(playback.error, JSON.stringify(playback)).toBe('');
  expect(playback.videoWidth).toBeGreaterThan(0);
  expect(playback.currentTime).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();

  const openPhoto = page.locator('[data-lightbox-trigger][data-kind="photo"]').first();
  await openPhoto.click();
  const photoDialog = page.locator('[data-lightbox]');
  await expect(photoDialog).toBeVisible();
  await expect(photoDialog.locator('[data-lightbox-image]')).toBeVisible();
});

test('gallery editor requests a manual date only after metadata is missing', async ({ page }) => {
  const entries = { gallery: [], adventures: [], songs: [], screenMedia: [] };
  let savedEntry;

  await page.route('**/api/entries', (route) =>
    route.fulfill({ json: entries }),
  );
  await page.route('**/api/uploads', (route) =>
    route.fulfill({
      status: 201,
      json: { uploadId: 'upload-id', kind: 'photo', metadataDate: null, metadataUnavailable: false },
    }),
  );
  await page.route('**/api/entries/gallery', async (route) => {
    const body = route.request().postDataJSON();
    savedEntry = {
      kind: 'photo',
      src: '/images/gallery/uploaded-photo.jpg',
      alt: body.alt,
      caption: body.caption,
      date: body.date,
    };
    entries.gallery.push(savedEntry);
    await route.fulfill({ status: 201, json: { entry: savedEntry } });
  });

  await page.goto('/gallery/');
  await page.getByRole('button', { name: 'Add to gallery' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add gallery media' });
  await expect(dialog.locator('[data-upload-date-field]')).not.toBeVisible();
  await dialog.locator('[name="file"]').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('test image'),
  });
  await dialog.locator('[name="alt"]').fill('A day out');
  await dialog.getByRole('button', { name: 'Upload and add' }).click();

  await expect(dialog.locator('[data-upload-date-field]')).toBeVisible();
  await expect(dialog.locator('[data-upload-date-help]')).toContainText('No date metadata');
  await dialog.locator('[name="date"]').fill('2026-10-12');
  await dialog.getByRole('button', { name: 'Save entry' }).click();
  await expect.poll(() => savedEntry?.date).toBe('2026-10-12');
  await expect(page.locator('.gallery-video-trigger')).toHaveCount(6);
  await expect(page.locator('.gallery-grid img[src="/images/gallery/uploaded-photo.jpg"]')).toBeVisible();
});

test('gallery editor discards a draft when its dialog is cancelled', async ({ page }) => {
  let discarded = false;
  await page.route('**/api/entries', (route) =>
    route.fulfill({ json: { gallery: [], adventures: [], songs: [], screenMedia: [] } }),
  );
  await page.route('**/api/uploads', (route) =>
    route.fulfill({
      status: 201,
      json: { uploadId: 'upload-id', kind: 'photo', metadataDate: null, metadataUnavailable: false },
    }),
  );
  await page.route('**/api/uploads/upload-id', async (route) => {
    discarded = true;
    await route.fulfill({ json: { deleted: true } });
  });

  await page.goto('/gallery/');
  await page.getByRole('button', { name: 'Add to gallery' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add gallery media' });
  await dialog.locator('[name="file"]').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('test image'),
  });
  await dialog.locator('[name="alt"]').fill('A day out');
  await dialog.getByRole('button', { name: 'Upload and add' }).click();
  await expect(dialog.locator('[data-upload-date-field]')).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).not.toBeVisible();
  await expect.poll(() => discarded).toBe(true);
});

test('gallery editor reuses a draft after a failed save', async ({ page }) => {
  const entries = { gallery: [], adventures: [], songs: [], screenMedia: [] };
  let saveAttempts = 0;
  await page.route('**/api/entries', (route) => route.fulfill({ json: entries }));
  await page.route('**/api/uploads', (route) =>
    route.fulfill({
      status: 201,
      json: {
        uploadId: 'upload-id',
        kind: 'photo',
        metadataDate: '2026-10-12',
        metadataUnavailable: false,
      },
    }),
  );
  await page.route('**/api/entries/gallery', async (route) => {
    saveAttempts += 1;
    if (saveAttempts === 1) {
      await route.fulfill({ status: 503, json: { error: 'Temporary save failure.' } });
      return;
    }

    const body = route.request().postDataJSON();
    const entry = {
      kind: 'photo',
      src: '/images/gallery/uploaded-photo.jpg',
      alt: body.alt,
      caption: body.caption,
      date: body.date,
    };
    entries.gallery.push(entry);
    await route.fulfill({ status: 201, json: { entry } });
  });

  await page.goto('/gallery/');
  await page.getByRole('button', { name: 'Add to gallery' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add gallery media' });
  await dialog.locator('[name="file"]').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('test image'),
  });
  await dialog.locator('[name="alt"]').fill('A day out');
  await dialog.getByRole('button', { name: 'Upload and add' }).click();
  await expect(dialog.locator('[data-editor-status]')).toContainText('Temporary save failure.');

  await dialog.getByRole('button', { name: 'Upload and add' }).click();
  await expect.poll(() => saveAttempts).toBe(2);
  await expect(page.locator('.gallery-grid img[src="/images/gallery/uploaded-photo.jpg"]')).toBeVisible();
});

test('gallery editor requests a fresh upload after a draft expires', async ({ page }) => {
  const entries = { gallery: [], adventures: [], songs: [], screenMedia: [] };
  let uploadCount = 0;
  let saveAttempts = 0;
  await page.route('**/api/entries', (route) => route.fulfill({ json: entries }));
  await page.route('**/api/uploads', async (route) => {
    uploadCount += 1;
    await route.fulfill({
      status: 201,
      json: {
        uploadId: `upload-id-${uploadCount}`,
        kind: 'photo',
        metadataDate: '2026-10-12',
        metadataUnavailable: false,
      },
    });
  });
  await page.route('**/api/entries/gallery', async (route) => {
    saveAttempts += 1;
    if (saveAttempts === 1) {
      await route.fulfill({
        status: 410,
        json: { error: 'This gallery draft expired. Upload the file again.' },
      });
      return;
    }

    const body = route.request().postDataJSON();
    const entry = {
      kind: 'photo',
      src: '/images/gallery/renewed-photo.jpg',
      alt: body.alt,
      caption: body.caption,
      date: body.date,
    };
    entries.gallery.push(entry);
    await route.fulfill({ status: 201, json: { entry } });
  });

  await page.goto('/gallery/');
  await page.getByRole('button', { name: 'Add to gallery' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add gallery media' });
  const file = {
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('test image'),
  };
  await dialog.locator('[name="file"]').setInputFiles(file);
  await dialog.locator('[name="alt"]').fill('A day out');
  await dialog.getByRole('button', { name: 'Upload and add' }).click();
  await expect(dialog.locator('[data-editor-status]')).toContainText('Upload the file again.');
  await expect(dialog.locator('[name="file"]')).toHaveValue('');
  await expect(dialog.locator('[data-upload-date-field]')).not.toBeVisible();

  await dialog.locator('[name="file"]').setInputFiles(file);
  await dialog.getByRole('button', { name: 'Upload and add' }).click();
  await expect.poll(() => uploadCount).toBe(2);
  await expect(page.locator('.gallery-grid img[src="/images/gallery/renewed-photo.jpg"]')).toBeVisible();
});

test('adventure editor saves an entry and renders it from persisted data', async ({ page }) => {
  const entries = { gallery: [], adventures: [], songs: [], screenMedia: [] };
  await page.route('**/api/entries', (route) => route.fulfill({ json: entries }));
  await page.route('**/api/entries/adventures', async (route) => {
    const entry = route.request().postDataJSON();
    entries.adventures.push({ ...entry, images: [] });
    await route.fulfill({ status: 201, json: { entry } });
  });

  await page.goto('/adventures/');
  await page.getByRole('button', { name: 'Add adventure' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add an adventure' });
  await dialog.locator('[name="title"]').fill('A new memory');
  await dialog.locator('[name="date"]').fill('2026-10-12');
  await dialog.locator('[name="description"]').fill('A lovely day together.');
  await dialog.getByRole('button', { name: 'Save entry' }).click();

  await expect(page.getByRole('heading', { name: 'A new memory' })).toBeVisible();
  await expect(page.locator('.adventure-card time').last()).toHaveAttribute('datetime', '2026-10-12');
});

test('media editor switches between song and movie fields and renders saved movies', async ({ page }) => {
  const entries = { gallery: [], adventures: [], songs: [], screenMedia: [] };
  await page.route('**/api/entries', (route) => route.fulfill({ json: entries }));
  await page.route('**/api/entries/media', async (route) => {
    const body = route.request().postDataJSON();
    const entry = {
      kind: '[MOVIE]',
      title: body.title,
      description: body.description,
      artworkSrc: body.artworkSrc,
      url: body.url,
    };
    entries.screenMedia.push(entry);
    await route.fulfill({ status: 201, json: { collection: 'screenMedia', entry } });
  });

  await page.goto('/media/');
  await page.getByRole('button', { name: 'Add media' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a song, movie, or TV show' });
  await expect(dialog.locator('[name="artist"]')).toBeVisible();
  await dialog.locator('[name="kind"]').selectOption('movie');
  await expect(dialog.locator('[name="artist"]')).not.toBeVisible();
  await expect(dialog.locator('[name="artworkSrc"]')).toBeVisible();
  await dialog.locator('[name="title"]').fill('A new movie');
  await dialog.locator('[name="description"]').fill('A movie we watched together.');
  await dialog.getByRole('button', { name: 'Save entry' }).click();

  await expect(page.locator('.media-card-screen h3', { hasText: 'A new movie' })).toBeVisible();
});
