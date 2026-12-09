// Workflow GitHub Actions de l'anti-pause (.github/workflows/anti-pause.yml). Lancer : npm run test:unit
// Vérifie le texte du fichier (pas de lecteur YAML dans le projet) : planning, lancement manuel, script appelé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../../.github/workflows/anti-pause.yml', import.meta.url), 'utf8');

test('il tourne le lundi et le jeudi', () => {
  const crons = [...workflow.matchAll(/cron:\s*['"]([^'"]+)['"]/g)].map((m) => m[1].trim().split(/\s+/));
  assert.equal(crons.length, 1, 'un seul horaire');
  const [minute, heure, jourDuMois, mois, jourDeSemaine] = crons[0];
  assert.match(`${minute} ${heure}`, /^\d+ \d+$/, 'une heure fixe');
  assert.deepEqual([jourDuMois, mois, jourDeSemaine], ['*', '*', '1,4']);
});

test('on peut le lancer à la main depuis l’onglet Actions', () => {
  assert.match(workflow, /^\s+workflow_dispatch:/m);
});

test('il appelle le script anti-pause, avec une durée maximale', () => {
  assert.match(workflow, /run:\s*node scripts\/anti-pause\.mjs/);
  assert.match(workflow, /timeout-minutes:\s*\d+/);
});
