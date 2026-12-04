# PWA iOS — DLM GRAVURE (Suivi annuel terrain)

Application Web Progressive (PWA) légère, dédiée au **suivi annuel des prestations de gravure** (Gravure, Rechampissage, Nettoyage, Motifs), prête à être hébergée sur **GitHub Pages** et installée sur l'écran d'accueil d'iOS (Safari).

## Déploiement sur GitHub Pages

1. Pousser le dépôt sur GitHub (branche `main`).
2. Dans **Settings → Pages → Build and deployment**, sélectionner **GitHub Actions**.
3. Le workflow [`.github/workflows/deploy-pwa.yml`](../.github/workflows/deploy-pwa.yml) publie automatiquement le dossier `pwa/`.
4. Toutes les routes du manifest (`./`), du service worker (`./sw.js`) et des scripts (`./js/...`) sont relatives pour fonctionner sous `https://<user>.github.io/<repo>/`.

## Installation sur iPhone (Safari)

1. Ouvrir l'URL GitHub Pages dans **Safari** sur iOS.
2. Appuyer sur le bouton **Partager** puis **Sur l'écran d'accueil**.
3. Ouvrir l'application installée, cliquer sur **⚙**, puis renseigner :
   - **URL Web App Apps Script** (`https://script.google.com/macros/s/.../exec`)
   - **Jeton API** (`API_TOKEN` défini dans les ScriptProperties Apps Script)
   - **Nom de l'intervenant** (optionnel)

## Fonctionnalités

- **Filtres Gravure** : recherche libre, statut (`À faire`, `En cours`, `Oui`, `Gravure main`, `Pas de bon de travaux`), Client, Cimetière, Type de travail (`Gravure`, `Rechampissage`, `Nettoyage`, `Motifs`).
- **Photos terrain** : compression JPEG côté client (max 1920 px, 6 photos max), upload vers Google Drive via Apps Script, conservation Drive **90 jours** avec affichage de la date d'expiration.
- **Mode hors-ligne** : cache local IndexedDB + file d'attente de réenvoi automatique/manuel avec `requestId` idempotent.
- **SMS pré-rempli iOS** : ouvre Messages via `sms:+33...&body=...` (uniquement sur mobile français `06`/`07`, sans aucune écriture de suivi SMS dans Google Sheets).

## Tests locaux

```bash
node pwa/tests/pwa.test.cjs
```
