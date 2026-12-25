const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = name => fs.readFileSync(require.resolve('../js/' + name), 'utf8');

test('Отмена не воскрешает удалённое и не подменяет текущую колоду', async () => {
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
    await ctx.undo();
    assert.equal(ctx.state.cards.length, reason === 'removed' ? 0 : 1);
    assert.equal(ctx.session.currentId, 'two');
  }
});

test('08 экран и таймер учитывают фильтры и колоду', () => {
  const cards = [{state:'learning', deckId:'a', due:61000}, {state:'review', deckId:'a', due:3601000},
    {state:'review', deckId:'b', due:2000}];
  const studyQueue = {learning:false,review:true};
  const ctx = vm.createContext({state:{activeDeckId:'a',settings:{studyQueue}}, Date:{now:()=>1000},
    activeCards:()=>cards, nextDueTimer:null,isStudyViewActive:()=>true,setTimeout:()=>1,clearTimeout(){} });
  for (const [f, name] of [['stats.js','nextDueAt'],['state.js','scheduleNextDueRefresh']]) {
    vm.runInContext(read(f).match(new RegExp('^function '+name+'[^]*?\\n}', 'm'))[0],ctx);
  }
  assert.equal(ctx.nextDueAt('a'),3601000);
  ctx.scheduleNextDueRefresh();
  assert.equal(ctx.nextDueTimer,1);
  studyQueue.review=false;
  ctx.scheduleNextDueRefresh();
  assert.equal(ctx.nextDueTimer,null);
  studyQueue.learning=true;
  assert.equal(ctx.nextDueAt('a'),61000);
});

test('09 отказ записи, повторное нажатие и перезапуск IndexedDB', async t => {
  const {createStorageHarness} = require('./language-storage-harness.cjs');
  const db = await createStorageHarness();
  t.after(() => db.close());
  const card = {id:'one',deckId:'a',state:'review',reps:1,front:'word'};
  const ctx = vm.createContext({structuredClone,window:db.environment,
    state:{cards:[card],decks:[{id:'a'}],settings:{},history:{},streak:{},studyCycles:{}},
    session:{deckId:'a',currentId:'one',queue:[],queuedIds:new Set()},
    getCardById:()=>ctx.state.cards[0],todayKey:()=> 'day', $:()=>({}),t:k=>k,toast(){},
    markMetaDirty(){},markCardDirty(){},rebuildEntityIndexes(){},resetDirtyState(){},
    renderStudy(){},reportSaveError(){},save(){db.storage.setAppState(ctx.state)} });
  vm.runInContext(read('scheduler.js'),ctx);
  vm.runInContext(read('state.js').match(/^async function saveAndFlush[^]*?^}/m)[0],ctx);
  ctx.pushUndo(card).reviewEventId='evt';
  card.reps=2;
  card.info='later';
  db.storage.appendReviewEvent({id:'evt',cardId:'one',at:1});
  ctx.save();
  await db.storage.flush();
  db.environment.__LCStorageBeforeStateWrite=()=>{throw Error('отказ')};
  const first=ctx.undo();
  await ctx.undo();
  assert.equal(await first,false);
  assert.equal(ctx.state.cards[0].reps,2);
  assert.equal(db.storage.hasPendingAppState(),false);
  assert.equal((await db.storage.getReviewEventsForCards(['one'])).length,1);
  delete db.environment.__LCStorageBeforeStateWrite;
  await ctx.undoReview();
  const reopened=await createStorageHarness(db.indexedDB);
  t.after(()=>reopened.close());
  const snapshot=await reopened.storage.readAppSnapshot();
  assert.equal(snapshot.state.cards[0].reps,1);
  assert.equal(snapshot.state.cards[0].info,'later');
  assert.equal((await reopened.storage.getReviewEventsForCards(['one'])).length,0);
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
