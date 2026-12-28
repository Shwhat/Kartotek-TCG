import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const tokens = JSON.parse(readFileSync(new URL('../assets/brand-tokens.json', import.meta.url)));

test('identity, theme CSS, fonts and license notices match the checked-in contract', () => {
  execFileSync(process.execPath, ['scripts/brand.mjs', '--check'], { cwd: new URL('../', import.meta.url) });
  assert.equal(tokens.fonts.length, 6);
  assert.equal(new Set(tokens.fonts.map(font => font.license)).size, 3);
});

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(byte => parseInt(byte, 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

for (const mode of ['light', 'dark', 'plain-light', 'plain-dark']) {
  test(mode + ' brand foreground and focus contrast', () => {
    function check(a, b, minimum) {
      const [x, y] = [a, b].map(role => luminance(tokens.palette[tokens.themes[mode][role]]));
      const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      assert.ok(ratio >= minimum, a + ' on ' + b + ' measured ' + ratio);
    }
    for (const surface of ['bg', 'panel']) {
      for (const role of ['text', 'muted', 'accent']) check(role, surface, 4.5);
      check('focus', surface, 3);
    }
    check('accent-text', 'accent', 4.5);
  });
}
