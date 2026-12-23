const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/ai-practice.js', 'utf8');
const reader = fs.readFileSync('js/practice-reader.js', 'utf8');
const choices = fs.readFileSync('js/speech-choice.js', 'utf8');

test('Практика передаёт локаль обучения обоим движкам без повторного определения', () => {
  assert.match(source, /bindPracticeReader\(storyEl, learningSpeechLocale\(\), practiceState.id\)/);
  assert.match(reader, /SpeechChoice.play\(button, text, lang, google \? 'chirp' : 'system'/);
  assert.match(choices, /playChirp\(phrase, lang,/);
  assert.match(choices, /speakSystem\(phrase, null, lang,/);
  assert.doesNotMatch(reader, /detectLang\(/);
  for (const call of source.match(/\bspeak\([^;]*?\)\s*;/gs) || []) {
    assert.match(call, /lang:\s*learningSpeechLocale\(\)/);
  }
});

test('Абзацы сохраняют жирный шрифт и экранирование', () => {
  const context = {escape: text => text.replace(/</g, '&lt;')};
  vm.runInNewContext(reader, context);
  const html = context.practiceReadingHTML('Hei! Hvordan går det? **Very good**.\n<img>');
  assert.match(html, /<strong class="practice-target">Very good<\/strong>/);
  assert.match(html, /<\/p><p>/);
  assert.doesNotMatch(html, /<img>/);
});

test('Один рассказ, пауза, слово внутри предложения и повтор из истории', async t => {
  const { Window } = await import('happy-dom');
  const window = new Window();
  t.after(() => window.close());
  const { document } = window;
  const events = [];
  let press, hooks;
  const store = new Map();
  const context = {
    document, t: key => key, escape: text => text,
    state:{settings:{ttsRate:1}}, performance, setInterval:() => 1, clearInterval() {},
    localStorage: {getItem:key => store.get(key), setItem:(key,value) => store.set(key,value)},
    stopSpeech() { const previous = hooks; hooks = null; previous?.cancel(); },
    SpeechChoice: {
      speaker:'', mark() {}, bind(button, action) { press = action; },
      play(button, text, lang, mode, callbacks) { events.push([text,lang,mode]); hooks = callbacks; },
      pause() { events.push('pause'); return true; }, resume() { events.push('resume'); return true; }
    }
  };
  vm.runInNewContext(reader, context);
  const text = 'Hei!\nNå går vi.';
  function mount(id) {
    document.body.innerHTML = '<article><h3>Tittel</h3><p>' + context.practiceReadingHTML('Hei!\nNå **går vi**.') + '</p><div>Ord</div></article>';
    context.bindPracticeReader(document.querySelector('article'), 'nb-NO', id);
  }
  const part = document.createElement('span');
  part.innerHTML = '  Nå <strong>går vi</strong>!';
  const words = context.readingWords(part);
  assert.deepEqual(Array.from(words, word => word.start), [0, 3, 7]);
  assert.equal(part.textContent, '  Nå går vi!');
  assert.equal(words[2].spans.length, 2);
  mount('draft:1');
  press(false);
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'system']);
  hooks.start(false);
  assert.equal(document.querySelector('.reading-current').textContent, 'Hei!');
  hooks.boundary(5);
  assert.equal(document.querySelectorAll('.reading-read').length, 2);
  press(false);
  assert.equal(events.pop(), 'pause');
  press(false);
  assert.equal(events.pop(), 'resume');
  const slider = document.querySelector('input');
  assert.equal(slider.max, '3');
  slider.value = '2';
  slider.oninput();
  slider.onchange();
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'system']);
  assert.equal(hooks.wordOffset, text.indexOf('går'));
  hooks.start(false);
  assert.equal(document.querySelectorAll('.reading-read').length, 3);
  press(true);
  hooks.start(true);
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'chirp']);
  const fraction = hooks.fraction;
  slider.value = '1';
  slider.oninput();
  slider.onchange();
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'chirp']);
  assert.ok(hooks.fraction > 0 && hooks.fraction < fraction);
  hooks.start(true);
  hooks.end();
  assert.equal(events.length, 0);
  mount('history-draft:1');
  press(false);
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'chirp']);
  mount('draft:2');
  press(false);
  assert.deepEqual(events.pop(), [text, 'nb-NO', 'system']);
});
