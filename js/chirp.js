(() => {
  'use strict';
  const endpoint = 'https://texttospeech.googleapis.com/v1/text:synthesize';
  const samples = { 'en-US': 'Good morning. How are you?', 'nb-NO': 'God morgen. Hvordan går det?' };
  const fields = { 'en-US': 'chirpVoiceEn', 'nb-NO': 'chirpVoiceNb' };
  const voices = 'Achernar Achird Algenib Algieba Alnilam Aoede Autonoe Callirrhoe Charon Despina Enceladus Erinome Fenrir Gacrux Iapetus Kore Laomedeia Leda Orus Puck Pulcherrima Rasalgethi Sadachbia Sadaltager Schedar Sulafat Umbriel Vindemiatrix Zephyr Zubenelgenubi'.split(' ');
  const pending = new Map();
  const limit = 900000;
  let opening, resetPreview = () => {};

  function voiceFor(settings, lang) {
    const value = settings[fields[lang]];
    return voices.includes(value) ? value : 'Autonoe';
  }

  async function synthesize(text, lang, voice, key, signal) {
    const response = await fetch(endpoint, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify({ input: { text }, voice: { languageCode: lang, name: `${lang}-Chirp3-HD-${voice}` }, audioConfig: { audioEncoding: 'MP3' } })
    });
    const data = await response.json();
    if (!response.ok || !data.audioContent) {
      const reason = data.error?.details?.find(item => item.reason)?.reason || data.error?.status || '';
      const code = /^[A-Z_]+$/.test(reason) ? reason : '';
      throw Object.assign(new Error('TTS'), { detail: `HTTP ${response.status} ${code}` });
    }
    const bytes = Uint8Array.from(atob(data.audioContent), char => char.charCodeAt(0));
    return new Blob([bytes], { type: 'audio/mpeg' });
  }

  const blobIds = new WeakMap();
  function identify(blob, id) {
    blobIds.set(blob, id);
    return blob;
  }

  async function markPlayed(blob) {
    const id = blobIds.get(blob);
    if (!id) return;
    await transaction('meta', 'readwrite', store => {
      const read = store.get(id);
      read.onsuccess = () => {
        if (read.result) store.put({ ...read.result, used: Date.now() }, id);
      };
    });
  }

  async function cacheStats(before = Infinity, remove = false) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = remove ? db.transaction(['meta', 'mp3'], 'readwrite') : db.transaction('meta');
      const cursor = tx.objectStore('meta').openCursor();
      let count = 0, bytes = 0;
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        if (row.value.used < before) {
          count++;
          bytes += row.value.size;
          if (remove) {
            tx.objectStore('mp3').delete(row.key);
            row.delete();
          }
        }
        row.continue();
      };
      tx.oncomplete = () => resolve({count, bytes});
      tx.onabort = () => reject(tx.error);
    });
  }

  function cacheLabel({count, bytes}) {
    return t('cache.stats', {count, mb: bytes && bytes < 10000 ? '<0.01' : (bytes / 1000000).toFixed(2)});
  }

  let statsRequest = 0;
  async function showCache() {
    if (typeof $ !== 'function') return;
    const label = $('#audioStats');
    if (!label || !label.getClientRects().length) return;
    const request = ++statsRequest;
    try {
      const stats = await cacheStats();
      if (request === statsRequest) label.textContent = cacheLabel(stats);
    } catch { label.textContent = t('chirp.storage'); }
  }

  function database() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const request = indexedDB.open('lingo-chirp', 2);
      let expired = false;
      const timer = setTimeout(() => { expired = true; reject(new Error('storage')); }, 4000);
      request.onupgradeneeded = event => {
        clearTimeout(timer);
        const db = request.result;
        if (event.oldVersion < 1) {
          db.createObjectStore('mp3');
          db.createObjectStore('usage');
        }
        const meta = db.createObjectStore('meta');
        const used = Date.now();
        const cursor = request.transaction.objectStore('mp3').openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (!row) return;
          meta.put({size: row.value.byteLength, used}, row.key);
          row.continue();
        };
      };
      request.onerror = () => { clearTimeout(timer); reject(request.error); };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (expired) { db.close(); return; }
        db.onversionchange = db.onclose = () => { db.close(); opening = null; };
        resolve(db);
      };
    }).catch(error => { opening = null; throw error; });
    return opening;
  }

  // Не начинать платный запрос, пока транзакция учёта не подтверждена.
  async function transaction(store, mode, action) {
    try {
      const db = await database();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const result = action(tx.objectStore(Array.isArray(store) ? store[0] : store), tx);
        const timeout = setTimeout(() => {
          try { tx.abort(); } catch (e) {}
          reject(new Error('timeout'));
        }, 5000);
        tx.oncomplete = () => { clearTimeout(timeout); resolve(result?.()); };
        tx.onabort = () => { clearTimeout(timeout); reject(tx.error); };
      });
    } catch { throw new Error('chirp.storage'); }
  }

  async function reserve(count) {
    let throttled = false;
    const total = await transaction('usage', count ? 'readwrite' : 'readonly', store => {
      const month = new Date().toISOString().slice(0, 7);
      const read = store.get(month);
      let next;
      read.onsuccess = () => {
        next = (read.result ?? 0) + count;
        if (!count || next > limit) return;
        const history = store.get('requests');
        history.onsuccess = () => {
          const now = Date.now();
          const recent = (history.result || []).filter(time => time > now - 60000);
          if (recent.length >= 19) { throttled = true; return; }
          store.put([...recent, now], 'requests');
          store.put(next, month);
        };
      };
      return () => next;
    });
    if (throttled) throw new Error('chirp.minute');
    if (total > limit) throw new Error('chirp.limit');
    return total;
  }

  async function showUsage() {
    const label = $('#chirpUsage');
    if (!label) return;
    try {
      const count = await reserve(0);
      const percent = count * 100 / limit;
      const value = document.createElement('span');
      value.className = 'voice-percent';
      value.style.setProperty('--usage-hue', String(120 * (1 - percent / 100)));
      value.textContent = '(' + percent.toFixed(2) + '%)';
      label.textContent = t('chirp.usage', { count, limit }) + ' ';
      label.appendChild(value);
      const summary = $('.usage-summary');
      if (summary) summary.replaceChildren(value.cloneNode(true));
    }
    catch {
      label.textContent = t('chirp.storage');
      const summary = $('.usage-summary');
      if (summary) summary.textContent = '—';
    }
  }

  async function cached(text, lang, voice = voiceFor(state.settings, lang)) {
    const bytes = await transaction('mp3', 'readonly', store => {
      const read = store.get(JSON.stringify([lang, voice, text]));
      return () => read.result;
    });
    return bytes?.byteLength ? identify(new Blob([bytes], { type: 'audio/mpeg' }), JSON.stringify([lang, voice, text])) : null;
  }

  async function cachedSpeech(text, lang) {
    const hit = await cached(text, lang);
    return hit || (text.endsWith('.') ? cached(text.slice(0, -1), lang) : null);
  }

  async function load(id, text, lang, voice, key, refresh) {
    if (!refresh) {
      const hit = await cached(text, lang, voice);
      if (hit) return hit;
    }
    if (!key) throw new Error('chirp.empty');
    if (navigator.onLine === false || new Blob([text]).size > 5000) throw new Error('unavailable');
    const controller = new AbortController();
    await reserve(Array.from(text).length);
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const blob = await synthesize(text, lang, voice, key, controller.signal);
      // При обновлении заменяем старый MP3 только после успешного синтеза.
      const bytes = await blob.arrayBuffer();
      await transaction(['mp3', 'meta'], 'readwrite', (store, tx) => {
        store.put(bytes, id);
        tx.objectStore('meta').put({size: bytes.byteLength, used: Date.now()}, id);
      });
      identify(blob, id);
      showCache();
      if (text === sampleText(lang)) updateSampleIcon(lang, voice, true);
      return blob;
    } finally { clearTimeout(timer); }
  }

  function audio(text, lang, refresh = false) {
    const s = state.settings;
    const voice = voiceFor(s, lang);
    const id = JSON.stringify([lang, voice, text]);
    const key = s.chirpKey.trim();
    const active = pending.get(id);
    if (active?.key === key && (!refresh || active.refresh)) return active.promise;
    const start = () => load(id, text, lang, voice, key, refresh);
    const request = active ? active.promise.then(start, start) : start();
    const promise = request.finally(() => {
      if (pending.get(id)?.promise === promise) pending.delete(id);
    });
    pending.set(id, { key, promise, refresh });
    return promise;
  }

  const favoriteFields = { 'en-US': 'chirpFavoritesEn', 'nb-NO': 'chirpFavoritesNb' };

  function favorites(s, lang) {
    const list = s[favoriteFields[lang]];
    return Array.isArray(list) ? voices.filter(name => list.includes(name)) : [];
  }

  function voiceActions(control) {
    const lang = Object.keys(fields).find(code => fields[code] === control.id);
    if (!lang) return null;
    const has = name => favorites(state.settings, lang).includes(name);
    return {
      has,
      toggle(name) {
        if (!voices.includes(name)) return;
        const list = favorites(state.settings, lang);
        state.settings[favoriteFields[lang]] = has(name) ? list.filter(v => v !== name) : [...list, name];
        markSettingsDirty();
        save();
      }
    };
  }

  const sampleText = lang => samples[lang];
  const sampleChecks = new Map();

  async function updateSampleIcon(lang, voice, stored = false) {
    const icon = document.querySelector(lang === 'en-US' ? '#chirpEn svg' : '#chirpNb svg');
    if (!icon || voice !== voiceFor(state.settings, lang)) return;
    const check = {};
    sampleChecks.set(lang, check);
    if (icon.dataset.voice !== voice) {
      icon.dataset.voice = voice;
      icon.setAttribute('fill', 'none');
      icon.setAttribute('stroke', 'currentColor');
    }
    let hit = stored;
    if (!stored) {
      try { hit = !!await cached(sampleText(lang), lang, voice); }
      catch { hit = false; }
    }
    if (sampleChecks.get(lang) !== check) return;
    icon.setAttribute('fill', hit ? 'currentColor' : 'none');
    icon.setAttribute('stroke', hit ? 'none' : 'currentColor');
  }

  function renderVoice(s, lang) {
    const select = $('#' + fields[lang]);
    if (!select.options.length) {
      for (const voice of voices) select.add(new Option(voice, voice));
    }
    const name = voiceFor(s, lang);
    if (select.value !== name) select.value = name;
    updateSampleIcon(lang, name);
  }

  function markEngines(s) {
    const google = s.ttsEngine === 'chirp' && ['en-US', 'nb-NO'].includes(learningSpeechLocale());
    for (const id of ['ttsPreviewBtn', 'ttsBtn']) window.SpeechChoice?.mark($('#' + id), google);
    for (const id of ['chirpEn', 'chirpNb']) window.SpeechChoice?.mark($('#' + id), true);
  }

  function render(s) {
    markEngines(s);
    const engine = $('#ttsEngine');
    if (document.activeElement !== engine && engine.value !== s.ttsEngine) engine.value = s.ttsEngine || 'system';
    const active = learningSpeechLocale();
    for (const lang of Object.keys(fields)) {
      const picker = $('#' + fields[lang]).closest('.voice-picker');
      picker.hidden = lang !== active;
      if (!picker.hidden) renderVoice(s, lang);
    }
    showUsage();
    showCache();
  }

  async function cleanup(hours, confirmRemoval) {
    if (![1,24,48,72,168,336,720,2160].includes(hours)) throw new Error('cache.age');
    const before = Date.now() - hours * 3600000;
    const preview = await cacheStats(before);
    if (!preview.count) return preview;
    if (!await confirmRemoval(preview)) return null;
    return cacheStats(before, true);
  }

  function bindCache() {
    const clear = $('#audioClear');
    const age = $('#audioAge');
    const message = $('#audioMessage');
    const zip = $('#audioZip');
    zip.onclick = async () => {
      zip.disabled = clear.disabled = true;
      const progress = count => { message.textContent = t('cache.packing', {count}); };
      progress(0);
      try {
        const archive = await window.chirpArchive(await database(), progress);
        if (!archive) { message.textContent = t('cache.empty'); return; }
        const name = `lingo-chirp-${new Date().toISOString().slice(0,10)}.zip`;
        message.textContent = '';
        // Прямое нажатие для Safari, если после долгой сборки потеряна активация пользователя.
        const link = document.createElement('a');
        link.href = URL.createObjectURL(archive);
        link.download = name;
        link.textContent = name;
        message.appendChild(link);
        setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 120000);
        link.click();
      } catch { message.textContent = t('cache.failed'); }
      finally { zip.disabled = clear.disabled = false; }
    };
    clear.onclick = async () => {
      zip.disabled = clear.disabled = age.disabled = true;
      message.textContent = '…';
      try {
        const period = age.options[age.selectedIndex].textContent;
        const result = await cleanup(Number(age.value), stats => confirmDialog({
          title: t('cache.title'),
          message: t('cache.confirm', {period}),
          detail: cacheLabel(stats),
          confirmLabel: t('cache.clear'),
          danger: true
        }));
        message.textContent = !result ? '' : result.count ? t('cache.removed', {count:result.count}) : t('cache.none');
        if (result?.count) {
          for (const lang of Object.keys(fields)) updateSampleIcon(lang, voiceFor(state.settings, lang));
          await showCache();
        }
      } catch { message.textContent = t('chirp.storage'); }
      finally { zip.disabled = clear.disabled = age.disabled = false; }
    };
  }

  function bind() {
    bindCache();
    database().catch(() => {});
    if (window.IntersectionObserver && $('#audioStats')) {
      new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) showCache();
      }).observe($('#audioStats'));
    }
    const status = $('#chirpStatus');
    resetPreview = () => { status.textContent = ''; };
    function persist(field, value) {
      state.settings[field] = value;
      markSettingsDirty();
      save();
    }
    for (const field of ['chirpKey', 'ttsEngine', ...Object.values(fields)]) {
      const control = $('#' + field);
      const lang = Object.keys(fields).find(code => fields[code] === field);
      const commit = () => {
        const value = control.value.trim();
        if (value === state.settings[field] || (lang && !voices.includes(value))) return;
        persist(field, value);
        if (field === 'ttsEngine') markEngines(state.settings);
        if (lang) renderVoice(state.settings, lang);
        stopSpeech();
      };
      control.addEventListener('input', commit);
      control.addEventListener('change', commit);
      if (lang) control.addEventListener('blur', commit);
    }
    async function preview(lang, refresh = false) {
      stopSpeech();
      const current = speechGeneration;
      speechLoading(true);
      try {
        const button = $('#chirp' + (refresh ? 'Refresh' : '') + (lang === 'en-US' ? 'En' : 'Nb'));
        const done = () => { if (current === speechGeneration) SpeechChoice.silence(); };
        await playChirp(sampleText(lang), lang, state.settings.ttsRate, current, refresh, {end:done, error:done});
        if (current === speechGeneration) SpeechChoice.indicate(button, true);
      } catch (error) {
        if (current !== speechGeneration) return;
        releaseCardAudio();
        status.textContent = ['chirp.minute', 'chirp.storage', 'chirp.limit', 'chirp.empty'].includes(error.message)
          ? t(error.message) : [t('chirp.error'), error.detail].filter(Boolean).join(' ');
      } finally {
        if (current === speechGeneration) speechLoading(false);
        showUsage();
      }
    }
    $('#chirpEn').onclick = () => preview('en-US');
    $('#chirpNb').onclick = () => preview('nb-NO');
    $('#chirpRefreshEn').onclick = () => preview('en-US', true);
    $('#chirpRefreshNb').onclick = () => preview('nb-NO', true);
    render(state.settings);
  }
  window.LCChirp = { bind, render, markPlayed, cleanup, cacheStats: () => cacheStats(), sampleText, synthesize, audio, cached, cachedSpeech, reserve, voiceFor, voiceActions, reset: () => resetPreview() };
})();
