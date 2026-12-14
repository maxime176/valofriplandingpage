// Mise en forme partagée par l'interface (aucune règle métier ici).

/** Échappe un texte pour l'insérer dans du HTML ou un attribut. @param {unknown} s */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const fmtInt = new Intl.NumberFormat('fr-FR');
export const fmtEur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const fmtKg = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const fmtPct = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });

/**
 * Un total dans l'unité choisie, en texte. Un poids non pesé est préfixé de « ≈ ».
 * @param {import('./core.js').Totaux} t @param {import('./core.js').Unite} unite
 */
export function texteEnUnite(t, unite) {
  if (unite === 'kg') return `${t.kgPese ? '' : '≈ '}${fmtKg.format(t.kg)} kg`;
  if (unite === 'eur') return fmtEur.format(t.valeurV0);
  return `${fmtInt.format(t.pieces)} pièces`;
}

/**
 * Horodatage Trosort « aaaa-mm-jj hh:mm[:ss…] » → « jj/mm/aaaa à hh:mm[:ss] ».
 * @param {string} s @param {boolean} [secondes]
 */
export function fmtDateHeure(s, secondes = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (!m) return s || '–';
  const [, a, mo, j, h, mi, se] = m;
  return `${j}/${mo}/${a} à ${h}:${mi}${secondes && se ? `:${se}` : ''}`;
}

/** Lien vers la fiche de validation Trosort d'une pièce. @param {string} ref */
export const lienTrosort = (ref) => `https://app.trosort.com/validation/${encodeURIComponent(ref)}`;

/** Une URL n'est utilisée comme lien ou image que si elle est en https. @param {string | null} url */
export const urlSure = (url) => (url && /^https:\/\//i.test(url) ? url : null);

/** Lien vers la fiche Trosort d'une pièce. @param {string} ref @param {string} [texte] */
export const lienFiche = (ref, texte = ref) =>
  `<a href="${esc(lienTrosort(ref))}" target="_blank" rel="noopener">${esc(texte)}</a>`;

/** Adresse de la fiche d'une pièce dans l'espace (page Recherche vêtement). @param {string} ref */
export const adresseFiche = (ref) => `#/recherche?ref=${encodeURIComponent(ref)}`;

/**
 * Référence cliquable vers la fiche de la pièce dans l'espace, suivie d'un petit lien vers sa fiche Trosort.
 * @param {string} ref
 */
export const lienPiece = (ref) =>
  `<a href="${esc(adresseFiche(ref))}">${esc(ref)}</a> <a class="lien-trosort" href="${esc(lienTrosort(ref))}" target="_blank" rel="noopener"
    aria-label="Fiche Trosort de ${esc(ref)}" title="Fiche Trosort">↗</a>`;

/** Prix en euros, au centime près si besoin (« – » si absent). @param {number | null} v */
export const fmtPrix = (v) => (v == null ? '–' : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v)} €`);

/**
 * Télécharge un tableau en CSV lisible par Excel en français (séparateur « ; », virgule décimale, BOM UTF-8).
 * @param {string} nom @param {string[]} entetes @param {(string | number | null | undefined)[][]} lignes
 */
export function telechargerCsv(nom, entetes, lignes) {
  const cellule = (/** @type {string | number | null | undefined} */ v) => {
    let t = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`; // empêche Excel d'exécuter une formule
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = [entetes, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fmtEurCentimes = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Prix au centime, toujours avec deux décimales (« – » si absent). @param {number | null} v */
export const fmtPrixCentimes = (v) => (v == null ? '–' : fmtEurCentimes.format(v));

/** Poids en grammes, à partir de kg. @param {number} kg */
export const fmtGrammes = (kg) => `${fmtInt.format(Math.round(kg * 1000))} g`;

/** Écart relatif signé, ex. « +31 % ». */
export const fmtEcart = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });
