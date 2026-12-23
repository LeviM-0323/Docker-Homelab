import { createServer } from 'node:http';
import path from 'node:path';
import { createEntriesStore } from './entries-store.js';
import { createGalleryDrafts, GalleryDraftError } from './gallery-drafts.js';

const maxMultipartBytes = 101 * 1024 * 1024;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function fail(status, message) {
  throw new ApiError(status, message);
}

async function readBody(request, limit) {
  const declaredLength = Number(request.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    fail(413, 'Request is too large.');
  }

  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > limit) fail(413, 'Request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(request) {
  const body = await readBody(request, 1024 * 1024);
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    fail(400, 'Request body must be valid JSON.');
  }
}

async function readFormData(request) {
  const body = await readBody(request, maxMultipartBytes);
  try {
    const formRequest = new Request(`http://${request.headers.host}${request.url}`, {
      method: 'POST',
      headers: request.headers,
      body,
      duplex: 'half',
    });
    return await formRequest.formData();
  } catch {
    fail(400, 'Upload must be a valid multipart form.');
  }
}

function requireSameOrigin(request) {
  const origin = request.headers.origin;
  const host = request.headers.host;
  if (!origin || !host) fail(403, 'Requests must come from this site.');

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    fail(403, 'Requests must come from this site.');
  }
  if (originHost.toLowerCase() !== host.toLowerCase()) {
    fail(403, 'Requests must come from this site.');
  }
}

function requiredText(value, field, maxLength = 2000) {
  if (typeof value !== 'string' || !value.trim()) {
    fail(400, `${field} is required.`);
  }
  const result = value.trim();
  if (result.length > maxLength) fail(400, `${field} is too long.`);
  return result;
}

function optionalText(value, field, maxLength = 2000) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') fail(400, `${field} must be text.`);
  const result = value.trim();
  if (result.length > maxLength) fail(400, `${field} is too long.`);
  return result;
}

function requiredDate(value) {
  const date = requiredText(value, 'Date', 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'Date must be a valid calendar date.');
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    fail(400, 'Date must be a valid calendar date.');
  }
  return date;
}

function externalUrl(value, field, { optional = false } = {}) {
  const text = optional ? optionalText(value, field, 2048) : requiredText(value, field, 2048);
  if (!text) return '';

  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    fail(400, `${field} must be an absolute HTTP or HTTPS URL.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    fail(400, `${field} must be an HTTP or HTTPS URL.`);
  }
  return parsed.href;
}

function spotifyEmbedUrl(url) {
  if (!url) return '';
  const parsed = new URL(url);
  const match = parsed.pathname.match(/^\/(track|album|playlist)\/([A-Za-z0-9]+)\/?$/);
  return parsed.hostname === 'open.spotify.com' && match
    ? `https://open.spotify.com/embed/${match[1]}/${match[2]}`
    : '';
}

export function createAdventureBookApi({
  dataDir = process.env.ENTRIES_DIR || path.resolve('runtime-data'),
  galleryDir = process.env.GALLERY_DIR || path.resolve('public/images/gallery'),
  converterScript = process.env.CONVERTER_SCRIPT || path.resolve('convert-heic.sh'),
  metadataReader,
  convertUpload,
  now = Date.now,
  cleanupEveryMs,
} = {}) {
  const entriesStore = createEntriesStore(path.join(dataDir, 'entries.json'));
  const galleryDrafts = createGalleryDrafts({
    dataDir,
    galleryDir,
    converterScript,
    metadataReader,
    convertUpload,
    entriesStore,
    now,
    cleanupEveryMs,
  });

  async function handle(request, response) {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(response, 200, { status: 'ok' });
    }
    if (request.method === 'GET' && url.pathname === '/api/entries') {
      return sendJson(response, 200, entriesStore.read());
    }

    if (['POST', 'DELETE'].includes(request.method)) requireSameOrigin(request);

    if (request.method === 'POST' && url.pathname === '/api/uploads') {
      const form = await readFormData(request);
      return sendJson(response, 201, await galleryDrafts.create(form.get('file')));
    }

    const uploadMatch = url.pathname.match(/^\/api\/uploads\/([^/]+)$/);
    if (request.method === 'DELETE' && uploadMatch) {
      galleryDrafts.discard(uploadMatch[1]);
      return sendJson(response, 200, { deleted: true });
    }

    if (request.method === 'POST' && url.pathname === '/api/entries/gallery') {
      const entry = galleryDrafts.publish(await readJson(request));
      return sendJson(response, 201, { entry });
    }

    if (request.method === 'POST' && url.pathname === '/api/entries/adventures') {
      const body = await readJson(request);
      const entry = {
        title: requiredText(body.title, 'Title', 200),
        date: requiredDate(body.date),
        description: requiredText(body.description, 'Description', 5000),
        images: [],
      };
      entriesStore.append('adventures', entry);
      return sendJson(response, 201, { entry });
    }

    if (request.method === 'POST' && url.pathname === '/api/entries/media') {
      const body = await readJson(request);
      const title = requiredText(body.title, 'Title', 200);
      const description = optionalText(body.description, 'Description', 5000);
      let collection;
      let entry;

      if (body.kind === 'song') {
        collection = 'songs';
        const urlValue = externalUrl(body.url, 'Song URL');
        const suppliedEmbedUrl = externalUrl(body.spotifyEmbedUrl, 'Spotify embed URL', {
          optional: true,
        });
        if (suppliedEmbedUrl) {
          const embed = new URL(suppliedEmbedUrl);
          if (
            embed.protocol !== 'https:' ||
            embed.hostname !== 'open.spotify.com' ||
            !/^\/embed\/(?:track|album|playlist)\/[A-Za-z0-9]+\/?$/.test(embed.pathname)
          ) {
            fail(
              400,
              'Spotify embed URL must point to an embedded Spotify track, album, or playlist.',
            );
          }
        }
        entry = {
          title,
          artist: requiredText(body.artist, 'Artist', 200),
          description,
          url: urlValue,
          spotifyEmbedUrl: suppliedEmbedUrl || spotifyEmbedUrl(urlValue),
        };
      } else if (body.kind === 'movie' || body.kind === 'show') {
        collection = 'screenMedia';
        entry = {
          kind: body.kind === 'movie' ? '[MOVIE]' : '[SHOW]',
          title,
          description,
          artworkSrc: externalUrl(body.artworkSrc, 'Artwork URL', { optional: true }),
          url: externalUrl(body.url, 'Media URL', { optional: true }),
        };
      } else {
        fail(400, 'Choose Song, Movie, or TV show.');
      }

      entriesStore.append(collection, entry);
      return sendJson(response, 201, { collection, entry });
    }

    fail(404, 'Not found.');
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      const status =
        error instanceof ApiError || error instanceof GalleryDraftError ? error.status : 500;
      if (status >= 500) console.error('Adventure Book API request failed:', error);
      sendJson(response, status, {
        error: status === 500 ? 'The request could not be completed.' : error.message,
      });
    });
  });
  server.on('close', () => galleryDrafts.close());
  return server;
}
