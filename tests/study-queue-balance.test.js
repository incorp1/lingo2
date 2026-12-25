const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "js/scheduler.js"), "utf8");

function load(cards) {
  for (const card of cards) card.deckId ??= "d";
  const context = {
    console, structuredClone: global.structuredClone, Date, Math, Number, Object, Array, Set, Map, JSON,
    state: {
      settings: { studyCardModes: ["word", "sentence"], studyCardFronts: ["english", "local"],
        studyQueue: { new: true, learning: true, review: true } },
      studyCycles: {}, cards,
    },
    session: null,
    markMetaDirty() {}, renderStudy() {}, updateUndoBtn() {}, toast() {}, t: v => v,
    DAY_MS: 86400000, window: {}, document: {},
  };
  context.getCardById = id => cards.find(card => card.id === id);
  context.getDeckCards = () => cards;
  vm.createContext(context);
  vm.runInContext(source, context, { filename: "scheduler.js" });
  return context;
}

for (const free of [1, 50]) {
  test('06 срочность до выборки, мест: ' + free, () => {
    const cards = Array.from({ length: 500 }, (_, i) => ({ id: 'new'+i, state: 'new' }));
    cards.push({id:'due',state:'learning',due:0});
    const runtime = load(cards);
    runtime.Math = Object.assign(Object.create(Math), {random: () => 0.999});
    emptySession(runtime);
    runtime.session.queue = cards.slice(0, 50-free);
    runtime.session.queuedIds = new Set(runtime.session.queue.map(c => c.id));
    runtime.refillStudyQueue();
    assert.equal(runtime.session.queue[0].id, 'due');
    assert.equal(runtime.session.queuedIds.size, 50);
    emptySession(runtime);
    runtime.state.settings.studyQueue.learning = false;
    runtime.refillStudyQueue();
    assert.equal(runtime.session.queuedIds.has('due'), false);
    emptySession(runtime);
    Object.assign(cards[500], {state:'review',interval:0});
    runtime.refillStudyQueue();
    assert.equal(runtime.session.queue[0].id, 'due');
  });
}

function emptySession(runtime) {
  runtime.session = {
    deckId: "d", queue: [], queueHead: 0, queuedIds: new Set(), currentId: null,
    currentCardVariants: [], currentCardVariantIndex: 0, currentCardGrades: [], revealed: false,
  };
}

test("средняя оценка: округление к ближайшей, ничья — в худшую сторону", () => {
  const { averageStudyGrade } = load([]);
  assert.equal(averageStudyGrade([0, 1, 1, 2]), 1);
  assert.equal(averageStudyGrade([1, 1, 0, 0]), 0);
  assert.equal(averageStudyGrade([2, 2, 2, 2]), 2);
  assert.equal(averageStudyGrade([3, 3, 2, 2]), 2);
  assert.equal(averageStudyGrade([3, 3, 3, 2]), 3);
  assert.equal(averageStudyGrade([0, 0, 0, 3]), 1);
  assert.equal(averageStudyGrade([0, 0, 0, 1]), 0);
  assert.equal(averageStudyGrade([2]), 2);
  assert.equal(averageStudyGrade([]), 0);
});

test("отложенный вариант встаёт не ближе минимального разрыва", () => {
  const cards = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, state: "new" }));
  for (let run = 0; run < 200; run += 1) {
    const runtime = load(cards);
    emptySession(runtime);
    runtime.session.currentId = "n0";
    runtime.beginStudyCardVariants();
    runtime.deferCurrentStudyCardVariant();
    const position = runtime.session.queue.findIndex(entry => entry.id === "n0");
    assert.ok(position >= 5, `position ${position}`);
    assert.equal(runtime.session.queue.filter(entry => entry.id === "n0").length, 1);
  }
});

test("короткая очередь: отложенный вариант уходит в конец", () => {
  const cards = [{ id: "a", state: "new" }, { id: "b", state: "new" }, { id: "c", state: "new" }];
  const runtime = load(cards);
  emptySession(runtime);
  runtime.session.currentId = "a";
  runtime.beginStudyCardVariants();
  runtime.deferCurrentStudyCardVariant();
  const ids = runtime.session.queue.map(entry => entry.id);
  assert.equal(ids[ids.length - 1], "a");
  assert.equal(ids.length, 3);
});

test("после 4 срочных подряд следующей идёт новая карточка", () => {
  const past = Date.now() - 1000;
  const urgent = Array.from({ length: 8 }, (_, i) => ({ id: `u${i}`, state: "learning", due: past }));
  const fresh = [{ id: "f0", state: "new" }];
  const cards = [...urgent, ...fresh];
  const runtime = load(cards);
  emptySession(runtime);
  const shown = [];
  for (let i = 0; i < 6; i += 1) {
    runtime.next();
    shown.push(runtime.session.currentId);
  }
  const firstNew = shown.indexOf("f0");
  assert.equal(firstNew, 4, shown.join(","));
  assert.ok(shown.slice(0, 4).every(id => id.startsWith("u")));
});

test("без новых карточек срочные идут как раньше", () => {
  const past = Date.now() - 1000;
  const cards = Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, state: "learning", due: past }));
  const runtime = load(cards);
  emptySession(runtime);
  const shown = [];
  for (let i = 0; i < 6; i += 1) {
    runtime.next();
    shown.push(runtime.session.currentId);
    // simulate an answer: the shown card is rescheduled into the future
    cards.find(card => card.id === runtime.session.currentId).due = Date.now() + 600000;
  }
  assert.equal(new Set(shown).size, 6);
});
