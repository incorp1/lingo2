const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function fixture(t, {type = 'basic', reversed = false, revealed = false} = {}) {
  const { Window } = await import('happy-dom');
  const window = new Window();
  t.after(() => window.close());
  const { document } = window;
  const button = document.createElement('button');
  document.body.appendChild(button);
  button.getClientRects = () => [{}];
  const calls = [];
  let timer;
  const ctx = vm.createContext({ window, document, innerWidth:375, t:key => key,
    setTimeout(fn, ms) { assert.equal(ms, 480); timer = fn; return 1; },
    clearTimeout() { timer = null; },
    $:() => button, card:{id:1, type, front:'hei', cloze:'Jeg {{bor}} i {{Oslo}}.'},
    session:{currentId:1, revealed}, reversed, state:{settings:{autoTTS:true}},
    learningSpeechLocale:() => 'nb-NO', speak:(text, options) => calls.push([text, options.lang]),
    speechGeneration:0, stopSpeech() { ctx.speechGeneration++; window.SpeechChoice.reset(); },
    speechLoading() {}, speechText:text => text + '.', releaseCardAudio() {},
    playChirp:async (text, lang, rate, generation, refresh) => calls.push([text, lang, refresh]),
    toast:key => calls.push(key), speakSystem:() => assert.fail('Не подменять обновление системным голосом')
  });
  vm.runInContext(fs.readFileSync('js/speech-choice.js','utf8'), ctx);
  ctx.SpeechChoice = window.SpeechChoice;
  const study = fs.readFileSync('js/study.js','utf8');
  const audioStart = study.indexOf('function stripCloze(');
  const audioEnd = study.indexOf('function reveal()', audioStart);
  assert.ok(audioStart >= 0 && audioEnd > audioStart);
  vm.runInContext(study.slice(audioStart, audioEnd), ctx);
  const disabled = study.match(/id="ttsBtn"\$\{([^}]+)\}/);
  assert.ok(disabled);
  button.disabled = vm.runInContext(disabled[1], ctx) === ' disabled';
  const start = study.indexOf('const wordButton =');
  assert.ok(start >= 0);
  vm.runInContext(study.slice(start, study.indexOf('\n  }', start)), ctx);
  function touch(type, x = 0) {
    const event = new window.Event(type, {cancelable:true});
    event.touches = [{clientX:x, clientY:0}];
    button.dispatchEvent(event);
    return event;
  }
  return {button, calls, ctx, touch, tick:() => timer?.(), menu:() => document.querySelector('.speech-choice')};
}

test('План-15 01: скрытые пропуски и обратная сторона не озвучиваются', async t => {
  for (const options of [{type:'cloze'}, {reversed:true}]) {
    const {button, calls, touch, tick, menu} = await fixture(t, options);
    assert.equal(button.disabled, true);
    button.click();
    touch('touchstart'); tick(); touch('touchend');
    button.onkeydown?.({key:'ArrowDown', preventDefault() {}});
    assert.equal(menu(), null);
    assert.deepEqual(calls, []);
  }
});

test('План-15 01: раскрытый пропуск, автоозвучка и устаревшее удержание', async t => {
  const {button, calls, ctx, touch, tick, menu} = await fixture(t, {type:'cloze', revealed:true});
  assert.equal(button.disabled, false);
  ctx.autoSpeakRevealedCard(ctx.card);
  ctx.autoSpeakRevealedCard(ctx.card);
  assert.deepEqual(calls, [['Jeg bor i Oslo.', 'nb-NO']]);
  button.click();
  assert.deepEqual(calls[1], ['Jeg bor i Oslo.', 'nb-NO']);
  touch('touchstart'); tick(); touch('touchend');
  ctx.session.currentId = 2;
  menu().click();
  assert.equal(calls.length, 2);
  ctx.session.currentId = 1;
  ctx.session.revealed = false;
  button.click();
  assert.equal(calls.length, 2);
});

test('Учёба: тап, смещение пальца, отмена и удержание без второго тапа', async t => {
  const {button, calls, touch, tick, menu} = await fixture(t);
  touch('touchstart'); touch('touchend'); tick(); button.click();
  assert.deepEqual(calls, [['hei','nb-NO']]);
  for (const event of ['touchmove','touchcancel']) {
    touch('touchstart'); touch(event, 11); tick();
    assert.equal(menu(), null);
  }
  touch('touchstart'); tick();
  assert.equal(touch('touchend').defaultPrevented, true);
  button.onclick({stopPropagation() {}, detail:1});
  assert.equal(calls.length, 1);
  assert.match(menu().textContent, /speech.refreshWord/);
  menu().click();
  assert.equal(menu(), null);
  assert.deepEqual(calls[1], ['hei.','nb-NO',true]);
});

test('Учёба: лимит виден, отменённая ошибка не всплывает', async t => {
  const {button, calls, ctx} = await fixture(t);
  ctx.playChirp = async () => { throw new Error('chirp.minute'); };
  const refresh = () => ctx.SpeechChoice.play(button, 'hei', 'nb-NO', 'refresh');
  await refresh();
  const pending = refresh();
  ctx.stopSpeech();
  await pending;
  assert.deepEqual(calls, ['chirp.minute']);
});
