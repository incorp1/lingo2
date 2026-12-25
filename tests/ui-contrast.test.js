const test = require('node:test');
const assert = require('node:assert/strict');
const read = name => require('node:fs').readFileSync(`css/${name}.css`,'utf8');
const themes = Array.from(read('base').matchAll(/(?:^:root|^\[data-theme="dark"\])\s*\{([^}]+)\}/gm), match =>
  Object.fromEntries(Array.from(match[1].matchAll(/--([\w-]+):\s*#([\da-f]{6});/gi), m=>[m[1],m[2]])));
function luminance(hex) {
  return hex.match(/../g).reduce((sum,byte,i)=>{
    const c = parseInt(byte,16)/255;
    const linear = c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4;
    return sum + linear*[0.2126,0.7152,0.0722][i];
  },0);
}
function contrast(a,b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}

test('UI-06: контраст заполненных кнопок в обеих темах', () => {
  assert.equal(themes.length,2);
  for (const theme of themes) {
    for (const fill of ['primary-fill','primary-hover']) {
      assert.ok(contrast(theme[fill],theme['primary-ink']) >= 4.5);
    }
  }
  for (const file of ['study','polish']) {
    assert.match(read(file),/\.btn\.primary \{[^}]*background: var\(--primary-fill\);[^}]*color: var\(--primary-ink\)/);
    assert.match(read(file),/\.btn\.primary:hover \{[^}]*background: var\(--primary-hover\)/);
  }
});

test("UI-09: пояснение имеет отличимый фон и читаемый текст", () => {
  const rule = read("stats-settings").split(".confirm-detail {").pop().split("}")[0];
  const token = property => rule.split(property + ": var(--")[1].split(")")[0];
  for (const theme of themes) {
    const bg = theme[token("background")];
    assert.ok(bg && bg !== theme.panel);
    assert.ok(contrast(bg,theme[token("color")]) >= 4.5);
  }
  assert.ok(rule.includes("overflow-wrap: anywhere"));
});
