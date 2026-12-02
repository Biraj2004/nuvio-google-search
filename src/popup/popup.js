/**
 * Popup Menu Controller for Nuvio for Google Search.
 */
document.addEventListener('DOMContentLoaded', () => {
  const btnOpenWeb = document.getElementById('btn-open-web');
  const btnOptions = document.getElementById('btn-open-options');
  const webLink = document.getElementById('nuvio-web-link');
  const versionEl = document.getElementById('extension-version');

  // Display version
  if (versionEl && window.nuvioBrowser && window.nuvioBrowser.raw && window.nuvioBrowser.raw.runtime && window.nuvioBrowser.raw.runtime.getManifest) {
    versionEl.textContent = `v${window.nuvioBrowser.raw.runtime.getManifest().version}`;
  }

  // Open Web Client button
  if (btnOpenWeb && webLink) {
    btnOpenWeb.addEventListener('click', () => {
      window.open(webLink.href, '_blank', 'noopener,noreferrer');
    });
  }

  // Open Options page
  if (btnOptions) {
    btnOptions.addEventListener('click', () => {
      if (window.nuvioBrowser && window.nuvioBrowser.raw && window.nuvioBrowser.raw.runtime && window.nuvioBrowser.raw.runtime.openOptionsPage) {
        window.nuvioBrowser.raw.runtime.openOptionsPage();
      } else {
        window.open('../options/options.html', '_blank', 'noopener,noreferrer');
      }
    });
  }
});
