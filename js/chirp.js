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
    return voices.includes(value) ? value : 'Kore';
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

  function database() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const request = indexedDB.open('lingo-chirp', 1);
      const timer = setTimeout(() => reject(new Error('storage')), 4000);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('mp3');
        request.result.createObjectStore('usage');
      };
      request.onerror = () => { clearTimeout(timer); reject(request.error); };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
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
        const result = action(tx.objectStore(store));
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
    const total = await transaction('usage', count ? 'readwrite' : 'readonly', store => {
      const month = new Date().toISOString().slice(0, 7);
      const read = store.get(month);
      let next;
      read.onsuccess = () => {
        next = (read.result ?? 0) + count;
        if (count && next <= limit) store.put(next, month);
      };
      return () => next;
    });
    if (total > limit) throw new Error('chirp.limit');
    return total;
  }

  async function showUsage() {
    const label = $('#chirpUsage');
    if (!label) return;
    try { label.textContent = t('chirp.usage', { count: (await reserve(0)).toLocaleString() }); }
    catch { label.textContent = t('chirp.storage'); }
  }

  async function load(id, text, lang, voice, key, probe) {
    if (!probe) {
      const bytes = await transaction('mp3', 'readonly', store => {
        const read = store.get(id);
        return () => read.result;
      });
      if (bytes?.byteLength) return new Blob([bytes], { type: 'audio/mpeg' });
    }
    if (!key || navigator.onLine === false || new Blob([text]).size > 5000) throw new Error('unavailable');
    const controller = new AbortController();
    await reserve(Array.from(text).length);
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const blob = await synthesize(text, lang, voice, key, controller.signal);
      if (!probe) {
        // ArrayBuffer вместо Blob для IndexedDB старого WebKit.
        const bytes = await blob.arrayBuffer();
        await transaction('mp3', 'readwrite', store => { store.put(bytes, id); }).catch(() => {});
      }
      return blob;
    } finally { clearTimeout(timer); }
  }

  function audio(text, lang, probe = false) {
    const s = state.settings;
    const voice = voiceFor(s, lang);
    const id = JSON.stringify([lang, voice, text]);
    const token = probe ? 'probe:' + id : id;
    const key = s.chirpKey.trim();
    const active = pending.get(token);
    if (active?.key === key) return active.promise;
    const promise = load(id, text, lang, voice, key, probe).finally(() => {
      if (pending.get(token)?.promise === promise) pending.delete(token);
    });
    pending.set(token, { key, promise });
    return promise;
  }

  const favoriteFields = { 'en-US': 'chirpFavoritesEn', 'nb-NO': 'chirpFavoritesNb' };

  function favorites(s, lang) {
    const list = s[favoriteFields[lang]];
    return Array.isArray(list) ? voices.filter(name => list.includes(name)) : [];
  }

  function renderVoice(s, lang, force = false) {
    const field = fields[lang];
    const select = $('#' + field);
    const star = $('#' + field + 'Star');
    const pinned = favorites(s, lang);
    const name = voiceFor(s, lang);
    // Safari может вызвать перерисовку настроек между input и change.
    // Не перестраивать активный нативный список и не сбрасывать его прокрутку.
    if (force || document.activeElement !== select || !select.options.length) {
      const order = pinned.join(',');
      if (select.dataset.order !== order) {
        const options = document.createDocumentFragment();
        for (const voice of pinned.concat(voices.filter(v => !pinned.includes(v)))) {
          options.appendChild(new Option((pinned.includes(voice) ? '★ ' : '') + voice, voice));
        }
        select.replaceChildren(options);
        select.dataset.order = order;
      }
      if (select.value !== name) select.value = name;
    }
    const selected = pinned.includes(name);
    star.textContent = selected ? '★' : '☆';
    star.setAttribute('aria-pressed', String(selected));
    star.title = t(selected ? 'chirp.unstar' : 'chirp.star');
    star.setAttribute('aria-label', `${star.title}: ${name} (${lang})`);
  }

  function render(s) {
    const engine = $('#ttsEngine');
    if (document.activeElement !== engine && engine.value !== s.ttsEngine) engine.value = s.ttsEngine || 'system';
    for (const lang of Object.keys(fields)) renderVoice(s, lang);
    showUsage();
  }

  function bind() {
    const input = $('#chirpKey');
    const status = $('#chirpStatus');
    const player = $('#chirpPreview');
    let job = 0, url;
    resetPreview = () => {
      job++;
      player.pause();
      player.hidden = true;
      if (url) URL.revokeObjectURL(url);
      url = null;
      status.textContent = '';
    };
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
        if (lang) renderVoice(state.settings, lang);
        stopSpeech();
      };
      control.addEventListener('input', commit);
      control.addEventListener('change', commit);
      if (lang) {
        control.addEventListener('blur', commit);
        $('#' + field + 'Star').onclick = () => {
          commit();
          const name = voiceFor(state.settings, lang);
          const list = favorites(state.settings, lang);
          persist(favoriteFields[lang], list.includes(name) ? list.filter(v => v !== name) : [...list, name]);
          renderVoice(state.settings, lang, true);
        };
      }
    }
    async function preview(lang) {
      stopSpeech();
      if (!input.value.trim()) { status.textContent = t('chirp.empty'); return; }
      const current = job;
      speechLoading(true);
      try {
        const blob = await audio(samples[lang], lang, true);
        if (current !== job) return;
        url = URL.createObjectURL(blob);
        player.src = url;
        player.hidden = false;
        player.playbackRate = state.settings.ttsRate;
        status.textContent = t('chirp.ready');
        await player.play();
      } catch (error) {
        if (current !== job || error.name === 'NotAllowedError') return;
        status.textContent = ['chirp.storage', 'chirp.limit'].includes(error.message)
          ? t(error.message) : [t('chirp.error'), error.detail].filter(Boolean).join(' ');
      } finally {
        if (current === job) speechLoading(false);
        showUsage();
      }
    }
    $('#chirpEn').onclick = () => preview('en-US');
    $('#chirpNb').onclick = () => preview('nb-NO');
    window.addEventListener('pagehide', () => resetPreview());
    render(state.settings);
  }
  window.LCChirp = { bind, render, synthesize, audio, reserve, voiceFor, reset: () => resetPreview() };
})();
