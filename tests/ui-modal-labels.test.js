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
