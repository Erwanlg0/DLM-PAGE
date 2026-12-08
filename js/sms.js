(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.DlmSms = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeFrenchMobile(raw) {
    if (!raw) {
      return '';
    }
    const cleaned = String(raw).replace(/[\s.\-()]/g, '');
    if (/^0[67]\d{8}$/.test(cleaned)) {
      return '+33' + cleaned.substring(1);
    }
    if (/^\+33[67]\d{8}$/.test(cleaned)) {
      return cleaned;
    }
    if (/^0033[67]\d{8}$/.test(cleaned)) {
      return '+33' + cleaned.substring(4);
    }
    return '';
  }

  function formatSmsStatut(statut) {
    const raw = statut ? String(statut).trim() : '';
    if (!raw) {
      return 'À faire';
    }
    return raw.toLowerCase() === 'oui' ? 'Effectué' : raw;
  }

  function buildSmsBody(prestation, statut, commentaire, photoUrls) {
    const p = prestation || {};
    const lines = ['DLM GRAVURE — Suivi prestation'];
    if (p.nomDefunt) {
      lines.push('Défunt : ' + p.nomDefunt);
    }
    if (p.cimetiere) {
      lines.push('Cimetière : ' + p.cimetiere);
    }
    if (p.numeroDossier) {
      lines.push('Dossier : ' + p.numeroDossier);
    }
    lines.push('Statut : ' + formatSmsStatut(statut || p.statut));
    if (commentaire && String(commentaire).trim()) {
      lines.push('Remarque : ' + String(commentaire).trim());
    }
    if (Array.isArray(photoUrls) && photoUrls.length === 1) {
      lines.push('Photo : ' + photoUrls[0]);
    } else if (Array.isArray(photoUrls) && photoUrls.length > 1) {
      lines.push('Photos :\n' + photoUrls.join('\n'));
    }
    return lines.join('\n');
  }

  function isIosUserAgent(userAgent) {
    const ua = userAgent !== undefined
      ? String(userAgent || '')
      : (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
    return /iPad|iPhone|iPod/i.test(ua);
  }

  function buildSmsUri(phoneRaw, body, userAgent) {
    const mobile = normalizeFrenchMobile(phoneRaw);
    const encoded = encodeURIComponent(String(body || ''));
    if (!mobile) {
      return 'sms:?body=' + encoded;
    }
    const separator = isIosUserAgent(userAgent) ? '&' : '?';
    return 'sms:' + mobile + separator + 'body=' + encoded;
  }

  function buildIosSmsUri(phoneRaw, body) {
    const mobile = normalizeFrenchMobile(phoneRaw);
    const encoded = encodeURIComponent(String(body || ''));
    return 'sms:' + mobile + '&body=' + encoded;
  }

  function buildWhatsAppUri(phoneRaw, body) {
    const mobile = normalizeFrenchMobile(phoneRaw);
    const waDigits = mobile ? mobile.replace(/^\+/, '') : '';
    const encoded = encodeURIComponent(String(body || ''));
    return waDigits
      ? 'https://wa.me/' + waDigits + '?text=' + encoded
      : 'https://wa.me/?text=' + encoded;
  }

  function canWebShare() {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  }

  function canWebShareFiles(files) {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
      return false;
    }
    if (!Array.isArray(files) || files.length === 0) {
      return false;
    }
    try {
      return navigator.canShare({ files: files });
    } catch (_err) {
      return false;
    }
  }

  return {
    normalizeFrenchMobile: normalizeFrenchMobile,
    buildSmsBody: buildSmsBody,
    isIosUserAgent: isIosUserAgent,
    buildSmsUri: buildSmsUri,
    buildIosSmsUri: buildIosSmsUri,
    buildWhatsAppUri: buildWhatsAppUri,
    canWebShare: canWebShare,
    canWebShareFiles: canWebShareFiles
  };
});
