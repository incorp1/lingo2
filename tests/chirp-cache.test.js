const test = require('node:test');
const assert = require('node:assert/strict');
const { IDBFactory } = require('fake-indexeddb');
const vm = require('node:vm');
const fs = require('node:fs');

test('Chirp: обновление v1 сохраняет MP3 и считает байты', async () => {
  const db = new IDBFactory();
  await new Promise((resolve, reject) => {
    const open = db.open('lingo-chirp', 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('usage');
      open.result.createObjectStore('mp3').put(new ArrayBuffer(42), JSON.stringify(['en-US','Leda','Hi']));
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { open.result.close(); resolve(); };
  });
  const {api} = setup(db);
  assert.deepEqual({...await api.cacheStats()}, {count:1, bytes:42});
  assert.equal((await api.cached('Hi','en-US')).size, 42);
  assert.deepEqual({...await api.cacheStats()}, {count:1, bytes:42});
  await api.audio('Hi','en-US', true);
  assert.deepEqual({...await api.cacheStats()}, {count:1, bytes:3});
});

test('Chirp: сроки, отмена, прослушивание между просмотром и удалением', async () => {
  for (const hours of [1,24,48,72,168,336,720,2160]) {
    let now = 0;
    const {api} = setup(new IDBFactory(), class extends Date { static now() { return now; } });
    await api.audio('One','en-US');
    await api.audio('Two','en-US');
    now = hours * 3600000;
    assert.equal((await api.cleanup(hours, () => assert.fail())).count, 0);
    now++;
    await api.audio('Two','en-US');
    assert.equal(await api.cleanup(hours, () => false), null);
    const result = await api.cleanup(hours, async preview => {
      assert.deepEqual({...preview}, {count:2, bytes:6});
      await api.markPlayed(await api.cachedSpeech('One.', 'en-US'));
      return true;
    });
    assert.deepEqual({...result}, {count:1, bytes:3});
    assert.equal(await api.cached('Two','en-US'), null);
    assert.equal((await api.cached('One','en-US')).size, 3);
    assert.equal(await api.reserve(0), 6);
  }
});

test('Chirp ZIP: пустой кэш, два MP3 и указатель с Юникодом', async () => {
  const factory = new IDBFactory();
  const {api} = setup(factory);
  await api.cacheStats();
  const db = await new Promise(resolve => {
    const open = factory.open('lingo-chirp');
    open.onsuccess = () => resolve(open.result);
  });
  const window = {};
  vm.runInNewContext(fs.readFileSync('js/chirp-archive.js','utf8'), {window, TextEncoder, Blob});
  assert.equal(await window.chirpArchive(db), null);
  await api.audio('Hei ø','nb-NO');
  await api.audio('Hello','en-US');
  const zip = Buffer.from(await (await window.chirpArchive(db)).arrayBuffer());
  assert.equal(zip.readUInt32LE(zip.length-22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12), 3);
  let pos = zip.readUInt32LE(zip.length-6);
  const files = {};
  for (let i=0; i<3; i++) {
    assert.equal(zip.readUInt32LE(pos), 0x02014b50);
    const n = zip.readUInt16LE(pos+28);
    const start = zip.readUInt32LE(pos+42) + 30 + n;
    const name = zip.toString('utf8', pos+46, pos+46+n);
    files[name] = zip.toString('utf8', start, start + zip.readUInt32LE(pos+24));
    pos += 46+n;
  }
  const entries = JSON.parse(files['index.json']);
  assert.equal(entries.length, 2);
  assert.equal(entries[1].text, 'Hei ø');
  for (const item of entries) assert.equal(files[item.file], 'ID3');
  db.close();
});

test('Chirp: 19 запросов за скользящую минуту для двух вкладок, кэш не ограничен', async () => {
  let now = 45000;
  const clock = class extends Date { static now() { return now; } };
  const db = new IDBFactory();
  const a = setup(db, clock), b = setup(db, clock);
  await a.api.audio('old','en-US');
  now += 20000;
  const results = await Promise.allSettled(Array.from({length:19}, (_,i) =>
    (i % 2 ? a : b).api.audio(String(i).padStart(2,'0'), 'en-US')));
  assert.equal(results.filter(r => r.reason?.message === 'chirp.minute').length, 1);
  assert.equal(await b.api.reserve(0), 39);
  now += 39999;
  await assert.rejects(b.api.audio('old','en-US',true), /chirp.minute/);
  assert.equal((await b.api.audio('old','en-US')).size, 3);
  assert.equal(a.calls.length + b.calls.length, 19);
  now++;
  await b.api.audio('old','en-US',true);
  await assert.rejects(a.api.audio('next','en-US'), /chirp.minute/);
  assert.equal(await a.api.reserve(0),42);
});

test('Chirp: при сбое перегенерации слова остаётся прежний MP3', async () => {
  const db = new IDBFactory();
  const original = await setup(db).api.audio('Hei.', 'nb-NO');
  const {api} = setup(db, Date, async () => { throw new Error('network'); });
  await assert.rejects(api.audio('Hei.', 'nb-NO', true), /network/);
  assert.deepEqual(await (await api.audio('Hei.', 'nb-NO')).arrayBuffer(), await original.arrayBuffer());
});

function setup(indexedDB = new IDBFactory(), Date = globalThis.Date, request) {
  const settings = {chirpKey:'test', chirpVoiceEn:'Leda', chirpVoiceNb:'Fenrir'};
  const calls = [];
  const window = {};
  const fetch = request || (async (_, options) => {
    calls.push(JSON.parse(options.body).voice.name);
    return {ok:true, json:async () => ({audioContent:'SUQz'})};
  });
  vm.runInNewContext(fs.readFileSync('js/chirp.js', 'utf8'), {
    window, document:{querySelector: () => null}, state:{settings}, indexedDB, navigator:{onLine:true}, fetch,
    Date, setTimeout, clearTimeout, AbortController, atob, Blob,
  });
  return {api:window.LCChirp, calls, settings};
}

test('Chirp: два клиента не могут одновременно превысить лимит', async () => {
  const db = new IDBFactory();
  const a = setup(db).api, b = setup(db).api;
  await a.reserve(899999);
  const results = await Promise.allSettled([a.reserve(1), b.reserve(1)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(await b.reserve(0), 900000);
});

test('Chirp: повтор, кэш, смена голоса, разные языки и пробы', async () => {
  const {api, calls, settings} = setup();
  const play = () => api.audio('Hi', 'en-US');
  await Promise.all([play(), play()]);
  await play();
  settings.chirpVoiceEn = 'Kore';
  await play();
  await api.audio('Hi', 'nb-NO');
  await api.audio('Hi', 'nb-NO', true);
  assert.deepEqual(calls, ['en-US-Chirp3-HD-Leda','en-US-Chirp3-HD-Kore','nb-NO-Chirp3-HD-Fenrir','nb-NO-Chirp3-HD-Fenrir']);
  assert.equal(await api.reserve(0), 8);
  await api.reserve(899992);
  assert.equal(await (await play()).text(), 'ID3');
  await assert.rejects(api.audio('Hi','en-US',true), /chirp.limit/);
  assert.equal(calls.length, 4);
});

test('Chirp: пример сохраняется после перезапуска, обновление заменяет запись один раз', async () => {
  const db = new IDBFactory();
  const sample = 'Good morning. How are you?';
  const first = setup(db);
  await first.api.audio(sample, 'en-US');
  const { api, calls, settings } = setup(db);
  await api.audio(sample, 'en-US');
  assert.equal(calls.length, 0);
  await Promise.all([api.audio(sample, 'en-US', true), api.audio(sample, 'en-US', true)]);
  assert.equal(calls.length, 1);
  settings.chirpKey = '';
  await assert.rejects(api.audio(sample, 'en-US', true), /chirp.empty/);
  assert.equal(await (await api.audio(sample, 'en-US')).text(), 'ID3');
  assert.equal(await api.reserve(0), 2 * sample.length);
});

test('Перевод: проверка MP3 не вызывает синтез и не списывает символы', async () => {
  const { api, settings, calls } = setup();
  assert.equal(await api.cached('throw.', 'en-US'), null);
  assert.equal(calls.length, 0);
  await api.audio('throw.', 'en-US');
  settings.chirpKey = '';
  assert.equal(await (await api.cached('throw.', 'en-US')).text(), 'ID3');
  assert.equal(await api.cached('throw.', 'nb-NO'), null);
  settings.chirpVoiceEn = 'Kore';
  assert.equal(await api.cached('throw.', 'en-US'), null);
  assert.equal(calls.length, 1);
  assert.equal(await api.reserve(0), 6);
});

test('Chirp: нельзя отправлять текст без учёта', async () => {
  const {api, calls} = setup(null);
  await assert.rejects(api.audio('Hi','en-US',true), /chirp.storage/);
  assert.equal(calls.length, 0);
});
