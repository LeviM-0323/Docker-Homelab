async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(result.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

function setStatus(element, message, state = 'info') {
  if (!element) return;
  element.textContent = message;
  element.hidden = !message;
  element.dataset.state = state;
}

async function deletePendingUpload(uploadId) {
  await requestJson(`/api/uploads/${encodeURIComponent(uploadId)}`, { method: 'DELETE' });
}

document.querySelectorAll('[data-content-editor]').forEach((editor) => {
  const dialog = editor.querySelector('[data-editor-dialog]');
  const form = editor.querySelector('[data-editor-form]');
  const status = editor.querySelector('[data-editor-status]');
  const pageStatus = editor.querySelector('[data-editor-page-status]');
  const submit = editor.querySelector('[data-editor-submit]');
  const closeButtons = editor.querySelectorAll('[data-editor-close]');
  const fileInput = editor.querySelector('[data-upload-file]');
  const dateField = editor.querySelector('[data-upload-date-field]');
  const dateInput = editor.querySelector('[data-upload-date]');
  const dateHelp = editor.querySelector('[data-upload-date-help]');
  const mediaKind = editor.querySelector('[data-media-kind]');
  let committed = false;

  editor.querySelector('[data-editor-open]')?.addEventListener('click', () => {
    setStatus(status, '');
    dialog?.showModal();
  });

  closeButtons.forEach((button) => button.addEventListener('click', () => dialog?.close()));
  dialog?.addEventListener('cancel', (event) => {
    if (form?.dataset.busy === 'true') event.preventDefault();
  });

  const updateMediaFields = () => {
    if (!(mediaKind instanceof HTMLSelectElement)) return;
    const songFields = editor.querySelector('[data-media-fields="song"]');
    const screenFields = editor.querySelector('[data-media-fields="screen"]');
    const isSong = mediaKind.value === 'song';
    if (songFields) songFields.hidden = !isSong;
    if (screenFields) screenFields.hidden = isSong;
    const artist = form.querySelector('[name="artist"]');
    const songUrl = form.querySelector('[name="url"]');
    if (artist instanceof HTMLInputElement) artist.required = isSong;
    if (songUrl instanceof HTMLInputElement) songUrl.required = isSong;
  };

  mediaKind?.addEventListener('change', updateMediaFields);
  updateMediaFields();

  fileInput?.addEventListener('change', () => {
    const uploadId = form.dataset.uploadId;
    delete form.dataset.uploadId;
    if (uploadId) {
      deletePendingUpload(uploadId).catch((error) => {
        console.error('Could not remove the replaced pending upload:', error);
        setStatus(pageStatus, 'Could not remove the previous temporary upload.', 'error');
      });
    }
    if (dateInput instanceof HTMLInputElement) {
      dateInput.value = '';
      dateInput.required = false;
    }
    if (dateField) dateField.hidden = true;
    setStatus(status, '');
  });

  dialog?.addEventListener('close', () => {
    const uploadId = form.dataset.uploadId;
    if (uploadId && !committed) {
      deletePendingUpload(uploadId).catch((error) => {
        console.error('Could not remove the cancelled pending upload:', error);
        setStatus(pageStatus, 'Could not remove the cancelled temporary upload.', 'error');
      });
    }
    form.reset();
    delete form.dataset.uploadId;
    delete form.dataset.busy;
    if (dateField) dateField.hidden = true;
    if (dateInput instanceof HTMLInputElement) dateInput.required = false;
    setStatus(status, '');
    committed = false;
    updateMediaFields();
    if (submit) {
      submit.disabled = false;
      submit.textContent = editor.dataset.contentEditor === 'gallery' ? 'Upload and add' : 'Save entry';
    }
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    form.dataset.busy = 'true';
    if (submit) submit.disabled = true;
    closeButtons.forEach((button) => {
      button.disabled = true;
    });
    setStatus(status, editor.dataset.contentEditor === 'gallery' ? 'Uploading and converting…' : 'Saving…');

    try {
      const collection = editor.dataset.contentEditor;
      let endpoint;
      let payload;

      if (collection === 'gallery') {
        let uploadId = form.dataset.uploadId;
        if (!uploadId) {
          const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
          if (!file) throw new Error('Choose an image or video file.');
          const uploadForm = new FormData();
          uploadForm.append('file', file);
          const upload = await requestJson('/api/uploads', { method: 'POST', body: uploadForm });
          uploadId = upload.uploadId;
          form.dataset.uploadId = uploadId;
          if (dateInput instanceof HTMLInputElement) {
            dateInput.value = upload.metadataDate || '';
            dateInput.required = true;
          }
          if (dateField) dateField.hidden = false;
          if (dateHelp) {
            dateHelp.textContent = upload.metadataDate
              ? 'Date read from the file metadata. You can adjust it before saving.'
              : upload.metadataUnavailable
                ? 'The file date could not be read. Enter the date manually to continue.'
                : 'No date metadata was found. Enter the date manually to continue.';
          }
          if (!upload.metadataDate) {
            setStatus(status, 'The file is converted. Add its date to finish saving.');
            if (submit) {
              submit.disabled = false;
              submit.textContent = 'Save entry';
            }
            return;
          }
        }

        endpoint = '/api/entries/gallery';
        payload = {
          uploadId,
          date: dateInput instanceof HTMLInputElement ? dateInput.value : '',
          alt: form.querySelector('[name="alt"]').value,
          caption: form.querySelector('[name="caption"]').value,
        };
      } else if (collection === 'adventures') {
        endpoint = '/api/entries/adventures';
        payload = {
          title: form.querySelector('[name="title"]').value,
          date: form.querySelector('[name="date"]').value,
          description: form.querySelector('[name="description"]').value,
        };
      } else {
        endpoint = '/api/entries/media';
        const kind = mediaKind.value;
        payload = {
          kind,
          title: form.querySelector('[name="title"]').value,
          description: form.querySelector('[name="description"]').value,
          ...(kind === 'song'
            ? {
                artist: form.querySelector('[name="artist"]').value,
                url: form.querySelector('[name="url"]').value,
                spotifyEmbedUrl: form.querySelector('[name="spotifyEmbedUrl"]').value,
              }
            : {
                url: form.querySelector('[name="screenUrl"]').value,
                artworkSrc: form.querySelector('[name="artworkSrc"]').value,
              }),
        };
      }

      await requestJson(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      committed = true;
      setStatus(status, 'Saved. Refreshing the page…');
      window.location.reload();
    } catch (error) {
      if (error?.status === 410 && editor.dataset.contentEditor === 'gallery') {
        delete form.dataset.uploadId;
        if (fileInput instanceof HTMLInputElement) fileInput.value = '';
        if (dateInput instanceof HTMLInputElement) {
          dateInput.value = '';
          dateInput.required = false;
        }
        if (dateField) dateField.hidden = true;
        if (submit) submit.textContent = 'Upload and add';
      }
      setStatus(status, error instanceof Error ? error.message : 'The entry could not be saved.', 'error');
    } finally {
      delete form.dataset.busy;
      closeButtons.forEach((button) => {
        button.disabled = false;
      });
      if (submit) submit.disabled = false;
    }
  });
});
