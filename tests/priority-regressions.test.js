// Входит в npm test.
// Проверяем требуемое поведение, не ожидаем ошибки как успешный результат.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const noop = () => {};
const yes = () => true;

// Классические скрипты также привязывают кнопки при загрузке. Берём только
// нужные функции верхнего уровня, не запуская оболочку и сервисы приложения.
function load(context, file, ...names) {
  const source = read(file);
  const code = names.map(name => {
    const match = source.match(new RegExp(`^(?:async )?function ${name}\\([^\\n]*\\{[\\s\\S]*?^\\}`, 'm'));
    assert.ok(match, `Стенд: не найдена функция ${name} в ${file}`);
    return match[0];
  }).join('\n');
  vm.runInContext(code, context, { filename: file });
}

function study(algorithm = 'sm2') {
  const card = { id: 'c', deckId: 'a', state: 'review', interval: 3, step: 0,
    ease: 250, lapses: 7, reps: 20, due: 0, lastReview: Date.now() - 86400000 };
  const decks = ['a', 'b'].map(id => ({ id, learningLanguage: 'en' }));
  const settings = { algorithm, leechThreshold: 8, learnSteps: [1, 10], relearnSteps: [10],
    lapseNewInterval: 0, lapseEasePenalty: 20, easyEaseBoost: 15, easyInterval: 4,
    intervalModifier: 100, easyBonus: 130, hardFactor: 120, startingEase: 250,
    graduatingInterval: 1, studyQueue: { new: true, learning: true, review: true } };
  const state = { cards: [card], decks, activeDeckId: 'a', activeLearningLanguage: 'en',
    settings, history: {}, streak: { current: 0 }, studyCycles: {}, sessionReviewedIds: [] };
  const context = vm.createContext({
    state, window: {}, structuredClone, console, DAY_MS: 86400000, session: null,
    SCHEDULING_STATES: new Set(['new', 'learning', 'review']),
    cardById: new Map(), deckById: new Map(), cardsByDeck: new Map(),
    getCardById: id => state.cards.find(c => c.id === id),
    getDeckById: id => decks.find(d => d.id === id),
    activeCards: deck => state.cards.filter(c => !deck || c.deckId === deck),
    activeLearningLanguageCode: () => 'en', cardLearningLanguage: () => 'en',
    todayKey: () => '2026-12-25', $: () => null, toast: noop, t: key => key,
    markMetaDirty: noop, markCardDirty: noop, updateCardDifficulty: noop,
    recordReviewEvent: () => ({ id: 'review-1' }),
  });
  load(context, 'js/state.js', 'rebuildEntityIndexes', 'moveCardsToDeck', 'suspendCard', 'unsuspendCard');
  context.rebuildEntityIndexes();
  for (const file of ['fsrs.js', 'js/scheduler.js']) vm.runInContext(read(file), context, { filename: file });
  return { context, card };
}

for (const algorithm of ['sm2', 'fsrs']) {
  test(`01 ${algorithm}: новый срыв ставит на паузу, правильный ответ после возврата — нет`, () => {
    const { context, card } = study(algorithm);
    context.scheduleAnswer(card, 0);
    assert.equal(card.lapses, 8);
    assert.equal(card.state, 'suspended');
    assert.equal(context.unsuspendCard(card), true);
    card.due = Date.now() - 1;
    context.scheduleAnswer(card, 3);
    assert.equal(card.lapses, 8);
    assert.notEqual(card.state, 'suspended', 'Повторная пауза без новой ошибки');
    assert.equal(card.state, 'review');
    const restarted = study(algorithm);
    Object.assign(restarted.card, JSON.parse(JSON.stringify(card)), { due: Date.now() - 1 });
    restarted.context.scheduleAnswer(restarted.card, 0);
    assert.equal(restarted.card.lapses, 9);
    assert.equal(restarted.card.state, 'suspended');
    assert.equal(restarted.context.unsuspendCard(restarted.card), true);
  });
}

test('01 нулевой порог отключает автопаузу', () => {
  const { context, card } = study();
  context.state.settings.leechThreshold = 0;
  context.scheduleAnswer(card, 0);
  assert.equal(card.lapses, 8);
  assert.notEqual(card.state, 'suspended');
});

