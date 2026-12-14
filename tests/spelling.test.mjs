import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The map is for U.S. rowers, so on-screen text uses American spelling (team spell check, 29 Nov 2026).
// Comments are left out; code values such as the 'cancelled' regatta phase and aria-labelledby are allowed.
const BRITISH = /\b(colour(s|ed|ing)?|grey|licences?|labelled|cancelled|centre|metres?|favour|behaviour|neighbour|programme|organis(e|ed|ation)|analys(e|ed))\b/i;
const ALLOWED = /'cancelled'|aria-labelledby/g;

test('on-screen text uses American spelling', () => {
  const dir = new URL('../app/js/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const lines = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*\/\//.test(line)) return;
      const m = line.replace(ALLOWED, '').match(BRITISH);
      assert.equal(m, null, `${f}:${i + 1} uses "${m?.[0]}"`);
    });
  }
  const html = fs.readFileSync(new URL('../app/index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(html.replace(ALLOWED, ''), BRITISH);
});

test('the Guide follows the team’s wording', () => {
  const main = fs.readFileSync(new URL('../app/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /<h3>What the club pins show<\/h3>/);
  assert.doesNotMatch(main, /flag posted by a public agency|Colors on club pins/i, 'flag colors were removed in Dec 2026');
  assert.doesNotMatch(main, /<h3>Conditions<\/h3>/);
  assert.doesNotMatch(main, /with a source for every figure/);
  assert.match(main, /click “Get involved\.”<\/p>\s*<div class="row mt"><a class="pill small" href="\$\{R4HW_JOIN\}"/);
});
