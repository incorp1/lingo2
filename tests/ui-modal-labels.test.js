const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html','utf8');
const languages = ['ru','uk','en'];

test('UI-07: метки редактора колоды и массового ввода адресованы своим полям', async () => {
  const {Window} = await import('happy-dom');
  const win = new Window();
  const doc = win.document;
  doc.body.innerHTML = html.slice(html.indexOf('<div class="modal" id="deckModal"'),html.indexOf('<div class="modal" id="wordInfoModal"'));
  for (const id of ['deckName','deckDesc','bulkDeck','bulkType','bulkText']) {
    assert.equal(doc.querySelectorAll(`#${id}`).length,1);
    const labels = doc.querySelectorAll(`label[for="${id}"]`);
    assert.equal(labels.length,1);
    const label = labels[0];
    const key = (label.querySelector('[data-i18n]') || label).dataset.i18n;
    for (const lang of languages) assert.ok(fs.readFileSync(`i18n/${lang}.js`,'utf8').includes(`"${key}"`));
  }
  await win.happyDOM.close();
});

test("UI-08: закрытие восьми диалогов при смене языка на месте", async () => {
  const {Window} = await import("happy-dom");
  const win = new Window();
  const document = win.document;
  const vm = require("node:vm");
  const ctx = vm.createContext({window:win,document});
  for (const file of ["runtime",...languages]) {
    vm.runInContext(fs.readFileSync(`i18n/${file}.js`,"utf8"),ctx);
  }
  document.body.innerHTML = html.slice(html.indexOf("<div class=\"modal text-input-modal"),html.indexOf("<div class=\"add-card-menu deck-action-menu"));
  const buttons = document.querySelectorAll("button.icon-btn[data-close],button.icon-btn[data-confirm-cancel]");
  assert.equal(buttons.length,8);
  assert.ok([...buttons].some(button=>button.id==='memoryClose'));
  const names = {ru:"Закрыть",uk:"Закрити",en:"Close"};
  for(const lang of [...languages,"ru"]) {
    win.I18N_LANG = lang;
    win.applyI18N(document);
    for(const button of buttons) {
      assert.equal(button.getAttribute("aria-label"),names[lang]);
      if(button.id!=="textInputClose") assert.equal(button.title,names[lang]);
      assert.ok(button.querySelector("svg") || button.textContent.trim()==="×");
    }
  }
  await win.happyDOM.close();
});
