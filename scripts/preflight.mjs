// Run before `npm run deploy`: stops a deploy that would put the map online with nowhere to read its data from.
import fs from 'node:fs';

const cfg = JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const kv = (cfg.kv_namespaces || []).find((n) => n.binding === 'DATA');
if (!kv || !/^[0-9a-f]{32}$/.test(kv.id || '')) {
  console.error([
    'wrangler.jsonc has no KV namespace id for DATA yet.',
    'Create one in the Cloudflare account you are deploying to:',
    '  npx wrangler@4.86.0 kv namespace create rowing-conditions-data',
    'then paste the id it prints into wrangler.jsonc (kv_namespaces) and into the GitHub variable KV_NAMESPACE_ID.',
  ].join('\n'));
  process.exit(1);
}
