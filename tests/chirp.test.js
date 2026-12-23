const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
test('Chirp: обе политики CSP разрешают запросы Google TTS', () => {
  for (const file of ['index.html', '_headers']) {
    const policy = fs.readFileSync(file, 'utf8').split('\n').find(line => line.includes('Content-Security-Policy'));
    const sources = policy?.match(/\bconnect-src\s+([^;]+)/)?.[1].split(/\s+/) || [];
    assert.ok(sources.includes('https://texttospeech.googleapis.com'), file);
  }
});

function client(fetch) {
  const window = {};
  vm.runInNewContext(fs.readFileSync('js/chirp.js', 'utf8'), {window, fetch, atob, Blob});
  return window.LCChirp;
}
test('Chirp: формат MP3 и голос соответствуют языку', async () => {
  for (const lang of ['en-US', 'nb-NO']) {
    const api = client(async (url, options) => {
      assert.equal(url, 'https://texttospeech.googleapis.com/v1/text:synthesize');
      const body = JSON.parse(options.body);
      assert.equal(body.voice.name, `${lang}-Chirp3-HD-Kore`);
      assert.equal(body.audioConfig.audioEncoding, 'MP3');
      return {ok:true, json:async () => ({audioContent:'SUQz'})};
    });
    assert.equal(await (await api.synthesize('test', lang, 'Kore', '')).text(), 'ID3');
  }
});
test('Chirp: отказ API не выдаётся за успешную пробу', async () => {
  const api = client(async () => ({ok:false, status:403, json:async () => ({error:{status:'PERMISSION_DENIED'}})}));
  await assert.rejects(api.synthesize('test','nb-NO','Kore',''), {detail:'HTTP 403 PERMISSION_DENIED'});
});
