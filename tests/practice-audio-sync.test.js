const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const reader = fs.readFileSync('js/practice-reader.js', 'utf8');

test('Длинная пауза: граница на начале второго предложения, тишина не даёт ложных меток', () => {
  const context = {};
  vm.runInNewContext(reader, context);
  const samples = new Float32Array(2000);
  const buffer = {sampleRate:1000, getChannelData:() => samples};
  const words = ['Hei', 'du.', 'Hei', 'du.'].map(value => ({value}));
  assert.equal(context.readingAudioMarks(buffer, words), null);
  samples.fill(.4, 100, 700);
  samples.fill(.4, 1300, 1900);
  const marks = context.readingAudioMarks(buffer, words);
  assert.equal(marks[0], 0);
  assert.equal(marks[2], .65);
  assert.ok(marks[1] > .05 && marks[1] < .35 && marks[3] > .65 && marks[3] < .95);
});

for (const rate of [.3, .95, 1.5]) {
  test(`Скорость ${rate}: позиция MP3 не масштабируется дважды, системная речь учитывает паузу`, async t => {
    const {Window} = await import('happy-dom');
    const window = new Window();
    t.after(() => window.close());
    const document = window.document;
    let now = 0, tick, hooks, press;
    const context = {
      document, state:{settings:{ttsRate:rate}}, escape:String, t:String,
      performance:{now:() => now}, setInterval(fn) { tick = fn; return 1; }, clearInterval() { tick = null; },
      stopSpeech() { hooks?.cancel(); },
      SpeechChoice:{speaker:'', mark() {}, bind(button, fn) { press = fn; },
        play(button, text, lang, mode, options) { hooks = options; }, pause:() => true, resume:() => true}
    };
    vm.runInNewContext(reader, context);
    document.body.innerHTML = '<article>' + context.practiceReadingHTML('one two six ten') + '</article>';
    context.bindPracticeReader(document.querySelector('article'), 'en-US', 'test');
    const current = () => document.querySelector('.reading-current')?.textContent;
    press(false);
    assert.equal(current(), undefined);
    hooks.start(false);
    now += 200 / rate;
    tick();
    assert.equal(current(), 'one');
    press(false);
    now += 3000;
    press(false);
    now += 220 / rate;
    tick();
    assert.equal(current(), 'two');
    hooks.boundary(8);
    assert.equal(current(), 'six');
    press(true);
    hooks.clock(() => .8);
    hooks.start(true);
    tick();
    assert.equal(current(), 'ten');
    hooks.end();
  });
}
