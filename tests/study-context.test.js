const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('План-15 02: исходный пример не выдаёт ответ на обратной стороне', async t => {
  const { Window } = await import('happy-dom');
  const window = new Window();
  t.after(() => window.close());
  const { document } = window;
  const $ = selector => document.querySelector(selector);
  document.body.innerHTML = ['cardStage','cardActions','revealBar','ivAgain','ivHard','ivGood','ivEasy']
    .map(id => `<div id="${id}"></div>`).join('');
  const session = {currentId:1, deckId:2, currentCardMode:'sentence'};
  let card;
  const noop = () => {};
  const ctx = vm.createContext({window, document, $, session, state:{activeDeckId:2, settings:{}},
    deckStats:noop, renderStudyQueueControls:noop, getCardById:() => card, getDeckById:noop,
    studyCardInScope:() => true, escape:String, t:String, syncExampleRefreshBar:noop,
    previewIntervals:() => ({}), patchStudyStage(stage, key, html) { stage.innerHTML = html; return false; }});
  const source = fs.readFileSync('js/study.js','utf8');
  vm.runInContext(source.slice(source.indexOf('let studySpeechKey'), source.indexOf('function stripCloze(')), ctx);
  for (const [front,back,sourceLine,translated,term] of [
    ['hus','house','Et stort hus.','A big house.','house'],
    ['house','дом','A big house.','Я в доме.','доме']
  ]) {
    for (const [fields,sentence,translation] of [
      [{example:sourceLine},sourceLine,''], [{},'',''],
      [{example:sourceLine+'\n'+translated},sourceLine,translated],
      [{exampleSentence:sourceLine,exampleTranslation:translated,exampleTargetTerm:term,example:'old\nstale'},sourceLine,translated]
    ]) {
      card = {id:1, type:'basic', front, back, ...fields};
      for (const reversed of [true,false]) {
        session.currentCardFront = reversed ? 'local' : 'english';
        session.revealed = false;
        ctx.renderStudy();
        const prompt = reversed ? translation : sentence;
        assert.equal($('.card-front').textContent, prompt || (reversed ? back : front));
        assert.equal($('.card-back, .card-example'), null);
        if (prompt && (!reversed || fields.exampleTargetTerm || term === back)) {
          assert.equal($('.context-target').textContent, reversed ? term : front);
        }
        session.revealed = true;
        ctx.renderStudy();
        assert.equal($('.card-back').textContent, reversed ? front : back);
        const other = reversed ? sentence : translation;
        assert.equal($('.card-example')?.textContent || '', other ? `"${other}"` : '');
      }
    }
  }
});
