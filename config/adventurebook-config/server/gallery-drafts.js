import { randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const imageExtensions = new Set(['.heic', '.heif', '.jpg', '.jpeg', '.png', '.webp']);
const videoExtensions = new Set(['.mov', '.mp4', '.m4v', '.webm']);
const maxUploadBytes = 100 * 1024 * 1024;
const maxMultipartBytes = maxUploadBytes + 1024 * 1024;
const draftLifetimeMs = 24 * 60 * 60 * 1000;
const cleanupIntervalMs = 60 * 60 * 1000;

export class GalleryDraftError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new GalleryDraftError(status, message);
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

function parseCaptureDate(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : null;
}

async function extractCaptureDate(filePath) {
  const { stdout } = await execFile(
    'exiftool',
    [
      '-json',
      '-DateTimeOriginal',
      '-CreateDate',
      '-MediaCreateDate',
      '-TrackCreateDate',
      filePath,
    ],
    { maxBuffer: 1024 * 1024, timeout: 15000 },
  );
  const [metadata] = JSON.parse(stdout);
  for (const field of [
    'DateTimeOriginal',
    'CreateDate',
    'MediaCreateDate',
    'TrackCreateDate',
  ]) {
    const date = parseCaptureDate(metadata?.[field]);
    if (date) return date;
  }
  return null;
}

function isUploadId(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function publishFile(source, destination) {
  if (existsSync(destination)) fail(409, 'An uploaded file with this identifier already exists.');
  const temporaryPath = `${destination}.uploading`;
  copyFileSync(source, temporaryPath);
  renameSync(temporaryPath, destination);
}

function uploadCreatedAt(upload, uploadPath) {
  if (Number.isFinite(upload.createdAt)) return upload.createdAt;
  if (Number.isFinite(upload.startedAt)) return upload.startedAt;
  return statSync(uploadPath).mtimeMs;
}

export function createGalleryDrafts({
  dataDir,
  galleryDir,
  converterScript = process.env.CONVERTER_SCRIPT || path.resolve('convert-heic.sh'),
  metadataReader = extractCaptureDate,
  convertUpload = async (inputPath, outputDir) => {
    await execFile('/bin/sh', [converterScript, inputPath, outputDir], {
      maxBuffer: 1024 * 1024,
      timeout: 120000,
    });
  },
  entriesStore,
  now = Date.now,
  cleanupEveryMs = cleanupIntervalMs,
}) {
  const pendingDir = path.join(dataDir, 'pending-uploads');
  mkdirSync(pendingDir, { recursive: true });
  mkdirSync(galleryDir, { recursive: true });

  function cleanupExpiredDrafts() {
    const currentTime = now();
    for (const draft of readdirSync(pendingDir, { withFileTypes: true })) {
      if (!draft.isDirectory()) continue;
      const uploadDir = path.join(pendingDir, draft.name);
      const metadataPath = path.join(uploadDir, 'upload.json');
      let createdAt;
      try {
        const upload = JSON.parse(readFileSync(metadataPath, 'utf8'));
        createdAt = uploadCreatedAt(upload, metadataPath);
      } catch (error) {
        console.error(`Could not inspect gallery draft ${draft.name}; using its directory age:`, error);
        try {
          createdAt = statSync(uploadDir).mtimeMs;
        } catch (statError) {
          console.error(`Could not determine the age of gallery draft ${draft.name}:`, statError);
          continue;
        }
      }

      if (currentTime - createdAt < draftLifetimeMs) continue;
      try {
        rmSync(uploadDir, { recursive: true, force: true });
      } catch (error) {
        console.error(`Could not expire gallery draft ${draft.name}:`, error);
      }
    }
  }

  function readDraft(uploadId) {
    if (!isUploadId(uploadId)) fail(400, 'Invalid upload identifier.');
    const uploadDir = path.join(pendingDir, uploadId);
    const metadataPath = path.join(uploadDir, 'upload.json');
    let upload;
    try {
      upload = JSON.parse(readFileSync(metadataPath, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') {
        fail(410, 'This gallery draft expired or is no longer available. Upload the file again.');
      }
      throw error;
    }

    if (now() - uploadCreatedAt(upload, metadataPath) >= draftLifetimeMs) {
      try {
        rmSync(uploadDir, { recursive: true, force: true });
      } catch (error) {
        console.error(`Could not remove expired gallery draft ${uploadId}:`, error);
      }
      fail(410, 'This gallery draft expired. Upload the file again.');
    }
    if (!upload.kind || !upload.convertedFile) {
      fail(410, 'This gallery draft is no longer available. Upload the file again.');
    }
    return { upload, uploadDir };
  }

  async function create(file) {
    if (!file || typeof file.arrayBuffer !== 'function' || !file.name) {
      fail(400, 'Choose an image or video file to upload.');
    }
    if (file.size < 1) fail(400, 'The selected file is empty.');
    if (file.size > maxUploadBytes) fail(413, 'Files must be smaller than 100 MB.');

    const extension = path.extname(file.name).toLowerCase();
    const kind = imageExtensions.has(extension)
      ? 'photo'
      : videoExtensions.has(extension)
        ? 'video'
        : null;
    if (!kind) fail(415, 'Use a supported image or video file.');

    const uploadId = randomUUID();
    const uploadDir = path.join(pendingDir, uploadId);
    const convertedDir = path.join(uploadDir, 'converted');
    mkdirSync(convertedDir, { recursive: true });
    const metadataPath = path.join(uploadDir, 'upload.json');
    const startedAt = now();
    writeFileSync(metadataPath, JSON.stringify({ startedAt }), { flag: 'wx' });
    const inputPath = path.join(uploadDir, `source${extension}`);
    const bytes = Buffer.from(await file.arrayBuffer());
    writeFileSync(inputPath, bytes, { flag: 'wx' });

    let metadataDate = null;
    let metadataUnavailable = false;
    try {
      metadataDate = await metadataReader(inputPath);
    } catch (error) {
      metadataUnavailable = true;
      console.error(`Unable to read capture date for upload ${uploadId}:`, error);
    }

    try {
      await convertUpload(inputPath, convertedDir);
    } catch (error) {
      rmSync(uploadDir, { recursive: true, force: true });
      console.error(`Media conversion failed for upload ${uploadId}:`, error);
      fail(422, 'The uploaded file could not be converted.');
    }

    const convertedExtension = kind === 'photo' ? 'jpg' : 'mp4';
    const convertedFile = `source.${convertedExtension}`;
    const posterFile = kind === 'video' ? 'source-poster.jpg' : '';
    const convertedPath = path.join(convertedDir, convertedFile);
    if (!existsSync(convertedPath) || (posterFile && !existsSync(path.join(convertedDir, posterFile)))) {
      rmSync(uploadDir, { recursive: true, force: true });
      fail(422, 'The media converter did not produce a usable file.');
    }

    const createdAt = now();
    writeFileSync(metadataPath, JSON.stringify({ startedAt, createdAt, kind, convertedFile, posterFile }));
    return {
      uploadId,
      kind,
      metadataDate: parseCaptureDate(metadataDate),
      metadataUnavailable,
    };
  }

  function publish({ uploadId, date: dateValue, alt: altValue, caption: captionValue }) {
    const { upload, uploadDir } = readDraft(uploadId);
    const date = requiredDate(dateValue);
    const alt = requiredText(altValue, 'Alternative text', 500);
    const caption = optionalText(captionValue, 'Caption', 500);
    const sourcePath = path.join(uploadDir, 'converted', upload.convertedFile);
    const sourceName = `${uploadId}.${upload.convertedFile.split('.').at(-1)}`;
    const sourceDestination = path.join(galleryDir, sourceName);
    const publishedPaths = [];
    let entry;

    try {
      publishFile(sourcePath, sourceDestination);
      publishedPaths.push(sourceDestination);
      let poster = '';
      if (upload.posterFile) {
        const posterName = `${uploadId}-poster.jpg`;
        const posterDestination = path.join(galleryDir, posterName);
        publishFile(path.join(uploadDir, 'converted', upload.posterFile), posterDestination);
        publishedPaths.push(posterDestination);
        poster = `/images/gallery/${posterName}`;
      }

      entry = {
        kind: upload.kind,
        src: `/images/gallery/${sourceName}`,
        alt,
        caption,
        date,
        ...(poster ? { poster } : {}),
      };
      entriesStore.append('gallery', entry);
    } catch (error) {
      for (const publishedPath of publishedPaths) rmSync(publishedPath, { force: true });
      throw error;
    }

    try {
      rmSync(uploadDir, { recursive: true });
    } catch (error) {
      console.error(`Could not remove completed gallery draft ${uploadId}:`, error);
    }
    return entry;
  }

  function discard(uploadId) {
    if (!isUploadId(uploadId)) fail(400, 'Invalid upload identifier.');
    rmSync(path.join(pendingDir, uploadId), { recursive: true, force: true });
  }

  cleanupExpiredDrafts();
  const cleanupTimer = setInterval(() => {
    try {
      cleanupExpiredDrafts();
    } catch (error) {
      console.error('Could not sweep expired gallery drafts:', error);
    }
  }, cleanupEveryMs);
  cleanupTimer.unref();

  return {
    create,
    publish,
    discard,
    close() {
      clearInterval(cleanupTimer);
    },
  };
}