for (const deckId of ['a', null]) {
  test(`02 очередь после переноса: ${deckId ? 'исключить из A' : 'оставить во всех колодах'}`, () => {
    const { context, card } = study();
    const session = context.session = { deckId, queue: [card], queueHead: 0, queuedIds: new Set([card.id]) };
    context.state.activeDeckId = deckId;
    assert.equal(context.moveCardsToDeck([card.id], 'b'), 1);
    context.pruneStudyQueue(Date.now());
    assert.equal(context.studyQueueLength(), deckId ? 0 : 1);
    assert.equal(session.queuedIds.has(card.id), !deckId);
  });
}

test('02 нажатие по перенесённой текущей карточке не должно записать оценку', async () => {
  const { context, card } = study();
  const calls = [];
  Object.assign(context, {
    session: { deckId: 'a', currentId: card.id, revealed: true }, gradeSaving: false,
    advanceStudyCardVariant: grade => { calls.push('variant'); return { complete: true, grade }; },
    scheduleAnswer: () => calls.push('schedule'), saveAndFlush: async () => {},
    updateStreak: noop, next: noop, renderStudy: noop, startSession: noop,
    $: () => ({}), reportSaveError: error => { throw error; },
  });
  context.window.LCStorage = {};
  load(context, 'js/study.js', 'grade');
  assert.equal(context.moveCardsToDeck([card.id], 'b'), 1);
  await context.grade(2);
  assert.deepEqual(calls, []);
});

test('02 во всех колодах удаляем чужой язык за первой карточкой', () => {
  const { context, card } = study();
  context.state.cards.push({ ...card, id: 'other' });
  context.cardLearningLanguage = c => c.id === 'other' ? 'nb' : 'en';
  context.session = { deckId: null, queue: [card, {id:'other'}], queuedIds: new Set(['c','other']) };
  context.pruneStudyQueue(Date.now());
  assert.equal(context.studyQueueLength(), 1);
  assert.equal(context.session.queuedIds.has('other'), false);
});

function aiRuntime() {
  const fields = new Map();
  const $ = key => {
    if (!fields.has(key)) fields.set(key, { value: '', hidden: false, dataset: {},
      classList: { add: noop, remove: noop }, setAttribute: noop, removeAttribute: noop });
    return fields.get(key);
  };
  return vm.createContext({
    $, console, window: { LCAi: {} }, state: { settings: { aiMode: 'ai', aiKey: 'fixture', language: 'ru' } },
    AI_TIMEOUT_MS: 1000, prepareAiJob: yes, startAiJob: () => ({ controller: new AbortController() }),
    isCurrentAiJob: yes, ownsAiJob: yes, finishAiJob: noop, activeLearningLanguageCode: () => 'en',
    learningLangName: () => 'English', aiTargetLangName: () => 'Russian', currentLanguageGeneration: () => 1,
    t: key => key, toast: noop, shortErr: e => e.message, isAbortError: () => false,
    resizeEditorTextarea: noop, flash: noop, editingCardId: 'c', editorGeneratedExample: null,
  });
}

test('03 очистка после набора в изначально пустом поле сохраняется', async () => {
  const ctx = aiRuntime();
  load(ctx, 'js/ai-practice.js', 'generateCard');
  ctx.$('#edFront').value = 'house';
  ctx.window.LCAi.generate = async () => {
    ctx.$('#edExample').dataset.editRevision = '2';
    return {example:'House.', exampleTranslation:'Дом.'};
  };
  await ctx.generateCard();
  assert.equal(ctx.$('#edExample').value, '');
  assert.equal(ctx.editorGeneratedExample, null);
});

test('11 только IPA не выдаётся за полное заполнение', async () => {
  const ctx = aiRuntime();
  load(ctx,'js/ai-practice.js','generateCard');
  ctx.$('#edFront').value='house';
  ctx.$('#edBack').value='мой текст';
  ctx.window.LCAi.generate=async()=>({ipa:'ipa',source:'fallback'});
  await ctx.generateCard();
  assert.equal(ctx.$('#edBack').value,'мой текст');
  assert.equal(ctx.$('#edHint').value,'ipa');
  assert.match(ctx.$('#aiStatus').textContent,/ai.fallback.*ai.unchanged/);
  ctx.window.LCAi.generate=async()=>{throw Error('fixture-secret')};
  await ctx.generateCard();
  assert.doesNotMatch(ctx.$('#aiStatus').textContent,/fixture-secret/);
});

