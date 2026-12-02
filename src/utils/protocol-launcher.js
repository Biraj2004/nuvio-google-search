/**
 * Direct Nuvio Web Launcher for Google Search.
 * Opens movies and series directly in Nuvio Web (https://nuvio-web-enhanced-rho.vercel.app/).
 * Zero Windows app invocation, zero popups.
 */
(function (global) {
  'use strict';

  const NuvioLauncher = {
    /**
     * Build the Nuvio Web URL for the given media item.
     *
     * @param {Object} media - { title, year, contentType, imdbId }
     * @returns {string} Web URL
     */
    buildWebUrl(media) {
      const params = new URLSearchParams();

      if (media.title) {
        params.set('q', media.title);
      }
      if (media.imdbId) {
        params.set('imdb', media.imdbId);
      }
      if (media.contentType) {
        params.set('type', media.contentType);
      }
      if (media.year) {
        params.set('year', String(media.year));
      }

      return `https://nuvio-web-enhanced-rho.vercel.app/search?${params.toString()}`;
    },

    /**
     * Open a URL in a new browser tab safely.
     *
     * @param {string} url
     */
    openInNewTab(url) {
      if (typeof window !== 'undefined' && window.open) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else if (global.open) {
        global.open(url, '_blank', 'noopener,noreferrer');
      }
    },

    /**
     * Directly launch the title in Nuvio Web in a new tab.
     *
     * @param {Object} media - { title, year, contentType, imdbId }
     */
    launch(media) {
      this.openInNewTab(this.buildWebUrl(media));
    }
  };

  global.NuvioLauncher = NuvioLauncher;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
