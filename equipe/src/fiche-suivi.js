// Bloc « Suivi et publication » de la fiche d'une pièce : saisie, enregistrement dans la base, date de modification.
import { esc } from './format.js';
import { CONDITIONS, ETAPES, PLATEFORMES, changements, lireSaisie } from './saisie.js';
import { enregistrerSaisie } from './supabase.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./core.js').Piece} Piece */
/** @typedef {import('./saisie.js').Formulaire} Formulaire */

const fmtModifie = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const fmtPrixSaisie = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, useGrouping: false });

/** @param {string | null} iso */
const libelleModifie = (iso) => `Dernière modification : ${iso ? fmtModifie.format(new Date(iso)).replace(',', '') : 'jamais modifiée'}`;

/**
 * Cases à choix unique, précédées de « non renseigné » (qui vide le champ).
 * @param {string} nom @param {string} libelle @param {string[]} options @param {string | null} valeur
 */
function choix(nom, libelle, options, valeur) {
  return `<span class="sv-libelle" id="sv-${nom}">${esc(libelle)}</span>
    <div class="sv-cases" role="radiogroup" aria-labelledby="sv-${nom}">
      ${[['', 'non renseigné'], ...options.map((o) => [o, o])].map(([v, texte]) =>
        `<label><input type="radio" name="${nom}" value="${esc(v)}"${v === (valeur ?? '') ? ' checked' : ''}> ${esc(texte)}</label>`).join('')}
    </div>`;
}

/** @param {string} nom @param {string} libelle @param {string | null} valeur @param {string} [attrs] */
function champ(nom, libelle, valeur, attrs = '') {
  return `<label for="sv-${nom}">${esc(libelle)}</label>
    <input id="sv-${nom}" name="${nom}" type="text" value="${esc(valeur ?? '')}" ${attrs}>`;
}

/** Étape, condition manuelle et Kiabi en étiquettes, pour les listes de pièces. @param {Piece} p */
export function etiquettesSuivi(p) {
  const { etape, condition_manuelle: condition, kiabi } = p.saisie;
  if (!etape && !condition && !kiabi) return '<span class="muted">–</span>';
  return [etape && `<span class="tag">${esc(etape)}</span>`,
    condition && `<span class="tag${condition === 'ok' ? '' : ' tag-alerte'}">${esc(condition)}</span>`,
    kiabi && '<span class="tag">Kiabi</span>'].filter(Boolean).join(' ');
}

/** HTML du bloc pour cette pièce. @param {Piece} p */
export function suivi(p) {
  const s = p.saisie;
  return `
    <section class="sv" aria-labelledby="sv-entete" data-ref="${esc(p.ref)}">
      <h3 id="sv-entete">Suivi et publication</h3>
      <form id="sv-form" class="sv-form" autocomplete="off" novalidate>
        ${choix('condition_manuelle', 'Condition manuelle', CONDITIONS, s.condition_manuelle)}
        ${choix('etape', 'Étape', ETAPES, s.etape)}
        ${champ('prix_publication', 'Prix publication (€)',
          s.prix_publication == null ? null : fmtPrixSaisie.format(s.prix_publication), 'inputmode="decimal"')}
        <span class="sv-libelle" id="sv-plateformes">Plateformes</span>
        <div class="sv-cases" role="group" aria-labelledby="sv-plateformes">
          ${PLATEFORMES.map((pl) => `<label><input type="checkbox" name="plateformes" value="${esc(pl)}"${s.plateformes?.includes(pl) ? ' checked' : ''}> ${esc(pl)}</label>`).join('')}
        </div>
        ${choix('vendu_sur', 'Vendu sur', PLATEFORMES, s.vendu_sur)}
        <span class="sv-libelle" id="sv-kiabi">Kiabi</span>
        <div class="sv-cases" role="group" aria-labelledby="sv-kiabi">
          <label><input type="checkbox" name="kiabi" value="oui"${s.kiabi ? ' checked' : ''}> Pièce Kiabi</label>
        </div>
        ${champ('titre', 'Titre', s.titre)}
        ${champ('categorie_vinted', 'Catégorie_vinted', s.categorie_vinted)}
        <label for="sv-description">Description</label>
        <textarea id="sv-description" name="description" rows="4">${esc(s.description ?? '')}</textarea>
        <label for="sv-chemin_photos">Chemin photos</label>
        <div class="sv-ligne">
          <input id="sv-chemin_photos" name="chemin_photos" type="text" value="${esc(s.chemin_photos ?? '')}" spellcheck="false">
          <button type="button" id="sv-copier">Copier</button>
        </div>
        <div id="sv-alerte" class="alerte erreur" role="alert" hidden></div>
        <div class="sv-actions">
          <button type="submit" id="sv-enregistrer" disabled>Enregistrer</button>
          <span id="sv-statut" role="status"></span>
        </div>
        <p id="sv-modifie" class="note">${esc(libelleModifie(p.modifieLe))}</p>
      </form>
    </section>`;
}