test('12 устаревший запрос очищает только своё ожидание', async () => {
  for (const owner of [true,false]) {
    const ctx=aiRuntime();
    load(ctx,'js/ai-practice.js','generateCard');
    ctx.$('#edFront').value='house';
    ctx.ownsAiJob=()=>owner;
    ctx.window.LCAi.generate=async()=>{
      ctx.$('#edDeck').value='other';
      if (!owner) ctx.$('#aiStatus').textContent='новый результат';
      return {back:'дом'};
    };
    await ctx.generateCard();
    assert.equal(ctx.$('#aiStatus').textContent,owner ? '' : 'новый результат');
  }
});

const generated = { '#edBack': 'дом', '#edExample': 'A house.\nДом.', '#edHint': '/haʊs/' };
for (const field of Object.keys(generated)) {
  test(`03 поздний ответ сохраняет ручное изменение ${field} и заполняет остальные поля`, async () => {
    const ctx = aiRuntime();
    load(ctx, 'js/ai-practice.js', 'generateCard');
    ctx.$('#edFront').value = 'house';
    ctx.$('#edDeck').value = 'a';
    ctx.$(field).value = 'старое';
    const edited = field === '#edHint' ? '' : 'введено вручную';
    let sent = false;
    ctx.window.LCAi.generate = async () => {
      sent = true;
      await Promise.resolve();
      ctx.$(field).value = edited;
      return { back: 'дом', example: 'A house.', exampleTranslation: 'Дом.', ipa: '/haʊs/' };
    };
    await ctx.generateCard();
    assert.equal(sent, true);
    for (const [key, value] of Object.entries(generated)) {
      assert.equal(ctx.$(key).value, key === field ? edited : value, key);
    }
    if (field === '#edExample') assert.notEqual(ctx.editorGeneratedExample?.displayValue, generated[field]);
  });
}

for (const [mode, key, expected] of [['off', true, 0], ['dictionary', true, 0], ['ai', false, 0], ['ai', true, 1]]) {
  test(`04 справка: ${mode}, ${key ? 'ключ сохранён' : 'ключ пуст'}`, async () => {
    const ctx = aiRuntime();
    const card = { id: 'c', front: 'house', info: 'прежнее' };
    ctx.$('#edFront').value = card.front;
    ctx.state.settings.aiMode = mode;
    if (!key) ctx.state.settings.aiKey = '';
    let requests = 0;
    ctx.window.LCAi.generateWordInfo = async () => { requests++; return 'обновлено'; };
    Object.assign(ctx, {
      wordInfoCardId: card.id, wordInfoModalCard: () => card, getCardById: () => card,
      captureStudyAiContext: () => ({ snapshots: [card], matches: yes, current: yes, aiLanguageOptions: { learningLanguage: 'en' } }),
      renderWordInfoModal: noop, markCardDirty: noop, updateEditorInfoBtn: noop,
      mutateAndFlush: async callback => { callback(); return true; },
    });
    load(ctx, 'js/study.js', 'wordInfoAiReady', 'editorWordChanged', 'requestWordInfo');
    if (mode === 'ai' && key) {
      ctx.prepareAiJob = () => { ctx.state.settings.aiMode = 'off'; return true; };
      await ctx.requestWordInfo();
      assert.equal(requests, 0);
      assert.notEqual(ctx.$('#wordInfoModal').dataset.busy, '1');
      ctx.state.settings.aiMode = 'ai';
      ctx.prepareAiJob = yes;
    }
    await ctx.requestWordInfo();
    assert.equal(requests, expected);
    assert.equal(card.info, expected ? 'обновлено' : 'прежнее');
    assert.notEqual(ctx.$('#wordInfoModal').dataset.busy, '1');
  });
}

