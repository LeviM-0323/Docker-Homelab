import { formatDate } from '../utils/format-date.js';

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setEntryUrl(element, value) {
  if (!value) return false;
  const url = new URL(value, window.location.origin);
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  element.href = url.href;
  return true;
}

function createGalleryEntry(entry) {
  const figure = createElement('figure', 'gallery-card');
  const button = createElement('button', 'gallery-trigger');
  const label = entry.caption || entry.alt || 'Gallery item';
  button.type = 'button';
  button.dataset.lightboxTrigger = '';
  button.dataset.kind = entry.kind;
  button.dataset.src = entry.src;
  button.dataset.poster = entry.poster || '';
  button.dataset.alt = entry.alt || '';
  button.dataset.caption = entry.caption || '';
  button.dataset.date = entry.date || '';
  button.setAttribute('aria-label', `Open ${label} in lightbox`);

  if (entry.kind === 'video') {
    button.classList.add('gallery-video-trigger');
    const poster = createElement('img', 'gallery-video-poster');
    poster.src = entry.poster || '';
    poster.alt = '';
    poster.loading = 'lazy';
    poster.decoding = 'async';
    button.append(poster, createElement('span', 'gallery-video-open', 'Open'));
  } else {
    const image = createElement('img');
    image.src = entry.src;
    image.alt = entry.alt || '';
    image.loading = 'lazy';
    image.decoding = 'async';
    button.append(image);
  }

  figure.append(button);
  if (entry.caption || entry.date) {
    const caption = createElement('figcaption', 'gallery-caption');
    if (entry.caption) caption.append(createElement('span', '', entry.caption));
    if (entry.date) caption.append(createElement('span', 'gallery-date', entry.date));
    figure.append(caption);
  }
  return figure;
}

function createAdventureEntry(entry) {
  const article = createElement('article', 'adventure-card');
  const header = createElement('header', 'adventure-card__header');
  header.append(createElement('h2', '', entry.title));
  if (entry.date) {
    const time = createElement('time', '', formatDate(entry.date));
    time.dateTime = entry.date;
    header.append(time);
  }
  article.append(header, createElement('p', '', entry.description));
  return article;
}

function createSongEntry(entry) {
  const article = createElement('article', 'media-card media-card-compact media-card-song');
  const copy = createElement('div', 'media-copy');
  copy.append(
    createElement('p', 'eyebrow', 'Song'),
    createElement('h3', '', entry.title),
    createElement('p', 'media-meta', entry.artist),
  );
  if (entry.description) copy.append(createElement('p', '', entry.description));

  if (entry.spotifyEmbedUrl) {
    const player = createElement('iframe');
    player.src = entry.spotifyEmbedUrl;
    player.title = `Spotify player for ${entry.title}`;
    player.loading = 'lazy';
    player.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    copy.append(player);
  }
  if (entry.url) {
    const link = createElement('a', '', 'Open song link');
    if (setEntryUrl(link, entry.url)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      copy.append(link);
    }
  }
  article.append(copy);
  return article;
}

function createScreenMediaEntry(entry) {
  const article = createElement('article', 'media-card media-card-screen');
  if (entry.artworkSrc) {
    const artwork = createElement('img', 'media-poster');
    artwork.src = entry.artworkSrc;
    artwork.alt = `${entry.title} artwork`;
    artwork.loading = 'lazy';
    artwork.decoding = 'async';
    article.append(artwork);
  } else {
    const placeholder = createElement('div', 'media-poster media-poster-placeholder');
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.append(createElement('span', '', '[POSTER ART]'));
    article.append(placeholder);
  }

  const copy = createElement('div', 'media-copy');
  copy.append(createElement('p', 'eyebrow', entry.kind), createElement('h3', '', entry.title));
  if (entry.description) copy.append(createElement('p', '', entry.description));
  if (entry.url) {
    const link = createElement('a', '', 'Open media link');
    if (setEntryUrl(link, entry.url)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      copy.append(link);
    }
  }
  article.append(copy);
  return article;
}

const containers = [...document.querySelectorAll('[data-added-entries]')];
if (containers.length > 0) {
  const status = document.querySelector('[data-entry-load-status]');
  fetch('/api/entries', { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Entries request failed (${response.status}).`);
      const entries = await response.json();
      for (const container of containers) {
        const collection = container.dataset.addedEntries;
        if (!Array.isArray(entries[collection])) {
          throw new Error(`Entries response is missing the ${collection} collection.`);
        }
        const createEntry =
          collection === 'gallery'
            ? createGalleryEntry
            : collection === 'adventures'
              ? createAdventureEntry
              : collection === 'songs'
                ? createSongEntry
                : createScreenMediaEntry;
        for (const entry of entries[collection]) container.append(createEntry(entry));
      }
    })
    .catch((error) => {
      console.error('Could not load saved Adventure Book entries:', error);
      if (status) {
        status.textContent = 'New entries are temporarily unavailable. Existing content is still shown.';
        status.hidden = false;
      }
    });
}
