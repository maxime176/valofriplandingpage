// Anti-pause Supabase : appelle la fonction ping() de la base pour qu'elle ne soit jamais inactive 7 jours
// (l'offre gratuite met en pause un projet inactif). Lancé deux fois par semaine par .github/workflows/anti-pause.yml.
// Échoue (code 1, message clair) si la base ne répond pas correctement après plusieurs essais.
//
// Variables facultatives : SUPABASE_URL, SUPABASE_CLE (par défaut, le projet et la clé publique du site),
// ESSAIS (3), PAUSE_MS entre deux essais (10 000).

const URL_PROJET = process.env.SUPABASE_URL ?? 'https://oxyinnnxapsvhavbuwef.supabase.co';
// Clé publique, déjà écrite dans le site (equipe/src/supabase.js) : ping() est la seule chose qu'elle permet sans connexion.
const CLE = process.env.SUPABASE_CLE ?? 'sb_publishable_Gqe-gzaJd7_HZFP6S5QzBQ_oGigZNLi';
/** Entier positif lu dans une variable d'environnement, sinon la valeur par défaut. @param {string | undefined} v @param {number} defaut */
const entier = (v, defaut) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : defaut);
const ESSAIS = entier(process.env.ESSAIS, 3);
const PAUSE_MS = entier(process.env.PAUSE_MS, 10_000);

/** Un appel à ping() ; renvoie un message d'erreur, ou null si la base a répondu 1. */
async function essayer() {
  try {
    const res = await fetch(`${URL_PROJET}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: CLE, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(30_000),
    });
    const corps = (await res.text()).trim();
    if (!res.ok) return `HTTP ${res.status} ${corps}`;
    if (corps !== '1') return `réponse inattendue : ${corps}`;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

for (let essai = 1; essai <= ESSAIS; essai++) {
  const erreur = await essayer();
  if (erreur === null) {
    console.log(`ping() a répondu 1 (essai ${essai}) : la base Supabase est active.`);
    process.exit(0);
  }
  console.error(`Essai ${essai}/${ESSAIS} : ${erreur}`);
  if (essai < ESSAIS) await new Promise((ok) => setTimeout(ok, PAUSE_MS));
}
console.error('La base Supabase ne répond pas. Vérifier le projet dans le tableau de bord Supabase (pause, panne).');
process.exit(1);
