/**
 * Configuration and Storage Management for Nuvio for Google Search.
 * Direct web streaming configuration.
 */
(function (global) {
  'use strict';

  const DEFAULT_SETTINGS = {
    // Show the floating shortcut on film and television Knowledge Panels.
    enableFabFallback: true,

    // Automatically trigger search on Nuvio Web when navigated
    autoSearchWeb: true
  };

  function isContextInvalidated(err) {
    const msg = err && (err.message || String(err));
    return Boolean(msg && msg.includes('Extension context invalidated'));
  }

  function hasValidContext() {
    return !(global.nuvioBrowser && typeof global.nuvioBrowser.isContextValid === 'function' && !global.nuvioBrowser.isContextValid());
  }

  const NuvioStorage = {
    DEFAULTS: DEFAULT_SETTINGS,

    /**
     * Get all settings with defaults applied.
     */
    async getSettings() {
      if (!hasValidContext()) {
        return Object.assign({}, DEFAULT_SETTINGS);
      }
      try {
        const stored = await global.nuvioBrowser.storage.sync.get(DEFAULT_SETTINGS);
        return Object.assign({}, DEFAULT_SETTINGS, stored);
      } catch (e) {
        if (!isContextInvalidated(e)) {
          console.warn('[Nuvio] Failed to load settings from storage:', e);
        }
        return Object.assign({}, DEFAULT_SETTINGS);
      }
    },

    /**
     * Save one or more settings.
     */
    async saveSettings(settings) {
      if (!hasValidContext()) {
        return false;
      }
      try {
        await global.nuvioBrowser.storage.sync.set(settings);
        return true;
      } catch (e) {
        if (!isContextInvalidated(e)) {
          console.error('[Nuvio] Failed to save settings to storage:', e);
        }
        return false;
      }
    },

    /**
     * Reset settings back to initial defaults.
     */
    async resetSettings() {
      if (!hasValidContext()) {
        return false;
      }
      try {
        await global.nuvioBrowser.storage.sync.set(DEFAULT_SETTINGS);
        return true;
      } catch (e) {
        if (!isContextInvalidated(e)) {
          console.error('[Nuvio] Failed to reset settings:', e);
        }
        return false;
      }
    }
  };

  global.NuvioStorage = NuvioStorage;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
