const dialog = document.querySelector('[data-lightbox]');

if (dialog instanceof HTMLDialogElement) {
  const image = dialog.querySelector('[data-lightbox-image]');
  const video = dialog.querySelector('[data-lightbox-video]');
  const placeholder = dialog.querySelector('[data-lightbox-placeholder]');
  const placeholderText = placeholder?.querySelector('span');
  const caption = dialog.querySelector('[data-lightbox-caption]');
  const date = dialog.querySelector('[data-lightbox-date]');
  const previous = dialog.querySelector('[data-lightbox-previous]');
  const next = dialog.querySelector('[data-lightbox-next]');
  let activeIndex = 0;

  const showItem = (index) => {
    const triggers = [...document.querySelectorAll('[data-lightbox-trigger]')];
    if (triggers.length === 0) return;
    activeIndex = (index + triggers.length) % triggers.length;
    const trigger = triggers[activeIndex];
    const source = trigger.dataset.src;
    const alt = trigger.dataset.alt || '';
    const itemCaption = trigger.dataset.caption || alt;
    const itemDate = trigger.dataset.date || '';
    const isVideo = trigger.dataset.kind === 'video';

    if (video instanceof HTMLVideoElement) {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.hidden = true;
    }

    if (isVideo && source && video instanceof HTMLVideoElement) {
      if (image instanceof HTMLImageElement) {
        image.removeAttribute('src');
        image.hidden = true;
      }
      if (placeholder) placeholder.hidden = true;
      video.src = source;
      video.poster = trigger.dataset.poster || '';
      video.setAttribute('aria-label', itemCaption);
      video.hidden = false;
      video.load();
    } else if (!isVideo && source && image instanceof HTMLImageElement) {
      image.src = source;
      image.alt = alt;
      image.hidden = false;
      if (placeholder) placeholder.hidden = true;
    } else {
      if (image instanceof HTMLImageElement) {
        image.removeAttribute('src');
        image.hidden = true;
      }
      if (placeholder) placeholder.hidden = false;
      if (placeholderText) placeholderText.textContent = itemCaption;
    }

    if (caption) caption.textContent = itemCaption;
    if (date) {
      date.textContent = itemDate;
      date.hidden = !itemDate;
    }

    const onlyOneItem = triggers.length < 2;
    if (previous instanceof HTMLButtonElement) previous.disabled = onlyOneItem;
    if (next instanceof HTMLButtonElement) next.disabled = onlyOneItem;
  };

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest('[data-lightbox-trigger]');
    if (!(trigger instanceof HTMLButtonElement)) return;
    const triggers = [...document.querySelectorAll('[data-lightbox-trigger]')];
    const index = triggers.indexOf(trigger);
    if (index === -1) return;
    showItem(index);
    if (!dialog.open) dialog.showModal();
  });

  previous?.addEventListener('click', () => showItem(activeIndex - 1));
  next?.addEventListener('click', () => showItem(activeIndex + 1));
  dialog.querySelector('[data-lightbox-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (video instanceof HTMLVideoElement) {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.hidden = true;
      video.load();
    }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showItem(activeIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      showItem(activeIndex + 1);
    }
  });
}
