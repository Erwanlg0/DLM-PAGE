(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.DlmPhotos = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_PHOTOS = 6;
  const MAX_DIMENSION = 1920;
  const JPEG_QUALITY = 0.85;

  function splitPhotoUrls(cellValue) {
    if (!cellValue) {
      return [];
    }
    return String(cellValue)
      .split(/[\r\n,;|]+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });
  }

  function isPhotoExpired(photoExpiresAt, nowDate) {
    if (!photoExpiresAt) {
      return false;
    }
    const exp = new Date(photoExpiresAt);
    if (isNaN(exp.getTime())) {
      return false;
    }
    const now = nowDate instanceof Date ? nowDate : new Date();
    return exp.getTime() <= now.getTime();
  }

  function formatExpirationInfo(photoExpiresAt, nowDate) {
    if (!photoExpiresAt) {
      return '';
    }
    const exp = new Date(photoExpiresAt);
    if (isNaN(exp.getTime())) {
      return '';
    }
    const now = nowDate instanceof Date ? nowDate : new Date();
    const diffMs = exp.getTime() - now.getTime();
    if (diffMs <= 0) {
      return 'Expirée sur Drive';
    }
    const days = Math.ceil(diffMs / 86400000);
    const dd = String(exp.getDate()).padStart(2, '0');
    const mm = String(exp.getMonth() + 1).padStart(2, '0');
    const yyyy = exp.getFullYear();
    return 'Expire le ' + dd + '/' + mm + '/' + yyyy + ' (J-' + days + ')';
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Impossible de lire le fichier photo.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Image non supportée.')); };
        img.onload = function () {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
            const ratio = Math.min(MAX_DIMENSION / w, MAX_DIMENSION / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Impossible de préparer la photo.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          const base64 = dataUrl.substring(dataUrl.indexOf('base64,') + 7);
          const sizeBytes = Math.ceil((base64.length * 3) / 4);
          resolve({
            mimeType: 'image/jpeg',
            dataBase64: base64,
            previewUrl: dataUrl,
            sizeBytes: sizeBytes,
            file: file
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function toShareableFile(photo, index) {
    if (!photo) {
      return null;
    }
    if (photo.dataBase64 && typeof atob === 'function' && typeof File === 'function') {
      try {
        const binary = atob(photo.dataBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const mimeType = photo.mimeType || 'image/jpeg';
        const ext = mimeType.indexOf('png') !== -1 ? 'png' : 'jpg';
        const rawName = photo.name ? String(photo.name).replace(/[^\w.\-]+/g, '_') : '';
        const fileName = rawName || ('photo_' + ((index || 0) + 1) + '.' + ext);
        return new File([bytes], fileName, { type: mimeType });
      } catch (_err) {
        // Fallback to original file below
      }
    }
    return photo.file || null;
  }

  return {
    MAX_PHOTOS: MAX_PHOTOS,
    MAX_DIMENSION: MAX_DIMENSION,
    JPEG_QUALITY: JPEG_QUALITY,
    splitPhotoUrls: splitPhotoUrls,
    isPhotoExpired: isPhotoExpired,
    formatExpirationInfo: formatExpirationInfo,
    compressImageFile: compressImageFile,
    toShareableFile: toShareableFile
  };
});
