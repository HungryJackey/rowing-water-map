// On-screen text names the agency or program behind each figure, not the service that passed it on.
// Code comments may still say where the code came from, and so may the "This version" credit in the Guide.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('on-screen text names the data’s own source, not Pravaek', () => {
  const dir = new URL('../app/js/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const code = fs.readFileSync(new URL(f, dir), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n').filter((l) => !/^\s*\/\//.test(l) && !l.includes('<b>This version</b>')).join('\n');
    assert.doesNotMatch(code, /Pravaek/, `${f} still credits Pravaek in on-screen text`);
  }
  const html = fs.readFileSync(new URL('../app/index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(html, /Pravaek/);
});
