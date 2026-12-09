(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.DlmSuiviController = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createRequestId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'req-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function buildSuiviPayload(params) {
    const p = params || {};
    const prestation = p.prestation || {};
    const photos = Array.isArray(p.pendingPhotos) ? p.pendingPhotos : [];
    const payload = {
      requestId: p.requestId || createRequestId(),
      prestationId: prestation.id,
      prestationLabel: prestation.nomDefunt || prestation.id || '',
      statut: String(p.statut || 'À faire'),
      commentaire: String(p.commentaire || '').trim(),
      agent: String(p.agent || '').trim(),
      photos: photos.map(function (photo) {
        return { mimeType: photo.mimeType, dataBase64: photo.dataBase64 };
      })
    };
    if (typeof p.prioritaire === 'boolean') {
      payload.prioritaire = p.prioritaire;
    }
    if (typeof p.dateRendezVous === 'string') {
      payload.dateRendezVous = p.dateRendezVous.trim();
    }
    return payload;
  }

  async function submitSuivi(deps, payload) {
    try {
      await deps.api.saveSuivi(deps.config, payload);
      return { synced: true, payload: payload };
    } catch (err) {
      await deps.storage.enqueueSuivi(payload);
      return { synced: false, payload: payload, error: err };
    }
  }

  async function flushOfflineQueue(deps) {
    const items = await deps.storage.listQueue();
    if (!Array.isArray(items) || items.length === 0) {
      return { sent: 0, remaining: 0, error: null };
    }
    let sent = 0;
    let lastError = null;
    for (const item of items) {
      try {
        await deps.api.saveSuivi(deps.config, item);
        await deps.storage.removeQueueItem(item.requestId);
        sent++;
      } catch (err) {
        lastError = err;
        break;
      }
    }
    const remainingItems = await deps.storage.listQueue();
    return {
      sent: sent,
      remaining: Array.isArray(remainingItems) ? remainingItems.length : 0,
      error: lastError
    };
  }

  return {
    createRequestId: createRequestId,
    buildSuiviPayload: buildSuiviPayload,
    submitSuivi: submitSuivi,
    flushOfflineQueue: flushOfflineQueue
  };
});
