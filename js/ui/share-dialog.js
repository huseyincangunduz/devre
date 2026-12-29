import { encode, MAX_PARTS } from '../editor/share.js';

/** Dialog with a link that contains the current circuit. */
export function installShareDialog({ dialog, opener, store, i18n }) {
  const field = dialog.querySelector('input');
  const copy = dialog.querySelector('#share-copy'), send = dialog.querySelector('#share-send');
  const status = dialog.querySelector('#share-status');
  const say = (key) => { status.textContent = key ? i18n.t(key).replace('{n}', MAX_PARTS) : ''; };

  opener.onclick = async () => {
    const hash = await encode(store.doc);
    field.value = hash ? `${location.origin}${location.pathname}${hash}` : '';
    copy.disabled = send.disabled = !hash;
    send.hidden = !navigator.share;
    say(hash ? '' : 'shareTooLarge');
    dialog.showModal();
  };
  field.onfocus = () => field.select();
  copy.onclick = async () => say(await copyText(field) ? 'shareCopied' : 'shareCopyFailed');
  send.onclick = () => navigator.share({ title: i18n.t('title'), url: field.value }).catch((e) => {
    // Closing the system sheet is not an error.
    if (e.name !== 'AbortError') say('shareCopyFailed');
  });
}

/** The clipboard API needs HTTPS and may be blocked in iframes; fall back to selection. */
async function copyText(field) {
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.focus();
    field.select();
    return document.execCommand('copy');
  }
}
