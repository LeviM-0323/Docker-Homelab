import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { createAdventureBookApi } from './app.js';

let directory;
let server;
let baseUrl;
let dataDir;
let galleryDir;
let currentTime;
let apiOptions;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'adventurebook-api-'));
  dataDir = path.join(directory, 'data');
  galleryDir = path.join(directory, 'gallery');
  currentTime = Date.now();
  apiOptions = {
    dataDir,
    galleryDir,
    metadataReader: async (filePath) => {
      const contents = await readFile(filePath, 'utf8');
      return contents === 'no-date' ? null : '2026:10:12 13:14:15';
    },
    convertUpload: async (inputPath, outputDir) => {
      await mkdir(outputDir, { recursive: true });
      const contents = await readFile(inputPath);
      if (path.extname(inputPath).toLowerCase() === '.mov') {
        await writeFile(path.join(outputDir, 'source.mp4'), 'converted video');
        await writeFile(path.join(outputDir, 'source-poster.jpg'), 'poster');
      } else {
        await writeFile(path.join(outputDir, 'source.jpg'), contents);
      }
    },
    now: () => currentTime,
  };
  server = createAdventureBookApi(apiOptions);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await closeServer(server);
  await rm(directory, { recursive: true, force: true });
});

function closeServer(target) {
  return new Promise((resolve, reject) => {
    target.close((error) => (error ? reject(error) : resolve()));
  });
}

