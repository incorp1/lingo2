const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const css = readFileSync(path.join(__dirname, "../css/settings-polish.css"), "utf8");
const i = css.lastIndexOf("Единая сетка строк");
const block = css.slice(css.lastIndexOf("/*", i));

test("итоговый блок сетки настроек стоит последним и универсален для всех разделов", () => {
  assert.ok(i > 0);
  assert.ok(block.includes(".settings-route-panel"));
  const selectors = block.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(selectors, /#settings-[\w-]+|\[data-settings-route\s*=/, "правила должны быть универсальными, без привязки к разделам");
});
test("поля и селекты фиксированной высоты 40px и 16px шрифта (без зума iOS)", () => {
  const fields = block.match(/\.settings-row\s+:is\(input\[type="text"\], input\[type="number"\], input\[type="password"\], select\)\s*\{([^{}]*)\}/);
  assert.ok(fields, "Не найдено общее правило полей и списков");
  for (const prop of ["height", "min-height", "max-height"]) {
    assert.match(fields[1], new RegExp(`(?:^|;)\\s*${prop}:\\s*40px;`));
  }
  assert.match(fields[1], /font-size:\s*16px;/);
});
test("блок совместим с Safari 15", () => {
  const code = block.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /:has\(|color-mix\(|\bdvh\b|@container|@layer/);
});
test("строка темы в Оформлении остаётся в две колонки", () => {
  assert.match(block, /settings-row:not\(\.settings-control-stack\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\) minmax\(128px, 44%\)/);
  const js = readFileSync(path.join(__dirname, "../js/settings.js"), "utf8");
  assert.match(js, /themeRow\.classList\.remove\("settings-control-stack"\)/);
});

test("кольцо фокуса скрыто после касания и программного фокуса", () => {
  const base = readFileSync(path.join(__dirname, "../css/base.css"), "utf8");
  const init = readFileSync(path.join(__dirname, "../theme-init.js"), "utf8");
  assert.match(base, /html\.pointer-input :focus/);
  assert.match(init, /pointer-input/);
});
