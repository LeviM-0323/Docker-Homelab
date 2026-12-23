import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const emptyEntries = {
  gallery: [],
  adventures: [],
  songs: [],
  screenMedia: [],
};

function readEntries(entriesPath) {
  const entries = JSON.parse(readFileSync(entriesPath, 'utf8'));
  for (const collection of Object.keys(emptyEntries)) {
    if (!Array.isArray(entries[collection])) {
      throw new Error(`Invalid entries store: ${collection} must be an array.`);
    }
  }
  return entries;
}

function writeEntries(entriesPath, entries) {
  const temporaryPath = `${entriesPath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryPath, `${JSON.stringify(entries, null, 2)}\n`, { flag: 'wx' });
    renameSync(temporaryPath, entriesPath);
  } catch (error) {
    rmSync(temporaryPath, { force: true });
    throw error;
  }
}

export function createEntriesStore(entriesPath) {
  mkdirSync(path.dirname(entriesPath), { recursive: true });
  if (!existsSync(entriesPath)) writeEntries(entriesPath, { ...emptyEntries });

  return {
    read() {
      return readEntries(entriesPath);
    },
    append(collection, entry) {
      const entries = readEntries(entriesPath);
      if (!Object.hasOwn(entries, collection) || !Array.isArray(entries[collection])) {
        throw new Error(`Unknown entries collection: ${collection}.`);
      }
      entries[collection].push(entry);
      writeEntries(entriesPath, entries);
    },
  };
}
