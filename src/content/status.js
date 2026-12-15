window.addEventListener('message', (event) => {
  if (
    event.source !== window ||
    event.origin !== window.location.origin ||
    event.data?.type !== 'nuvio:search-status-request' ||
    typeof event.data.id !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(event.data.id)
  ) {
    return;
  }

  try {
    const runtime = typeof browser !== 'undefined' && browser.runtime?.getManifest
      ? browser.runtime
      : chrome.runtime;
    const { version } = runtime.getManifest();
    window.postMessage(
      { type: 'nuvio:search-status-response', id: event.data.id, version },
      event.origin
    );
  } catch {
    // An open tab can retain this listener after the extension is disabled or reloaded.
  }
});
