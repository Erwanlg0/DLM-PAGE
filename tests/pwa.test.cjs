'use strict';

const assert = require('node:assert/strict');
const filters = require('../js/filters.js');
const photos = require('../js/photos.js');
const sms = require('../js/sms.js');
const api = require('../js/api.js');
const offlineSuivi = require('./offline-suivi.cjs');

async function runTests() {
  // 1. Filters (Gravure-only domain, 5 statuses)
  assert.deepEqual(filters.ALLOWED_STATUSES, [
    'À faire', 'En cours', 'Oui', 'Gravure main', 'Pas de bon de travaux'
  ]);

  const sample = [
    {
      id: '1', nomDefunt: 'DUPONT Jean', datesDefunt: '1944 - 2025', client: 'PF Martin',
      cimetiere: 'Villepinte', gravureQtt: 14, rechampissageQtt: 0, nettoyage: false,
      motifs: 'Croix', statut: 'À faire', prioritaire: false
    },
    {
      id: '2', nomDefunt: 'DURAND Marie', datesDefunt: '1938 - 2024', client: 'PF Leroy',
      cimetiere: 'Aulnay', gravureQtt: 0, rechampissageQtt: 8, nettoyage: true,
      motifs: '', statut: 'Oui', prioritaire: true
    }
  ];

  assert.equal(filters.filterPrestations(sample, { statut: 'À faire' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { travail: 'Gravure' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { travail: 'Rechampissage' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { travail: 'Nettoyage' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { travail: 'Motifs' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { search: 'aulnay' }).length, 1);
  assert.equal(filters.filterPrestations(sample, { prioritaireOnly: true }).length, 1);
  assert.deepEqual(
    filters.filterPrestations([
      { id: 'a', nomDefunt: 'Normal', statut: 'À faire', prioritaire: false },
      { id: 'b', nomDefunt: 'Urgent Fini', statut: 'Oui', prioritaire: true },
      { id: 'c', nomDefunt: 'Urgent Actif', statut: 'À faire', prioritaire: true }
    ], {}).map((item) => item.id),
    ['c', 'a', 'b']
  );
  assert.deepEqual(
    filters.filterPrestations([
      { id: 'a', nomDefunt: 'Normal', statut: 'À faire', dateRendezVous: '2026-12-10' },
      { id: 'b', nomDefunt: 'Sans RDV', statut: 'À faire', dateRendezVous: '' }
    ], { rdvOnly: true }).map((item) => item.id),
    ['a']
  );
  assert.deepEqual(
    filters.filterPrestations([
      { id: 'a', nomDefunt: 'RDV 10', statut: 'À faire', dateRendezVous: '2026-12-10' },
      { id: 'b', nomDefunt: 'RDV 12', statut: 'À faire', dateRendezVous: '12/12/2026' }
    ], { dateRendezVous: '2026-12-12' }).map((item) => item.id),
    ['b']
  );
  assert.deepEqual(filters.extractUniqueSorted(sample, 'client'), ['PF Leroy', 'PF Martin']);
  assert.equal(
    filters.buildWorkSummary(sample[0]),
    'Gravure (14) · Motifs : Croix'
  );

  // 2. Photos expiration (90 days) & URL splitting
  const now = new Date('2026-12-02T10:00:00Z');
  assert.equal(photos.isPhotoExpired('2026-12-01T00:00:00Z', now), true);
  assert.equal(photos.isPhotoExpired('2027-03-02T10:00:00Z', now), false);
  assert.equal(photos.formatExpirationInfo('2026-12-01T00:00:00Z', now), 'Expirée sur Drive');
  assert.ok(photos.formatExpirationInfo('2027-03-02T10:00:00Z', now).includes('02/03/2027'));
  assert.deepEqual(
    photos.splitPhotoUrls('https://drive.google.com/a\nhttps://drive.google.com/b'),
    ['https://drive.google.com/a', 'https://drive.google.com/b']
  );

  // 3. SMS normalization & iOS URI
  assert.equal(sms.normalizeFrenchMobile('06 26 14 51 93'), '+33626145193');
  assert.equal(sms.normalizeFrenchMobile('07.11.22.33.44'), '+33711223344');
  assert.equal(sms.normalizeFrenchMobile('0033 6 12 34 56 78'), '+33612345678');
  assert.equal(sms.normalizeFrenchMobile('01 48 60 12 34'), '');

  const body = sms.buildSmsBody(sample[0], 'Oui', 'Gravure terminée');
  assert.ok(body.includes('DLM GRAVURE'));
  assert.ok(body.includes('DUPONT Jean'));
  assert.ok(body.includes('Statut : Effectué'));
  assert.ok(!body.includes('Statut : Oui'));

  const bodyWithPhoto = sms.buildSmsBody(sample[0], 'Oui', 'Gravure terminée', ['https://drive.google.com/file/d/abc/view']);
  assert.ok(bodyWithPhoto.includes('Photo : https://drive.google.com/file/d/abc/view'));

  const shareable = photos.toShareableFile({
    mimeType: 'image/jpeg',
    dataBase64: Buffer.from('hello').toString('base64')
  }, 0);
  assert.ok(shareable);
  assert.equal(shareable.name, 'photo_1.jpg');
  assert.equal(shareable.type, 'image/jpeg');

  const namedShareable = photos.toShareableFile({
    name: 'grave_01.jpg',
    mimeType: 'image/jpeg',
    dataBase64: Buffer.from('hello').toString('base64')
  }, 0);
  assert.equal(namedShareable.name, 'grave_01.jpg');

  // 4b. API fetchPhotos sends getPhotos action with Drive URLs
  let capturedPhotosReq = null;
  const mockPhotosFetch = async (url, options) => {
    capturedPhotosReq = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        photos: [{ fileId: 'abc', name: 'photo.jpg', mimeType: 'image/jpeg', dataBase64: 'aGVsbG8=' }]
      })
    };
  };
  const photosRes = await api.fetchPhotos(
    { url: 'https://script.google.com/macros/s/demo/exec', token: 'tok-1' },
    ['https://drive.google.com/file/d/abc/view'],
    mockPhotosFetch
  );
  assert.equal(photosRes.photos.length, 1);
  assert.equal(JSON.parse(capturedPhotosReq.options.body).action, 'getPhotos');
  assert.deepEqual(JSON.parse(capturedPhotosReq.options.body).urls, ['https://drive.google.com/file/d/abc/view']);

  const iosUri = sms.buildIosSmsUri('06 26 14 51 93', body);
  assert.ok(iosUri.startsWith('sms:+33626145193&body='));

  const fallbackUri = sms.buildIosSmsUri('01 48 60 12 34', body);
  assert.ok(fallbackUri.startsWith('sms:&body='));

  const androidSmsUri = sms.buildSmsUri('06 26 14 51 93', body, 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36');
  assert.ok(androidSmsUri.startsWith('sms:+33626145193?body='));

  const iosSmsUri = sms.buildSmsUri('06 26 14 51 93', body, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  assert.ok(iosSmsUri.startsWith('sms:+33626145193&body='));

  const emptySmsAndroid = sms.buildSmsUri('', body, 'Mozilla/5.0 (Linux; Android 15)');
  assert.ok(emptySmsAndroid.startsWith('sms:?body='));

  const emptySmsIos = sms.buildSmsUri('01 48 60 12 34', body, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  assert.ok(emptySmsIos.startsWith('sms:?body='));

  assert.equal(typeof sms.canWebShare(), 'boolean');

  const waUri = sms.buildWhatsAppUri('06 26 14 51 93', body);
  assert.ok(waUri.startsWith('https://wa.me/33626145193?text='));

  const waFallback = sms.buildWhatsAppUri('01 48 60 12 34', body);
  assert.ok(waFallback.startsWith('https://wa.me/?text='));

  // 4. API client uses text/plain;charset=utf-8 to avoid Apps Script CORS preflight
  let capturedReq = null;
  const mockFetch = async (url, options) => {
    capturedReq = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, prestations: [] })
    };
  };
  const res = await api.fetchSnapshot({ url: 'https://script.google.com/macros/s/demo/exec', token: 'tok-1' }, mockFetch);
  assert.equal(res.ok, true);
  assert.equal(capturedReq.options.headers['Content-Type'], 'text/plain;charset=utf-8');
  const parsedBody = JSON.parse(capturedReq.options.body);
  assert.equal(parsedBody.action, 'getSnapshot');
  assert.equal(parsedBody.token, 'tok-1');

  await offlineSuivi();

  // 5. Storage migrates old Apps Script URL to the new deployment URL automatically
  const storageStore = {};
  globalThis.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(storageStore, k) ? storageStore[k] : null),
    setItem: (k, v) => { storageStore[k] = String(v); }
  };
  const storage = require('../js/storage.js');
  const oldUrl = 'https://script.google.com/macros/s/AKfycbzwIYxPBlS_eRH5xwUq_6JCiJ2PJOEF3Axn9QO5ZboZTTNmAPIbxrIYi16gN8pW2RE59g/exec';
  const prevUrl = 'https://script.google.com/macros/s/AKfycbzBaPuNN5EeGeMzCfWg1dZ6cqMIUYIjfzCB0etPYs-o-T75EGTtE1zxU1olL-NjeN2yvw/exec';
  const newUrl = 'https://script.google.com/macros/s/AKfycbwvtshWw3uwIGB5Se-C4Kbd1I7pRdUgMdUGSUM-zZ9MjKSd0caZscWOWR3vCnpStBPxsQ/exec';
  storageStore.dlm_gravure_config_v1 = JSON.stringify({ url: oldUrl, token: 'tok-keep', agent: 'Charles' });
  const migrated = storage.loadConfig();
  assert.equal(migrated.url, newUrl);
  assert.equal(migrated.token, 'tok-keep');
  assert.equal(migrated.agent, 'Charles');
  assert.equal(JSON.parse(storageStore.dlm_gravure_config_v1).url, newUrl);

  storageStore.dlm_gravure_config_v1 = JSON.stringify({ url: prevUrl, token: 'tok-keep', agent: 'Charles' });
  assert.equal(storage.loadConfig().url, newUrl);
  assert.equal(storage.loadConfig().version, storage.DEFAULT_APP_VERSION);

  storage.saveConfig({ url: newUrl, token: 'tok-keep', agent: 'Charles', version: '2.1.0' });
  assert.equal(storage.loadConfig().version, storage.DEFAULT_APP_VERSION);

  console.log('pwa/tests/pwa.test.cjs: ALL TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
