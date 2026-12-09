(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.DlmFilters = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ALLOWED_STATUSES = [
    'À faire',
    'En cours',
    'Oui',
    'Gravure main',
    'Pas de bon de travaux'
  ];

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function matchesTravailType(prestation, travailFilter) {
    if (!travailFilter) {
      return true;
    }
    if (travailFilter === 'Gravure') {
      return Number(prestation.gravureQtt || 0) > 0;
    }
    if (travailFilter === 'Rechampissage') {
      return Number(prestation.rechampissageQtt || 0) > 0;
    }
    if (travailFilter === 'Nettoyage') {
      return Boolean(prestation.nettoyage);
    }
    if (travailFilter === 'Motifs') {
      return Boolean(prestation.motifs && String(prestation.motifs).trim().length > 0);
    }
    return true;
  }

  function toIsoDateKey(raw) {
    const str = String(raw || '').trim().substring(0, 10);
    if (!str) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const fr = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return fr ? fr[3] + '-' + fr[2] + '-' + fr[1] : '';
  }

  function isActiveUrgent(prestation) {
    return Boolean(prestation && prestation.prioritaire) && String(prestation.statut || 'À faire').trim() !== 'Oui';
  }

  function filterPrestations(prestations, criteria) {
    const list = Array.isArray(prestations) ? prestations : [];
    const c = criteria || {};
    const search = normalizeText(c.search);
    const statut = String(c.statut || '').trim();
    const client = String(c.client || '').trim();
    const cimetiere = String(c.cimetiere || '').trim();
    const travail = String(c.travail || '').trim();
    const prioritaireOnly = Boolean(c.prioritaireOnly);
    const rdvOnly = Boolean(c.rdvOnly);
    const dateRendezVous = toIsoDateKey(c.dateRendezVous);

    const filtered = list.filter(function (p) {
      if (prioritaireOnly && !p.prioritaire) {
        return false;
      }
      if (rdvOnly && !String(p.dateRendezVous || '').trim()) {
        return false;
      }
      if (dateRendezVous && toIsoDateKey(p.dateRendezVous) !== dateRendezVous) {
        return false;
      }
      if (statut && String(p.statut || 'À faire').trim() !== statut) {
        return false;
      }
      if (client && String(p.client || '').trim() !== client) {
        return false;
      }
      if (cimetiere && String(p.cimetiere || '').trim() !== cimetiere) {
        return false;
      }
      if (!matchesTravailType(p, travail)) {
        return false;
      }
      if (search) {
        const haystack = normalizeText([
          p.nomDefunt,
          p.datesDefunt,
          p.numeroDossier,
          p.emplacement,
          p.motifs,
          p.cimetiere,
          p.client,
          p.typeTravail
        ].join(' '));
        if (haystack.indexOf(search) === -1) {
          return false;
        }
      }
      return true;
    });

    return filtered
      .map(function (item, index) { return { item: item, index: index }; })
      .sort(function (a, b) {
        const urgentDiff = (isActiveUrgent(b.item) ? 1 : 0) - (isActiveUrgent(a.item) ? 1 : 0);
        return urgentDiff !== 0 ? urgentDiff : a.index - b.index;
      })
      .map(function (entry) { return entry.item; });
  }

  function extractUniqueSorted(prestations, field) {
    const set = new Set();
    (prestations || []).forEach(function (p) {
      const val = String((p && p[field]) || '').trim();
      if (val) {
        set.add(val);
      }
    });
    return Array.from(set).sort(function (a, b) {
      return a.localeCompare(b, 'fr', { sensitivity: 'base' });
    });
  }

  function buildWorkSummary(p) {
    if (!p) {
      return '';
    }
    const parts = [];
    if (Number(p.gravureQtt || 0) > 0) {
      parts.push('Gravure (' + Number(p.gravureQtt) + ')');
    }
    if (Number(p.rechampissageQtt || 0) > 0) {
      parts.push('Rechampissage (' + Number(p.rechampissageQtt) + ')');
    }
    if (p.nettoyage) {
      parts.push('Nettoyage');
    }
    if (p.motifs && String(p.motifs).trim()) {
      parts.push('Motifs : ' + String(p.motifs).trim());
    }
    return parts.length > 0 ? parts.join(' · ') : String(p.typeTravail || 'Prestation gravure');
  }

  return {
    ALLOWED_STATUSES: ALLOWED_STATUSES,
    filterPrestations: filterPrestations,
    extractUniqueSorted: extractUniqueSorted,
    buildWorkSummary: buildWorkSummary
  };
});
