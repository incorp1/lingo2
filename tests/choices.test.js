const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/choices.js'), 'utf8');

async function setup(t) {
  const { Window } = await import('happy-dom');
  const window = new Window();
  t.after(() => window.close());
  const { document, MutationObserver, Event } = window;
  document.body.innerHTML = '<select size="1" aria-label="Язык"><option value="en">English</option><option value="nb">Norsk</option></select>';
  const field = document.querySelector('select');
  // happy-dom не отражает атрибут size в свойстве HTMLSelectElement.
  if (field.size === undefined) field.size = Number(field.getAttribute('size'));
  field.getBoundingClientRect = () => ({left: 10, top: 80, bottom: 120, width: 180, height: 40});
  const events = [];
  for (const name of ['focus', 'input', 'change']) field.addEventListener(name, () => events.push(name));
  vm.runInNewContext(source + '\nbindAppChoices();', {window, document, MutationObserver, Event, innerWidth: 375, innerHeight: 667});
  const layer = document.querySelector('.choice-layer');
  const key = name => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {key: name, bubbles: true, cancelable: true}));
  return { field, events, layer, key };
}

test('Закрытие по фону и выбор кликом не возвращают фокус на select', async t => {
  const { field, events, layer } = await setup(t);
  field.click();
  assert.equal(layer.hidden, false);
  layer.click();
  assert.equal(layer.hidden, true);
  assert.deepEqual(events, []);
  field.click();
  layer.querySelectorAll('.choice-option')[1].click();
  assert.equal(layer.hidden, true);
  assert.equal(field.value, 'nb');
  assert.deepEqual(events, ['input', 'change']);
  field.click();
  layer.querySelectorAll('.choice-option')[1].click();
  assert.deepEqual(events, ['input', 'change']);
});

test('Escape и выбор с клавиатуры возвращают фокус', async t => {
  const { field, layer, key } = await setup(t);
  field.focus();
  key('Enter');
  assert.equal(layer.hidden, false);
  key('Escape');
  assert.equal(field.ownerDocument.activeElement, field);
  key('Enter');
  key('End');
  key('Enter');
  assert.equal(field.value, 'nb');
  assert.equal(field.ownerDocument.activeElement, field);
});