test('10 смена перевода сохраняет справку, смена слова сбрасывает', () => {
  const ctx = aiRuntime();
  load(ctx,'js/cards.js','applyEditorFields');
  load(ctx,'js/study.js','editorWordChanged');
  const card = {id:'c',front:'bank',info:'банк'};
  ctx.applyEditorFields(card,{front:'bank',back:'берег'});
  assert.equal(card.info,'банк');
  ctx.$('#edFront').value='river';
  assert.equal(ctx.editorWordChanged(card),true);
  ctx.applyEditorFields(card,{front:'river'});
  assert.equal(card.info,'');
  assert.equal(ctx.editorWordChanged(card),false);
});

test('13 одиночный обработчик и доступная кнопка справки', () => {
  const src=read('js/study.js');
  assert.equal(src.split('function updateEditorInfoBtn()').length,2);
  assert.equal(src.split('$("#editorInfoBtn").onclick').length,2);
  const ctx=aiRuntime();
  const card={id:'c',front:'house'};
  ctx.getCardById=()=>card;
  ctx.$('#edFront').value='house';
  const button=ctx.$('#editorInfoBtn');
  button.classList.toggle=(name,value)=>{button[name]=value};
  load(ctx,'js/study.js','editorWordChanged','updateEditorInfoBtn');
  ctx.updateEditorInfoBtn();
  assert.equal(button['no-info'],true);
  assert.ok(!button.disabled);
  card.info='дом';
  ctx.updateEditorInfoBtn();
  assert.equal(button['no-info'],false);
  ctx.$('#edFront').value='river';
  ctx.updateEditorInfoBtn();
  assert.equal(button['no-info'],true);
});

const validItems = ['correct', 'partial', 'incorrect'].map(verdict => ({ verdict, feedback: 'текст', model: 'ответ', grammar: { verdict: 'partial', note: 'article' } }));
for (const [label, response, expectedScore] of [
  ['сетевой отказ', null, null],
  ['пустой объект', {}, null],
  ['не хватает ответа', { items: validItems.slice(0, 2) }, null],
  ['лишний ответ', { items: [...validItems, validItems[0]] }, null],
  ['неизвестная оценка', { items: [{ verdict: 'unknown' }, ...validItems.slice(1)] }, null],
  ['противоречивый балл', { items: validItems, score: 3 }, 1],
  ['корректный ответ', { items: validItems, score: 1 }, 1],
]) {
  test(`05 проверка ответов: ${label}`, async () => {
    const ctx = aiRuntime();
    const answers = ['one', 'two', 'three'];
    const shown = [];
    let requests = 0;
    ctx.window.LCAi.chatJson = async () => { requests++; if (!response) throw new Error('network'); return structuredClone(response); };
    Object.assign(ctx, {
      practiceState: { payload: { text: 'Story', questions: answers.map(q => ({ q })) } },
      $$: () => answers.map(value => ({ value })), practiceContextId: () => 'practice:c',
      bumpPracticeRevision: () => 1, persistPracticeDraft: noop, practiceCheckSnapshotIsCurrent: yes,
      learningLangNameOf: ctx.learningLangName, escape: text => text, showPracticeFeedback: result => shown.push(result),
    });
    load(ctx, 'js/ai-practice.js', 'normalizePracticeGrammar', 'normalizePracticeResult', 'clearPracticeCheckStatus', 'practiceCheck');
    await ctx.practiceCheck();
    assert.equal(requests, 1);
    assert.deepEqual(Array.from(ctx.practiceState.answers), answers);
    if (expectedScore === null) {
      assert.equal(shown.length, 0, 'Нельзя показывать оценку за неполный ответ модели');
      const status = ctx.$('#practiceCheckStatus');
      assert.equal(status.textContent,'practice.checkFail');
      assert.equal(status.hidden,false);
      ctx.clearPracticeCheckStatus();
      assert.equal(status.hidden,true);
      assert.equal(status.textContent,'');
    } else {
      assert.equal(shown.length, 1);
      assert.equal(ctx.$('#practiceCheckStatus').hidden,true);
      assert.equal(shown[0].score, expectedScore);
      assert.equal(shown[0].total, 3);
      assert.equal(shown[0].items[0].grammar.note, 'article');
      assert.deepEqual(Array.from(shown[0].items, item => item.verdict), validItems.map(item => item.verdict));
    }
  });
}
