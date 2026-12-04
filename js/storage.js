(function (root) {
  'use strict';

  const CONFIG_KEY = 'dlm_gravure_config_v1';
  const THEME_KEY = 'dlm_gravure_theme_v1';
  const DB_NAME = 'dlm_gravure_db_v1';
  const DB_VERSION = 1;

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
        return { url: '', token: '', agent: '' };
      }
      const parsed = JSON.parse(raw);
      return {
        url: String(parsed.url || '').trim(),
        token: String(parsed.token || '').trim(),
        agent: String(parsed.agent || '').trim()
      };
    } catch (_err) {
      return { url: '', token: '', agent: '' };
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

  root.DlmStorage = {
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    loadTheme: loadTheme,
    saveTheme: saveTheme,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    enqueueSuivi: enqueueSuivi,
    listQueue: listQueue,
    removeQueueItem: removeQueueItem
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