/** Valeurs du formulaire. @param {HTMLFormElement} form @returns {Formulaire} */
function lireFormulaire(form) {
  const d = new FormData(form);
  const t = (/** @type {string} */ n) => String(d.get(n) ?? '');
  return {
    condition_manuelle: t('condition_manuelle'), etape: t('etape'), plateformes: d.getAll('plateformes').map(String),
    vendu_sur: t('vendu_sur'), chemin_photos: t('chemin_photos'), titre: t('titre'), description: t('description'),
    categorie_vinted: t('categorie_vinted'), prix_publication: t('prix_publication'), kiabi: d.get('kiabi') === 'oui',
  };
}

/**
 * La saisie affichée diffère-t-elle de la pièce ? (formulaire présent dans `root`)
 * @param {HTMLElement} root @param {Gisement} g
 */
export function suiviModifie(root, g) {
  const form = /** @type {HTMLFormElement | null} */ (root.querySelector('#sv-form'));
  const p = form && g.piece(/** @type {HTMLElement} */ (form.closest('.sv')).dataset.ref ?? '');
  if (!form || !p) return false;
  const { saisie } = lireSaisie(lireFormulaire(form));
  return Object.keys(changements(p.saisie, saisie)).length > 0;
}

/**
 * Prévient qu'il reste des modifications ; « Abandonner » appelle `abandonner`.
 * @param {HTMLElement} root @param {() => void} abandonner
 */
export function signalerNonEnregistre(root, abandonner) {
  const alerte = /** @type {HTMLElement} */ (root.querySelector('#sv-alerte'));
  alerte.innerHTML = 'Modifications non enregistrées : enregistrez-les ou abandonnez-les. <button type="button" id="sv-abandonner">Abandonner</button>';
  alerte.hidden = false;
  /** @type {HTMLElement} */ (alerte.querySelector('#sv-abandonner')).addEventListener('click', abandonner, { once: true });
  alerte.scrollIntoView({ block: 'nearest' });
}

/**
 * Branche la saisie : bouton actif s'il y a des changements, enregistrement, copie du chemin.
 * À rappeler après chaque affichage d'une fiche ; retiré quand on quitte la page (`signal`).
 * @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal
 */
export function monterSuivi(root, g, signal) {
  const form = /** @type {HTMLFormElement | null} */ (root.querySelector('#sv-form'));
  if (!form) return;
  const ref = /** @type {string} */ (/** @type {HTMLElement} */ (form.closest('.sv')).dataset.ref);
  const bouton = /** @type {HTMLButtonElement} */ (form.querySelector('#sv-enregistrer'));
  const statut = /** @type {HTMLElement} */ (form.querySelector('#sv-statut'));
  const alerte = /** @type {HTMLElement} */ (form.querySelector('#sv-alerte'));
  /** @param {string | null} message */
  const montrerAlerte = (message) => { alerte.textContent = message ?? ''; alerte.hidden = !message; };

  const majBouton = () => { bouton.disabled = !suiviModifie(root, g); };
  const modifie = () => { statut.textContent = ''; majBouton(); };
  form.addEventListener('input', modifie, { signal });
  form.addEventListener('change', modifie, { signal });

  form.querySelector('#sv-copier')?.addEventListener('click', () => {
    const chemin = /** @type {HTMLInputElement} */ (form.querySelector('#sv-chemin_photos')).value;
    const echec = () => { statut.textContent = 'Copie impossible : sélectionnez le chemin et copiez-le (Ctrl+C).'; };
    if (!navigator.clipboard) return echec();
    navigator.clipboard.writeText(chemin).then(() => { statut.textContent = 'Chemin copié'; }, echec);
  }, { signal });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const p = g.piece(ref);
    if (!p) return;
    const { saisie, erreurs } = lireSaisie(lireFormulaire(form));
    const messages = Object.values(erreurs);
    if (messages.length) return montrerAlerte(messages.join(' '));
    const diff = changements(p.saisie, saisie);
    if (!Object.keys(diff).length) return;
    montrerAlerte(null);
    bouton.disabled = true;
    statut.textContent = 'Enregistrement…';
    try {
      const modifieLe = await enregistrerSaisie(ref, diff);
      g.appliquerSaisie(ref, diff, modifieLe);
      statut.textContent = 'Enregistré';
      /** @type {HTMLElement} */ (form.querySelector('#sv-modifie')).textContent = libelleModifie(modifieLe);
    } catch (e) {
      statut.textContent = '';
      montrerAlerte(e instanceof Error ? e.message : String(e));
      bouton.disabled = false;
    }
  }, { signal });
}
