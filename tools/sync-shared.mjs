// Copie le module d'analyse partagé (js/parse.js) dans functions/shared/ avant les tests et le déploiement.
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(resolve(root, 'functions/shared'), { recursive: true });
copyFileSync(resolve(root, 'js/parse.js'), resolve(root, 'functions/shared/parse.js'));
console.log('functions/shared/parse.js à jour');
