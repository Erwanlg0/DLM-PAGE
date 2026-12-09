(function (root) {
  'use strict';

  const CONFIG_KEY = 'dlm_gravure_config_v1';
  const THEME_KEY = 'dlm_gravure_theme_v1';
  const DB_NAME = 'dlm_gravure_db_v1';
  const DB_VERSION = 1;
  const DEFAULT_APP_VERSION = '1.0.33';
  const CURRENT_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbwvtshWw3uwIGB5Se-C4Kbd1I7pRdUgMdUGSUM-zZ9MjKSd0caZscWOWR3vCnpStBPxsQ/exec';
  const SCRIPT_URL_MIGRATIONS = {
    'https://script.google.com/macros/s/AKfycbzBaPuNN5EeGeMzCfWg1dZ6cqMIUYIjfzCB0etPYs-o-T75EGTtE1zxU1olL-NjeN2yvw/exec': CURRENT_SCRIPT_URL,
    'https://script.google.com/macros/s/AKfycbyegJTclY_mlCSgy124AEtDdo23YEDdVjAJPEPTWGSpT5rWIoaYUj4gTkXa3Om3uZ1Tyg/exec': CURRENT_SCRIPT_URL,
    'https://script.google.com/macros/s/AKfycbwJ9ws6UYA2F2u6fJAztoMGhf8c9ZQIilocKn1bPxJt13_xVxWF1tiznIVU78OHmMWjjQ/exec': CURRENT_SCRIPT_URL,
    'https://script.google.com/macros/s/AKfycbzwIYxPBlS_eRH5xwUq_6JCiJ2PJOEF3Axn9QO5ZboZTTNmAPIbxrIYi16gN8pW2RE59g/exec': CURRENT_SCRIPT_URL,
    'https://script.google.com/macros/s/AKfycbzLq0MlsQwC2xiWWgsQXeLFy-o18wNUvWB_dQCuGrW-2gFk_JvMFMcyZMx5f4mtA8WK3Q/exec': CURRENT_SCRIPT_URL,
    'https://script.google.com/macros/s/AKfycbyp54YG7kfHCYyLSspW01F_riXEnX82HCPrhQqWLSzkuP4_CxY2vGClA8U2bAO0R2BuMQ/exec': CURRENT_SCRIPT_URL
  };

  function migrateScriptUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) {
      return '';
    }
    return SCRIPT_URL_MIGRATIONS[trimmed] || trimmed;
  }

  function loadTheme() {
    try {
      const val = localStorage.getItem(THEME_KEY);
      if (val === 'light' || val === 'dark' || val === 'system') {
        return val;
      }
      return 'dark';
    } catch (_err) {
      return 'dark';
    }
  }

  function saveTheme(theme) {
    try {
      const normalized = (theme === 'light' || theme === 'dark' || theme === 'system') ? theme : 'dark';
      localStorage.setItem(THEME_KEY, normalized);
    } catch (_err) {
      // Ignore storage quota / private mode failures
    }
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) {
        return { url: '', token: '', agent: '', version: DEFAULT_APP_VERSION };
      }
      const parsed = JSON.parse(raw);
      const rawUrl = String(parsed.url || '').trim();
      const migratedUrl = migrateScriptUrl(rawUrl);
      const cfg = {
        url: migratedUrl,
        token: String(parsed.token || '').trim(),
        agent: String(parsed.agent || '').trim(),
        version: DEFAULT_APP_VERSION
      };
      if (migratedUrl !== rawUrl) {
        try {
          saveConfig(cfg);
        } catch (_err) {
          // Ignore storage write failures during migration
        }
      }
      return cfg;
    } catch (_err) {
      return { url: '', token: '', agent: '', version: DEFAULT_APP_VERSION };
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify({
      url: String((cfg && cfg.url) || '').trim(),
      token: String((cfg && cfg.token) || '').trim(),
      agent: String((cfg && cfg.agent) || '').trim()
    }));
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains('snapshot')) {
          db.createObjectStore('snapshot', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('queue')) {
          db.createObjectStore('queue', { keyPath: 'requestId' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function saveSnapshot(snapshot) {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('snapshot', 'readwrite');
      tx.objectStore('snapshot').put({ key: 'latest', data: snapshot });
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  async function loadSnapshot() {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('snapshot', 'readonly');
      const req = tx.objectStore('snapshot').get('latest');
      req.onsuccess = function () { resolve(req.result ? req.result.data : null); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function enqueueSuivi(payload) {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('queue', 'readwrite');
      tx.objectStore('queue').put(payload);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  async function listQueue() {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('queue', 'readonly');
      const req = tx.objectStore('queue').getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function removeQueueItem(requestId) {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('queue', 'readwrite');
      tx.objectStore('queue').delete(requestId);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  const apiObj = {
    DEFAULT_APP_VERSION: DEFAULT_APP_VERSION,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    migrateScriptUrl: migrateScriptUrl,
    loadTheme: loadTheme,
    saveTheme: saveTheme,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    enqueueSuivi: enqueueSuivi,
    listQueue: listQueue,
    removeQueueItem: removeQueueItem
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = apiObj;
  }
  root.DlmStorage = apiObj;
})(typeof globalThis !== 'undefined' ? globalThis : this);
