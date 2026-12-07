// Fails if mock infrastructure leaked into the production bundle (CHK 06, M.6).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const FORBIDDEN = [
  'mockServiceWorker',
  'setupWorker',
  '__jaydaMock',
  'MOCK API ⚙',
  'reception1',
  'buildPatientFixtures',
  'network_after_commit',
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = walk(DIST);
const offenders = [];
for (const file of files) {
  if (file.endsWith('mockServiceWorker.js')) offenders.push(`${file}: mock worker file present`);
  if (!/\.(js|html|css|map)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const marker of FORBIDDEN) {
    if (text.includes(marker)) offenders.push(`${file}: contains "${marker}"`);
  }
}

if (offenders.length > 0) {
  console.error('Production bundle contains mock artefacts:\n' + offenders.join('\n'));
  process.exit(1);
}
console.log(`OK: ${files.length} files checked, no mock artefacts in production bundle.`);