async function postJson(url, value, origin = baseUrl) {
  return fetch(`${baseUrl}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(value),
  });
}

async function postUpload(name, contents) {
  const form = new FormData();
  form.append('file', new Blob([contents]), name);
  return fetch(`${baseUrl}/api/uploads`, {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: form,
  });
}

test('adventure and media entries are validated and persisted in JSON', async () => {
  const invalidDate = await postJson('/api/entries/adventures', {
    title: 'A day together',
    date: '2026-02-30',
    description: 'A description',
  });
  assert.equal(invalidDate.status, 400);

  const adventure = await postJson('/api/entries/adventures', {
    title: 'A day together',
    date: '2026-10-12',
    description: 'A description',
  });
  assert.equal(adventure.status, 201);

  const song = await postJson('/api/entries/media', {
    kind: 'song',
    title: 'A song',
    artist: 'An artist',
    url: 'https://open.spotify.com/track/abc123',
  });
  assert.equal(song.status, 201);
  assert.equal((await song.json()).entry.spotifyEmbedUrl, 'https://open.spotify.com/embed/track/abc123');

  const entries = JSON.parse(await readFile(path.join(dataDir, 'entries.json'), 'utf8'));
  assert.equal(entries.adventures[0].title, 'A day together');
  assert.equal(entries.adventures[0].images.length, 0);
  assert.equal(entries.songs[0].artist, 'An artist');
  assert.equal(entries.screenMedia.length, 0);
});

test('gallery uploads convert, use metadata dates, and publish the matching JSON entry', async () => {
  const uploadResponse = await postUpload('photo.jpg', 'photo bytes');
  assert.equal(uploadResponse.status, 201);
  const upload = await uploadResponse.json();
  assert.equal(upload.kind, 'photo');
  assert.equal(upload.metadataDate, '2026-10-12');

  const saveResponse = await postJson('/api/entries/gallery', {
    uploadId: upload.uploadId,
    date: upload.metadataDate,
    alt: 'A photo',
    caption: 'A caption',
  });
  assert.equal(saveResponse.status, 201);
  const { entry } = await saveResponse.json();
  assert.equal(entry.src, `/images/gallery/${upload.uploadId}.jpg`);
  assert.equal(entry.date, '2026-10-12');
  assert.equal(existsSync(path.join(galleryDir, `${upload.uploadId}.jpg`)), true);

  const entries = JSON.parse(await readFile(path.join(dataDir, 'entries.json'), 'utf8'));
  assert.deepEqual(entries.gallery, [entry]);
});

test('missing capture metadata requires a manual date before gallery save', async () => {
  const uploadResponse = await postUpload('photo.jpg', 'no-date');
  const upload = await uploadResponse.json();
  assert.equal(upload.metadataDate, null);

  const incompleteSave = await postJson('/api/entries/gallery', {
    uploadId: upload.uploadId,
    alt: 'A photo',
  });
  assert.equal(incompleteSave.status, 400);

  const completedSave = await postJson('/api/entries/gallery', {
    uploadId: upload.uploadId,
    date: '2026-10-12',
    alt: 'A photo',
  });
  assert.equal(completedSave.status, 201);
});

test('video uploads publish a browser-ready MP4 and poster', async () => {
  const uploadResponse = await postUpload('clip.MOV', 'video bytes');
  const upload = await uploadResponse.json();
  assert.equal(upload.kind, 'video');

  const saveResponse = await postJson('/api/entries/gallery', {
    uploadId: upload.uploadId,
    date: '2026-10-12',
    alt: 'A video',
  });
  assert.equal(saveResponse.status, 201);
  const { entry } = await saveResponse.json();
  assert.equal(entry.src, `/images/gallery/${upload.uploadId}.mp4`);
  assert.equal(entry.poster, `/images/gallery/${upload.uploadId}-poster.jpg`);
  assert.equal(existsSync(path.join(galleryDir, `${upload.uploadId}.mp4`)), true);
  assert.equal(existsSync(path.join(galleryDir, `${upload.uploadId}-poster.jpg`)), true);
});

test('gallery drafts remain publishable just before expiry and expire at 24 hours', async () => {
  const uploadResponse = await postUpload('photo.jpg', 'photo bytes');
  const { uploadId } = await uploadResponse.json();

  currentTime += 24 * 60 * 60 * 1000 - 1;
  const saveResponse = await postJson('/api/entries/gallery', {
    uploadId,
    date: '2026-10-12',
    alt: 'A photo',
  });
  assert.equal(saveResponse.status, 201);

  const expiringUploadResponse = await postUpload('photo.jpg', 'photo bytes');
  const expiringUpload = await expiringUploadResponse.json();
  currentTime += 24 * 60 * 60 * 1000;
  const expiredResponse = await postJson('/api/entries/gallery', {
    uploadId: expiringUpload.uploadId,
    date: '2026-10-12',
    alt: 'Another photo',
  });
  assert.equal(expiredResponse.status, 410);
  assert.match((await expiredResponse.json()).error, /upload the file again/i);
  assert.equal(existsSync(path.join(dataDir, 'pending-uploads', expiringUpload.uploadId)), false);
});

test('expired gallery drafts are removed when the server starts', async () => {
  const uploadResponse = await postUpload('photo.jpg', 'photo bytes');
  const { uploadId } = await uploadResponse.json();
  const pendingPath = path.join(dataDir, 'pending-uploads', uploadId);

  currentTime += 24 * 60 * 60 * 1000;
  await closeServer(server);
  server = createAdventureBookApi(apiOptions);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  assert.equal(existsSync(pendingPath), false);
  const response = await postJson('/api/entries/gallery', {
    uploadId,
    date: '2026-10-12',
    alt: 'An expired photo',
  });
  assert.equal(response.status, 410);
});

test('gallery draft deletion discards its files and is idempotent', async () => {
  const uploadResponse = await postUpload('photo.jpg', 'photo bytes');
  const { uploadId } = await uploadResponse.json();
  const pendingPath = path.join(dataDir, 'pending-uploads', uploadId);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`${baseUrl}/api/uploads/${uploadId}`, {
      method: 'DELETE',
      headers: { Origin: baseUrl },
    });
    assert.equal(response.status, 200);
  }
  assert.equal(existsSync(pendingPath), false);
});

test('mutations reject requests with a different origin', async () => {
  const response = await postJson(
    '/api/entries/adventures',
    { title: 'A day', date: '2026-10-12', description: 'Details' },
    'https://example.invalid',
  );
  assert.equal(response.status, 403);
});
