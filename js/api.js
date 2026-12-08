(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.DlmApi = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  async function postAction(config, payload, fetchImpl) {
    if (!config || !config.url || !config.token) {
      throw new Error('Configuration Apps Script incomplète (URL et jeton requis).');
    }
    const doFetch = fetchImpl || fetch;
    const body = JSON.stringify(Object.assign({}, payload, { token: config.token }));
    // text/plain;charset=utf-8 avoids CORS preflight OPTIONS rejected by Google Apps Script
    const response = await doFetch(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body
    });
    if (!response.ok) {
      throw new Error('Erreur réseau HTTP ' + response.status);
    }
    const data = await response.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || 'Réponse Apps Script invalide.');
    }
    return data;
  }

  function fetchSnapshot(config, fetchImpl) {
    return postAction(config, { action: 'getSnapshot' }, fetchImpl);
  }

  function saveSuivi(config, payload, fetchImpl) {
    return postAction(config, Object.assign({ action: 'saveSuivi' }, payload), fetchImpl);
  }

  function fetchPhotos(config, urls, fetchImpl) {
    return postAction(config, { action: 'getPhotos', urls: Array.isArray(urls) ? urls : [] }, fetchImpl);
  }

  return {
    postAction: postAction,
    fetchSnapshot: fetchSnapshot,
    saveSuivi: saveSuivi,
    fetchPhotos: fetchPhotos
  };
});
