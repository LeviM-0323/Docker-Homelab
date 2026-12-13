# Digital Adventure Book

A static Astro scrapbook with a homepage, a photo/video gallery, a media collection, and a dedicated video page. The visual theme uses restrained pink and white tones; all personal content remains owner-authored.

## Local development

```sh
npm ci
npm run dev
```

## Content

Personal copy and media entries live separately from the page components. Replace bracketed placeholders such as `[HOMEPAGE MESSAGE]`, `[PHOTO CAPTION]`, and `[SONG DESCRIPTION]` only with content you provide.

- `src/data/site-content.js` holds the site title, homepage message, and featured photograph.
- `src/data/gallery-items.js` holds photo and video entries. Add an entry to the array; `caption` and `date` are optional.
- `src/data/media-items.js` holds songs and movies/shows. Add optional external links or Spotify embed URLs only when you choose them.
- `src/data/video-content.js` holds the video path, owner-written introduction, and download filename.

Place owner photos in `src/assets/images/` and import them in the matching data file. For each gallery photo, add an import to `src/data/gallery-items.js` and set that entry's `src`; set the featured image import in `src/data/site-content.js`. Astro creates responsive AVIF/WebP variants for these local images, lazy-loads gallery items, and prioritizes the featured image. The visible placeholder image is a generic `[PHOTO PLACEHOLDER]` stand-in, not personal content.

Place gallery videos under `public/videos/` and music artwork under `public/music/`; use paths relative to `public/`, beginning with `/`, for those files. Use a broadly compatible MP4 video (H.264 video with AAC audio); the video page offers playback and download when a video path is configured. Prefer a new filename when replacing an asset so browser caches do not retain the old file.

## Build and test

```sh
npm run build
docker build -t adventurebook .
docker run --rm --detach --name adventurebook-local -p 8080:80 adventurebook
```

With the container running, execute the browser acceptance tests:

```sh
BASE_URL=http://127.0.0.1:8080 npm test
docker stop adventurebook-local
```

The Nginx container serves only the generated static output and can be placed behind an existing reverse proxy. Static hosting provides no authentication; configure access restrictions at the reverse proxy if the site should not be public. No application server or database is required.