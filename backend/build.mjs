// Builds the two backends the map used to call over the internet, so the scheduled job (publish.mjs) can run
// them itself:
//   .build/pravaek-server.mjs  Pravaek V2's server, joined into one file the same way Pravaek's own build.mjs
//                              joins it (same files, same order), minus the pages and images their site serves.
//   .build/rfw/                The Rowers for Water conditions collector, with the two generated files its
//                              Worker imports (the page, which we don't serve, and the seed data).
// The source files in pravaek/ and rfw/ are copies; see NOTICE.md for where they came from and what changed.
import fs from 'node:fs/promises';

const here = new URL('./', import.meta.url);
const read = (p) => fs.readFile(new URL(p, here), 'utf8');
const out = new URL('.build/', here);
const strip = (src) => src.replace(/^import .*;$/gm, '').replaceAll('export ', '');

// Pravaek's build.mjs order. Every module is joined into one scope, so their cross-file references resolve.
const ORDER = [
  'status.js', '@REGATTA_SNAPSHOT', 'regatta-organizers.js', 'regattas.js', 'bacteria-alert.js', 'air-quality.js',
  'weather.js', 'wq-scorecard.js', 'workflow-api.js', 'scorecard.js', 'public-matches.js', 'imports.js', 'rivercast.js',
  'source-links.js', 'reports.js', 'member-api.js', 'platform.js', 'services.js', 'shared-status.js', 'shared-api.js',
];

export async function buildBackend() {
  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(new URL('rfw/', out), { recursive: true });

  const parts = [];
  for (const name of ORDER) {
    if (name === '@REGATTA_SNAPSHOT') parts.push(`const REGATTA_SNAPSHOT=${await read('pravaek/regattas-snapshot.json')};\n`);
    else parts.push(`${strip(await read(`pravaek/${name}`))}\n`);
  }
  const worker = (await read('pravaek/worker.js')).replace(/^import .*;$/gm, '');
  // The member pages and site assets are not served by this copy: the map links to Pravaek's own sign-in.
  const head = `const BASE_CLUBS=${await read('pravaek/clubs.json')};const MANAGE='';const HTML='';const ASSETS={};\n`;
  await fs.writeFile(new URL('pravaek-server.mjs', out), head + parts.join('') + worker);

  for (const f of ['worker.js', 'collector.js', 'usgs.js', 'health.js', 'benchmark.js', 'epa.js', 'dcwater.js']) {
    await fs.copyFile(new URL(`rfw/${f}`, here), new URL(`rfw/${f}`, out));
  }
  await fs.writeFile(new URL('rfw/page.js', out), "export default '';\n");
  await fs.writeFile(new URL('rfw/seed.js', out), `export default ${await read('rfw/seed.json')};\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await buildBackend();
  console.log('Built backend/.build (Pravaek V2 server and Rowers for Water collector)');
}
