/**
 * Cross-browser compatibility wrapper for WebExtension APIs.
 * Supports Chrome, Brave, Opera, Edge, Firefox, and compatible browsers.
 */
(function (global) {
  'use strict';

  if (global.nuvioBrowser) {
    return;
  }

  const api = typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null);

  if (!api) {
    console.warn('[Nuvio] Neither chrome nor browser extension API found.');
    global.nuvioBrowser = {};
    return;
  }

  // Wrap callback-based APIs with Promises if running on older Chrome or where browser.* promises are not native
  const promisify = (fn, context) => {
    return (...args) => {
      return new Promise((resolve, reject) => {
        try {
          fn.call(context, ...args, (result) => {
            const err = api.runtime && api.runtime.lastError;
            if (err) {
              reject(new Error(err.message || String(err)));
            } else {
              resolve(result);
            }
          });
        } catch (e) {
          reject(e);
        }
      });
    };
  };

  const isContextValid = () => {
    try {
      return Boolean(api && api.runtime && api.runtime.id);
    } catch (e) {
      return false;
    }
  };

  const invokeStorage = (storageArea, method, arg) => {
    return new Promise((resolve, reject) => {
      if (!storageArea || typeof storageArea[method] !== 'function') {
        reject(new Error(`Storage method ${method} unavailable`));
        return;
      }
      let settled = false;
      const done = (ok, value) => {
        if (settled) return;
        settled = true;
        if (ok) resolve(value);
        else reject(value);
      };
      try {
        const maybePromise = storageArea[method](arg, (result) => {
          const err = api.runtime && api.runtime.lastError;
          if (err) done(false, new Error(err.message || String(err)));
          else done(true, result);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(
            (result) => done(true, result),
            (err) => done(false, err)
          );
        }
      } catch (e) {
        done(false, e);
      }
    });
  };

  const nuvioBrowser = {
    isFirefox: typeof browser !== 'undefined' && Boolean(browser.runtime && browser.runtime.getURL && browser.runtime.getURL('').startsWith('moz-extension://')),
    isContextValid,
    raw: api,

    storage: {
      sync: {
        get: async (keys) => {
          if (!isContextValid()) return {};
          if (api.storage && api.storage.sync) {
            try {
              return (await invokeStorage(api.storage.sync, 'get', keys)) || {};
            } catch (e) {
              if (api.storage.local) {
                try {
                  return (await invokeStorage(api.storage.local, 'get', keys)) || {};
                } catch (localErr) {
                  return {};
                }
              }
            }
          } else if (api.storage && api.storage.local) {
            try {
              return (await invokeStorage(api.storage.local, 'get', keys)) || {};
            } catch (e) {
              return {};
            }
          }
          return {};
        },
        set: async (items) => {
          if (!isContextValid()) return;
          if (api.storage && api.storage.sync) {
            try {
              await invokeStorage(api.storage.sync, 'set', items);
              return;
            } catch (e) {
              if (api.storage.local) {
                try {
                  await invokeStorage(api.storage.local, 'set', items);
                } catch (localErr) {
                  // Ignore local fallback errors
                }
              }
            }
          } else if (api.storage && api.storage.local) {
            try {
              await invokeStorage(api.storage.local, 'set', items);
            } catch (e) {
              // Ignore local fallback errors
            }
          }
        },
        remove: async (keys) => {
          if (!isContextValid()) return;
          if (api.storage && api.storage.sync) {
            try {
              await invokeStorage(api.storage.sync, 'remove', keys);
            } catch (e) {
              if (api.storage.local) {
                try {
                  await invokeStorage(api.storage.local, 'remove', keys);
                } catch (localErr) {
                  // Ignore
                }
              }
            }
          }
        }
      },
      local: {
        get: async (keys) => {
          if (!isContextValid()) return {};
          if (api.storage && api.storage.local) {
            try {
              return (await invokeStorage(api.storage.local, 'get', keys)) || {};
            } catch (e) {
              return {};
            }
          }
          return {};
        },
        set: async (items) => {
          if (!isContextValid()) return;
          if (api.storage && api.storage.local) {
            try {
              await invokeStorage(api.storage.local, 'set', items);
            } catch (e) {
              // Ignore
            }
          }
        }
      }
    },

    runtime: {
      getURL: (path) => {
        try {
          return isContextValid() && typeof api.runtime.getURL === 'function' ? api.runtime.getURL(path) : path;
        } catch (e) {
          return path;
        }
      },
      sendMessage: (message) => {
        if (!isContextValid()) {
          return Promise.resolve(null);
        }
        if (api.runtime && typeof api.runtime.sendMessage === 'function') {
          return new Promise((resolve) => {
            try {
              api.runtime.sendMessage(message, (response) => {
                // Ignore lastError for unhandled messages
                resolve(response);
              });
            } catch (e) {
              resolve(null);
            }
          });
        }
        return Promise.resolve(null);
      },
      onMessage: api.runtime ? api.runtime.onMessage : null
    },

    tabs: {
      create: (createProperties) => {
        if (api.tabs && typeof api.tabs.create === 'function') {
          return promisify(api.tabs.create, api.tabs)(createProperties);
        }
        return Promise.resolve(null);
      }
    }
  };

  global.nuvioBrowser = nuvioBrowser;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
