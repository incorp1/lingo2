const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = name => fs.readFileSync(require.resolve('../js/' + name), 'utf8');

test('Отмена не воскрешает удалённое и не подменяет текущую колоду', () => {
  for (const reason of ['removed', 'moved', 'other']) {
    const card = { id: 'one', deckId: 'a' };
    const ctx = vm.createContext({ state: { cards: [card], streak: {}, history: {} },
      session: { deckId: 'a', currentId: 'two' }, getCardById: () => ctx.state.cards[0],
      todayKey: () => '2026-01-01', $: () => null, t: key => key, toast() {} });
    vm.runInContext(read('scheduler.js'), ctx);
    ctx.pushUndo(card);
    if (reason === 'removed') ctx.state.cards.pop();
    if (reason === 'moved') card.deckId = 'b';
    if (reason === 'other') ctx.session.deckId = 'b';
    ctx.undo();
    assert.equal(ctx.state.cards.length, reason === 'removed' ? 0 : 1);
    assert.equal(ctx.session.currentId, 'two');
  }
});

test('Счётчик переноса исключает карточки из целевой колоды', async () => {
  const src = read('decks.js');
  let count;
  const ctx = vm.createContext({ snapshotSelectedCards: () => ['a','b','a'].map((deckId,id) => ({id,card:{deckId}})),
    mutateAndFlush: async fn => { fn(); return true; }, moveCardsToDeck: ids => ids.size,
    clearBulkSelection() {}, renderBrowse() {}, renderDecks() {}, renderDeckSelector() {}, toast() {},
    t(key, data) { if (key === 'browse.bulk.moved') count = data.count; } });
  vm.runInContext(src.slice(src.indexOf('async function bulkMoveTo'), src.indexOf('async function bulkSetSuspended')), ctx);
  await ctx.bulkMoveTo('b');
  assert.equal(count, 2);
});
