(function () {
  'use strict';

  const { createApp, ref, reactive, computed, onMounted, onUnmounted } = Vue;

  const TRAVAIL_TYPES = ['Gravure', 'Rechampissage', 'Nettoyage', 'Motifs'];

  function resolveEffectiveTheme(themePref) {
    if (themePref === 'light' || themePref === 'dark') {
      return themePref;
    }
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
    return 'dark';
  }

  function applyThemeToDocument(themePref) {
    const effective = resolveEffectiveTheme(themePref);
    document.documentElement.setAttribute('data-theme', effective);
    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) {
      metaTheme.setAttribute('content', effective === 'light' ? '#FAFDF7' : '#1A1C19');
    }
  }

  createApp({
    setup() {
      const config = reactive(DlmStorage.loadConfig());
      const theme = ref(DlmStorage.loadTheme());
      const activeTab = ref('prestations');
      const activeSheet = ref(null);

      const prestations = ref([]);
      const historique = ref([]);
      const queue = ref([]);

      const selectedPrestation = ref(null);
      const pendingPhotos = ref([]);
      const downloadedExistingFiles = ref([]);
      const isPreparingShare = ref(false);
      const lightboxIndex = ref(null);
      const showFicheClient = ref(false);
      const ficheViewMode = ref('html');

      const isSyncing = ref(false);
      const isSaving = ref(false);
      const isFlushing = ref(false);
      const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);
      const lastSyncTime = ref('');

      const filters = reactive({
        search: '',
        statut: '',
        client: '',
        cimetiere: '',
        travail: '',
        prioritaireOnly: false,
        rdvOnly: false,
        dateRendezVous: ''
      });

      const historyFilter = ref('all');

      const form = reactive({
        statut: 'À faire',
        commentaire: '',
        prioritaire: false,
        dateRendezVous: ''
      });

      const appVersion = DlmStorage.DEFAULT_APP_VERSION;
      const settingsDraft = reactive({
        url: config.url,
        token: config.token,
        agent: config.agent
      });

      const snackbar = reactive({
        visible: false,
        message: '',
        type: 'info'
      });
      let snackbarTimer = null;

      const cameraInput = ref(null);
      const galleryInput = ref(null);

      const allowedStatuses = DlmFilters.ALLOWED_STATUSES;
      const travailTypes = TRAVAIL_TYPES;
      const maxPhotos = DlmPhotos.MAX_PHOTOS;

      function showSnackbar(message, type, autoHideMs) {
        if (snackbarTimer) {
          clearTimeout(snackbarTimer);
          snackbarTimer = null;
        }
        snackbar.message = message;
        snackbar.type = type || 'info';
        snackbar.visible = true;
        if (autoHideMs !== 0) {
          snackbarTimer = setTimeout(function () {
            snackbar.visible = false;
          }, autoHideMs || 3200);
        }
      }

      const isConfigured = computed(function () {
        return Boolean(config.url && config.token);
      });

      const screenTitle = computed(function () {
        if (activeTab.value === 'saisie') return 'Saisie';
        if (activeTab.value === 'historique') return 'Historique';
        return 'Prestations';
      });

      const connectionDotClass = computed(function () {
        if (!isConfigured.value || !isOnline.value) return 'offline';
        if (queue.value.length > 0) return 'pending';
        return 'online';
      });

      const modePillLabel = computed(function () {
        if (!isOnline.value) return 'Hors-ligne';
        if (queue.value.length > 0) return queue.value.length + ' en attente';
        return 'Annuel';
      });

      const syncMetaLabel = computed(function () {
        if (lastSyncTime.value) {
          return 'Dernière synchro : ' + lastSyncTime.value;
        }
        return 'Suivi annuel terrain';
      });

      const uniqueClients = computed(function () {
        return DlmFilters.extractUniqueSorted(prestations.value, 'client');
      });

      const uniqueCimetieres = computed(function () {
        return DlmFilters.extractUniqueSorted(prestations.value, 'cimetiere');
      });

      const baseFilteredWithoutStatut = computed(function () {
        return DlmFilters.filterPrestations(prestations.value, {
          search: filters.search,
          statut: '',
          client: filters.client,
          cimetiere: filters.cimetiere,
          travail: filters.travail,
          prioritaireOnly: filters.prioritaireOnly,
          rdvOnly: filters.rdvOnly,
          dateRendezVous: filters.dateRendezVous
        });
      });

      const prestationStats = computed(function () {
        const list = baseFilteredWithoutStatut.value;
        let aFaire = 0;
        let enCours = 0;
        let termine = 0;
        list.forEach(function (p) {
          const st = String(p.statut || 'À faire').trim();
          if (st === 'Oui') termine++;
          else if (st === 'En cours') enCours++;
          else if (st === 'À faire') aFaire++;
        });
        return {
          total: list.length,
          aFaire: aFaire,
          enCours: enCours,
          termine: termine
        };
      });

      const filteredPrestations = computed(function () {
        return DlmFilters.filterPrestations(prestations.value, {
          search: filters.search,
          statut: filters.statut,
          client: filters.client,
          cimetiere: filters.cimetiere,
          travail: filters.travail,
          prioritaireOnly: filters.prioritaireOnly,
          rdvOnly: filters.rdvOnly,
          dateRendezVous: filters.dateRendezVous
        });
      });

      const activeExtraFilterCount = computed(function () {
        let count = 0;
        if (filters.client) count++;
        if (filters.travail) count++;
        if (filters.prioritaireOnly) count++;
        if (filters.rdvOnly) count++;
        if (filters.dateRendezVous) count++;
        if (filters.statut && filters.statut !== 'À faire' && filters.statut !== 'En cours' && filters.statut !== 'Oui') {
          count++;
        }
        return count;
      });

      const hasAnyFilter = computed(function () {
        return Boolean(
          filters.search || filters.statut || filters.client || filters.cimetiere
          || filters.travail || filters.prioritaireOnly || filters.rdvOnly || filters.dateRendezVous
        );
      });

      const historyStats = computed(function () {
        let termine = 0;
        let autres = 0;
        historique.value.forEach(function (h) {
          if (h.statut === 'Oui') termine++;
          else autres++;
        });
        return { termine: termine, autres: autres };
      });

      const filteredHistorique = computed(function () {
        if (historyFilter.value === 'Oui') {
          return historique.value.filter(function (h) { return h.statut === 'Oui'; });
        }
        if (historyFilter.value === 'other') {
          return historique.value.filter(function (h) { return h.statut !== 'Oui'; });
        }
        return historique.value;
      });

      const existingPhotoUrls = computed(function () {
        if (!selectedPrestation.value) return [];
        return DlmPhotos.splitPhotoUrls(selectedPrestation.value.photoUrl);
      });

      const existingPhotosExpired = computed(function () {
        if (!selectedPrestation.value) return false;
        return DlmPhotos.isPhotoExpired(selectedPrestation.value.photoExpiresAt);
      });

      const existingPhotosExpLabel = computed(function () {
        if (!selectedPrestation.value) return '';
        return DlmPhotos.formatExpirationInfo(selectedPrestation.value.photoExpiresAt);
      });

      function getShareablePendingFiles() {
        return pendingPhotos.value
          .map(function (p, idx) { return DlmPhotos.toShareableFile(p, idx); })
          .filter(Boolean);
      }

      const canSharePhotos = computed(function () {
        return DlmSms.canWebShareFiles(getShareablePendingFiles());
      });

      const shareableFiles = computed(function () {
        const pending = getShareablePendingFiles();
        return pending.length > 0 ? pending : downloadedExistingFiles.value;
      });

      const canShareCurrentFiles = computed(function () {
        return DlmSms.canWebShareFiles(shareableFiles.value);
      });

      function statusPillClass(statut) {
        if (statut === 'Oui') return 'pill-oui';
        if (statut === 'En cours') return 'pill-encours';
        if (statut === 'Gravure main') return 'pill-main';
        if (statut === 'Pas de bon de travaux') return 'pill-pasbt';
        return 'pill-afaire';
      }

      function workTagsFor(p) {
        const tags = [];
        if (Number(p.gravureQtt || 0) > 0) {
          tags.push({ label: 'Gravure (' + Number(p.gravureQtt) + ')', tone: 'tone-gravure' });
        }
        if (Number(p.rechampissageQtt || 0) > 0) {
          tags.push({ label: 'Rechampissage (' + Number(p.rechampissageQtt) + ')', tone: 'tone-rechampissage' });
        }
        if (p.nettoyage) {
          tags.push({ label: 'Nettoyage', tone: 'tone-nettoyage' });
        }
        if (p.motifs && String(p.motifs).trim()) {
          tags.push({ label: 'Motifs : ' + String(p.motifs).trim(), tone: '' });
        }
        if (tags.length === 0) {
          tags.push({ label: String(p.typeTravail || 'Prestation gravure'), tone: '' });
        }
        return tags;
      }

      function workSummaryFor(p) {
        return DlmFilters.buildWorkSummary(p);
      }

      function photoCountFor(p) {
        return DlmPhotos.splitPhotoUrls(p.photoUrl).length;
      }

      function photoBadgeText(p) {
        const count = photoCountFor(p);
        if (p.photoExpiresAt) {
          const info = DlmPhotos.formatExpirationInfo(p.photoExpiresAt);
          if (info) return info;
        }
        return count + ' photo' + (count > 1 ? 's' : '');
      }

      function countByCimetiere(cim) {
        return prestations.value.filter(function (p) {
          return String(p.cimetiere || '').trim() === cim;
        }).length;
      }

      function toggleStatusCounter(targetStatus) {
        if (targetStatus === '') {
          filters.statut = '';
          return;
        }
        filters.statut = filters.statut === targetStatus ? '' : targetStatus;
      }

      function resetFilters() {
        filters.search = '';
        filters.statut = '';
        filters.client = '';
        filters.cimetiere = '';
        filters.travail = '';
        filters.prioritaireOnly = false;
        filters.rdvOnly = false;
        filters.dateRendezVous = '';
      }

      function formatHistoryDate(isoStr) {
        if (!isoStr) return { day: '—', time: '' };
        const str = String(isoStr);
        const datePart = str.substring(0, 10);
        const timePart = str.length >= 16 ? str.substring(11, 16) : '';
        const parts = datePart.split('-');
        const day = parts.length === 3 ? parts[2] + '/' + parts[1] : datePart;
        return { day: day, time: timePart };
      }

      function formatDateFr(dateStr) {
        if (!dateStr) return '—';
        const str = String(dateStr).trim().substring(0, 10);
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str;
        const parts = str.split('-');
        return parts.length === 3 ? parts[2] + '/' + parts[1] + '/' + parts[0] : str;
      }

      function toIsoDateInput(dateStr) {
        if (!dateStr) return '';
        const str = String(dateStr).trim().substring(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const fr = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        return fr ? fr[3] + '-' + fr[2] + '-' + fr[1] : '';
      }

      async function preloadExistingPhotos(prestation) {
        if (!prestation) return [];
        if (DlmPhotos.isPhotoExpired(prestation.photoExpiresAt)) return [];
        const urls = DlmPhotos.splitPhotoUrls(prestation.photoUrl);
        if (urls.length === 0 || !config.url || !config.token) return [];
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
        try {
          const res = await DlmApi.fetchPhotos(config, urls);
          const files = (res.photos || [])
            .map(function (p, idx) { return DlmPhotos.toShareableFile(p, idx); })
            .filter(Boolean);
          if (selectedPrestation.value && selectedPrestation.value.id === prestation.id) {
            downloadedExistingFiles.value = files;
          }
          return files;
        } catch (_err) {
          return [];
        }
      }

      function selectPrestationForEdit(prestation) {
        selectedPrestation.value = prestation;
        pendingPhotos.value = [];
        downloadedExistingFiles.value = [];
        lightboxIndex.value = null;
        form.statut = prestation.statut || 'À faire';
        form.commentaire = prestation.commentaire || '';
        form.prioritaire = Boolean(prestation.prioritaire);
        form.dateRendezVous = toIsoDateInput(prestation.dateRendezVous);
        activeTab.value = 'saisie';
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        preloadExistingPhotos(prestation);
      }

      async function handlePhotosSelected(event) {
        const inputEl = event.target;
        const files = Array.from((inputEl && inputEl.files) || []);
        for (const file of files) {
          if (pendingPhotos.value.length >= DlmPhotos.MAX_PHOTOS) {
            showSnackbar('Maximum ' + DlmPhotos.MAX_PHOTOS + ' photos par envoi.', 'error');
            break;
          }
          try {
            const compressed = await DlmPhotos.compressImageFile(file);
            pendingPhotos.value.push(compressed);
          } catch (err) {
            showSnackbar(err.message || 'Erreur photo.', 'error');
          }
        }
        if (inputEl) {
          inputEl.value = '';
        }
      }

      function removePendingPhoto(idx) {
        pendingPhotos.value.splice(idx, 1);
        if (lightboxIndex.value !== null) {
          if (pendingPhotos.value.length === 0) {
            lightboxIndex.value = null;
          } else if (lightboxIndex.value >= pendingPhotos.value.length) {
            lightboxIndex.value = pendingPhotos.value.length - 1;
          }
        }
      }

      function openLightbox(idx) {
        lightboxIndex.value = idx;
      }

      async function refreshQueue() {
        queue.value = await DlmStorage.listQueue();
      }

      async function refreshFromServer() {
        if (!config.url || !config.token) {
          showSnackbar('Configurez l\'URL Apps Script et le jeton API.', 'error');
          return;
        }
        isSyncing.value = true;
        try {
          const snap = await DlmApi.fetchSnapshot(config);
          prestations.value = snap.prestations || [];
          historique.value = snap.historique || [];
          await DlmStorage.saveSnapshot(snap);
          lastSyncTime.value = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          showSnackbar('Synchronisé (' + prestations.value.length + ' prestations).', 'success', 2400);
        } catch (err) {
          showSnackbar('Hors-ligne ou erreur sync : ' + err.message, 'error', 4000);
        } finally {
          isSyncing.value = false;
        }
      }

      async function handleSaveSuivi() {
        if (!selectedPrestation.value || isSaving.value) return;
        const payload = DlmSuiviController.buildSuiviPayload({
          prestation: selectedPrestation.value,
          statut: form.statut,
          commentaire: form.commentaire,
          prioritaire: form.prioritaire,
          dateRendezVous: form.dateRendezVous,
          agent: config.agent,
          pendingPhotos: pendingPhotos.value
        });

        isSaving.value = true;
        try {
          const result = await DlmSuiviController.submitSuivi(
            { api: DlmApi, storage: DlmStorage, config: config },
            payload
          );
          if (result.synced) {
            pendingPhotos.value = [];
            showSnackbar('Suivi enregistré dans Google Sheets.', 'success');
            await refreshFromServer();
            activeTab.value = 'prestations';
          } else {
            await refreshQueue();
            showSnackbar('Enregistré en file hors-ligne (' + (result.error ? result.error.message : 'hors-ligne') + ').', 'error', 4500);
          }
        } finally {
          isSaving.value = false;
        }
      }

      async function flushQueue() {
        if (isFlushing.value || queue.value.length === 0) return;
        isFlushing.value = true;
        try {
          const result = await DlmSuiviController.flushOfflineQueue({
            api: DlmApi,
            storage: DlmStorage,
            config: config
          });
          await refreshQueue();
          if (result.error) {
            showSnackbar('Échec sur un envoi en attente : ' + result.error.message, 'error', 4500);
          }
          if (result.sent > 0) {
            showSnackbar(result.sent + ' envoi(s) hors-ligne synchronisé(s).', 'success');
            await refreshFromServer();
          }
        } finally {
          isFlushing.value = false;
        }
      }

      function copyMobileToClipboard(targetLabel) {
        if (!selectedPrestation.value) return;
        const mobile = DlmSms.normalizeFrenchMobile(selectedPrestation.value.telephoneClient);
        if (mobile && typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          const hint = targetLabel
            ? 'Numéro ' + mobile + ' copié — choisissez ' + targetLabel + '.'
            : 'Numéro ' + mobile + ' copié dans le presse-papiers.';
          navigator.clipboard.writeText(mobile).then(function () {
            showSnackbar(hint, 'success', 4000);
          }).catch(function () {});
        }
      }

      async function shareWithFiles(files, targetLabel) {
        copyMobileToClipboard(targetLabel);
        await navigator.share({
          title: 'DLM GRAVURE',
          text: DlmSms.buildSmsBody(selectedPrestation.value, form.statut, form.commentaire),
          files: files
        });
      }

      function openDirectSms() {
        if (!selectedPrestation.value) return;
        const photoUrls = existingPhotosExpired.value ? [] : existingPhotoUrls.value;
        const body = DlmSms.buildSmsBody(selectedPrestation.value, form.statut, form.commentaire, photoUrls);
        window.location.href = DlmSms.buildSmsUri(selectedPrestation.value.telephoneClient, body);
      }

      function openDirectWhatsApp() {
        if (!selectedPrestation.value) return;
        const photoUrls = existingPhotosExpired.value ? [] : existingPhotoUrls.value;
        const body = DlmSms.buildSmsBody(selectedPrestation.value, form.statut, form.commentaire, photoUrls);
        window.open(
          DlmSms.buildWhatsAppUri(selectedPrestation.value.telephoneClient, body),
          '_blank',
          'noopener,noreferrer'
        );
      }

      async function resolveShareableFiles() {
        const pending = getShareablePendingFiles();
        if (pending.length > 0) {
          return pending;
        }
        if (downloadedExistingFiles.value.length > 0) {
          return downloadedExistingFiles.value;
        }
        if (!selectedPrestation.value || existingPhotosExpired.value || existingPhotoUrls.value.length === 0) {
          return [];
        }
        isPreparingShare.value = true;
        try {
          return await preloadExistingPhotos(selectedPrestation.value);
        } finally {
          isPreparingShare.value = false;
        }
      }

      async function openSms(channel) {
        if (!selectedPrestation.value) return;
        const targetChannel = channel === 'whatsapp' ? 'whatsapp' : 'sms';
        const files = await resolveShareableFiles();
        if (files.length > 0 && DlmSms.canWebShareFiles(files)) {
          try {
            await shareWithFiles(files, targetChannel === 'whatsapp' ? 'WhatsApp' : 'Messages');
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') {
              return;
            }
            if (err && err.name === 'NotAllowedError') {
              activeSheet.value = 'share';
              return;
            }
          }
        }
        if (targetChannel === 'whatsapp') {
          openDirectWhatsApp();
          return;
        }
        openDirectSms();
      }

      async function shareCachedFilesNow() {
        const files = shareableFiles.value;
        if (!DlmSms.canWebShareFiles(files)) return;
        activeSheet.value = null;
        try {
          await shareWithFiles(files, '');
        } catch (_err) {
          // User cancelled native share sheet
        }
      }

      async function sharePrestation() {
        if (!selectedPrestation.value) return;
        const files = await resolveShareableFiles();
        if (files.length > 0 && DlmSms.canWebShareFiles(files)) {
          try {
            await shareWithFiles(files, '');
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') {
              return;
            }
            if (err && err.name === 'NotAllowedError') {
              activeSheet.value = 'share';
              return;
            }
          }
        }
        if (DlmSms.canWebShare()) {
          const photoUrls = existingPhotosExpired.value ? [] : existingPhotoUrls.value;
          const body = DlmSms.buildSmsBody(selectedPrestation.value, form.statut, form.commentaire, photoUrls);
          copyMobileToClipboard('');
          try {
            await navigator.share({
              title: 'DLM GRAVURE',
              text: body
            });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') {
              return;
            }
          }
        }
        activeSheet.value = 'share';
      }

      async function copyShareBody() {
        if (!selectedPrestation.value) return;
        const photoUrls = existingPhotosExpired.value ? [] : existingPhotoUrls.value;
        const body = DlmSms.buildSmsBody(selectedPrestation.value, form.statut, form.commentaire, photoUrls);
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          try {
            await navigator.clipboard.writeText(body);
            showSnackbar('Message copié dans le presse-papiers.', 'success');
          } catch (_err) {
            showSnackbar('Impossible de copier automatiquement.', 'error');
          }
        }
        activeSheet.value = null;
      }

      function openFicheClient() {
        if (!selectedPrestation.value) return;
        ficheViewMode.value = selectedPrestation.value.fichePdfUrl ? 'pdf' : 'html';
        showFicheClient.value = true;
      }

      function pdfPreviewUrl(rawUrl) {
        const s = String(rawUrl || '').trim();
        if (!s) return '';
        const match = /\/d\/([A-Za-z0-9_-]+)/.exec(s);
        if (match && match[1]) {
          return 'https://drive.google.com/file/d/' + match[1] + '/preview';
        }
        return s;
      }

      function printFicheClient() {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          window.print();
        }
      }

      function formatPrestationDate(raw) {
        const s = String(raw || '').trim();
        if (!s) return '';
        const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
        if (isoMatch) {
          const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
          if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
          }
        }
        return s;
      }

      function defuntDatesLines(raw) {
        const s = String(raw || '').trim();
        if (!s) return [];
        return s.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      }

      function openSettings() {
        settingsDraft.url = config.url;
        settingsDraft.token = config.token;
        settingsDraft.agent = config.agent;
        activeSheet.value = 'settings';
      }

      function saveSettings() {
        config.url = settingsDraft.url.trim();
        config.token = settingsDraft.token.trim();
        config.agent = settingsDraft.agent.trim();
        DlmStorage.saveConfig(config);
        activeSheet.value = null;
        refreshFromServer();
      }

      function setTheme(nextTheme) {
        theme.value = nextTheme;
        DlmStorage.saveTheme(nextTheme);
        applyThemeToDocument(nextTheme);
      }

      function handleOnline() {
        isOnline.value = true;
        if (queue.value.length > 0 && isConfigured.value) {
          flushQueue();
        }
      }

      function handleOffline() {
        isOnline.value = false;
      }

      function handleKeyDown(e) {
        if (e.key === 'Escape') {
          if (lightboxIndex.value !== null) lightboxIndex.value = null;
          else if (showFicheClient.value) showFicheClient.value = false;
          else if (activeSheet.value !== null) activeSheet.value = null;
        }
      }

      let colorSchemeMql = null;
      function handleSystemThemeChange() {
        if (theme.value === 'system') {
          applyThemeToDocument('system');
        }
      }

      onMounted(async function () {
        applyThemeToDocument(theme.value);
        if (typeof window !== 'undefined') {
          window.addEventListener('online', handleOnline);
          window.addEventListener('offline', handleOffline);
          window.addEventListener('keydown', handleKeyDown);
          if (window.matchMedia) {
            colorSchemeMql = window.matchMedia('(prefers-color-scheme: light)');
            if (typeof colorSchemeMql.addEventListener === 'function') {
              colorSchemeMql.addEventListener('change', handleSystemThemeChange);
            }
          }
        }

        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.register('./sw.js').catch(function () {});
        }

        const cached = await DlmStorage.loadSnapshot();
        if (cached) {
          prestations.value = cached.prestations || [];
          historique.value = cached.historique || [];
        }
        await refreshQueue();

        if (isConfigured.value) {
          refreshFromServer();
        }
      });

      onUnmounted(function () {
        if (snackbarTimer) clearTimeout(snackbarTimer);
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
          window.removeEventListener('keydown', handleKeyDown);
        }
        if (colorSchemeMql && typeof colorSchemeMql.removeEventListener === 'function') {
          colorSchemeMql.removeEventListener('change', handleSystemThemeChange);
        }
      });

      return {
        appVersion,
        config,
        theme,
        activeTab,
        activeSheet,
        prestations,
        historique,
        queue,
        selectedPrestation,
        pendingPhotos,
        lightboxIndex,
        showFicheClient,
        ficheViewMode,
        isSyncing,
        isSaving,
        isFlushing,
        isConfigured,
        screenTitle,
        connectionDotClass,
        modePillLabel,
        syncMetaLabel,
        filters,
        historyFilter,
        form,
        settingsDraft,
        snackbar,
        cameraInput,
        galleryInput,
        allowedStatuses,
        travailTypes,
        maxPhotos,
        uniqueClients,
        uniqueCimetieres,
        prestationStats,
        filteredPrestations,
        activeExtraFilterCount,
        hasAnyFilter,
        historyStats,
        filteredHistorique,
        existingPhotoUrls,
        existingPhotosExpired,
        existingPhotosExpLabel,
        canSharePhotos,
        statusPillClass,
        workTagsFor,
        workSummaryFor,
        photoCountFor,
        photoBadgeText,
        countByCimetiere,
        toggleStatusCounter,
        resetFilters,
        formatHistoryDate,
        formatDateFr,
        selectPrestationForEdit,
        handlePhotosSelected,
        removePendingPhoto,
        openLightbox,
        refreshFromServer,
        handleSaveSuivi,
        flushQueue,
        isPreparingShare,
        shareableFiles,
        canShareCurrentFiles,
        shareCachedFilesNow,
        openSms,
        openDirectSms,
        openDirectWhatsApp,
        sharePrestation,
        copyShareBody,
        openFicheClient,
        printFicheClient,
        pdfPreviewUrl,
        formatPrestationDate,
        defuntDatesLines,
        openSettings,
        saveSettings,
        setTheme
      };
    }
  }).mount('#app');
})();
