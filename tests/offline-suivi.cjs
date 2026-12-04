'use strict';

const assert = require('node:assert/strict');
const api = require('../js/api.js');
const suiviController = require('../js/suivi-controller.js');

module.exports = async function offlineSuivi() {
  const queue = new Map();
  const attempts = [];
  let serverState = 'offline';

  const config = { url: 'https://example.test/exec', token: 'test', agent: 'Camille' };
  const storage = {
    enqueueSuivi: async (item) => queue.set(item.requestId, structuredClone(item)),
    listQueue: async () => Array.from(queue.values()),
    removeQueueItem: async (id) => queue.delete(id)
  };

  const mockFetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.action === 'saveSuivi') attempts.push(body);
    if (serverState === 'offline') throw new Error('Hors ligne');
    if (serverState === 'rejected') {
      return { ok: true, json: async () => ({ ok: false, error: 'Écriture refusée' }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const boundApi = {
    saveSuivi: (cfg, payload) => api.saveSuivi(cfg, payload, mockFetch)
  };

  const payload = suiviController.buildSuiviPayload({
    prestation: { id: 'DOS-1', nomDefunt: 'DURAND' },
    statut: 'Oui',
    commentaire: 'Gravure terminée',
    agent: config.agent,
    pendingPhotos: [{ mimeType: 'image/jpeg', dataBase64: 'cGhvdG8=' }]
  });

  const firstAttempt = await suiviController.submitSuivi({ api: boundApi, storage, config }, payload);
  assert.equal(firstAttempt.synced, false);
  assert.equal(attempts.length, 1);

  const original = attempts[0];
  assert.ok(original.requestId);
  assert.equal(original.prestationId, 'DOS-1');
  assert.equal(original.commentaire, 'Gravure terminée');
  assert.equal(original.statut, 'Oui');
  assert.equal(original.agent, 'Camille');
  assert.deepEqual(original.photos, [{ mimeType: 'image/jpeg', dataBase64: 'cGhvdG8=' }]);
  assert.deepEqual([...queue.keys()], [original.requestId]);

  serverState = 'rejected';
  const rejectedFlush = await suiviController.flushOfflineQueue({ api: boundApi, storage, config });
  assert.equal(rejectedFlush.sent, 0);
  assert.equal(rejectedFlush.remaining, 1);
  assert.ok(rejectedFlush.error);
  assert.deepEqual([...queue.keys()], [original.requestId]);

  serverState = 'accepted';
  const acceptedFlush = await suiviController.flushOfflineQueue({ api: boundApi, storage, config });
  assert.equal(acceptedFlush.sent, 1);
  assert.equal(acceptedFlush.remaining, 0);
  assert.equal(acceptedFlush.error, null);
  assert.deepEqual(attempts, [original, original, original]);
  assert.equal(queue.size, 0);
};
