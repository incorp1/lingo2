const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = name => fs.readFileSync(require.resolve('../' + name), 'utf8');

for (const mode of ['cancel', 'invalid', 'success', 'failure']) {
  test(`Старые колоды: ${mode}`, async () => {
    const state = { activeLearningLanguage: 'en', decks: [], cards: [], revision: 4 };
    const choices = ['en', mode === 'cancel' ? false : 'nb'];
    let writes = 0;
    const context = vm.createContext({ state, window: {}, console, t: key => key, toast() {},
      languageCodes: () => ['en','nb'], normalizeLearningLanguage: code => code,
      confirmDialog: async () => choices.shift(), rebuildEntityIndexes() {}, resetDirtyState() {},
      renderDecks() {}, renderDeckSelector() {} });
    vm.runInContext(read('backup.js'), context);
    vm.runInContext(read('js/import-export.js'), context);
    context.window.LCStorage = { flush: async () => {}, appendDeck: async (decks, options) => {
      writes++;
      assert.equal(options.expectedRevision, 4);
      assert.equal(decks[1].learningLanguage, 'nb');
      if (mode === 'failure') throw new Error('Сбой записи');
      return { decks, cards: decks.flatMap(d => d.cards), revision: 5, updatedAt: 10 };
    } };
    const text = JSON.stringify([{ name: 'A', cards: [{ front: 'a' }] },
      { name: 'B', cards: mode === 'invalid' ? null : [{ front: 'b', info: 'Справка' }] }]);
    const request = context.importDeckBackup(text);
    if (mode === 'failure') await assert.rejects(request, /Сбой записи/);
    else await request;
    assert.equal(writes, ['success','failure'].includes(mode) ? 1 : 0);
    assert.equal(state.decks.length, mode === 'success' ? 2 : 0);
    assert.equal(state.revision, mode === 'success' ? 5 : 4);
    if (mode === 'success') assert.equal(state.cards[1].info, 'Справка');
  });
}
