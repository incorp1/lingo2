(() => {
  'use strict';
  const endpoint = 'https://texttospeech.googleapis.com/v1/text:synthesize';
  const samples = { 'en-US': 'Good morning. How are you?', 'nb-NO': 'God morgen. Hvordan går det?' };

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

  function bind() {
    const input = $('#chirpKey');
    const status = $('#chirpStatus');
    const player = $('#chirpPreview');
    let current, url;
    function reset() {
      current?.abort();
      current = null;
      player.pause();
      player.hidden = true;
      if (url) URL.revokeObjectURL(url);
      url = null;
      status.textContent = '';
    }
    input.addEventListener('input', () => {
      reset();
      state.settings.chirpKey = input.value.trim();
      markSettingsDirty();
      save();
    });
    async function preview(lang) {
      reset();
      const key = input.value.trim();
      if (!key) { status.textContent = t('chirp.empty'); return; }
      const job = current = new AbortController();
      const timer = setTimeout(() => job.abort(), 15000);
      status.textContent = t('chirp.loading');
      try {
        const blob = await synthesize(samples[lang], lang, 'Kore', key, job.signal);
        if (job !== current) return;
        url = URL.createObjectURL(blob);
        player.src = url;
        player.hidden = false;
        player.playbackRate = state.settings.ttsRate;
        status.textContent = t('chirp.ready');
        await player.play();
      } catch (error) {
        if (job !== current || error.name === 'NotAllowedError') return;
        status.textContent = [t('chirp.error'), error.detail].filter(Boolean).join(' ');
      } finally { clearTimeout(timer); }
    }
    $('#chirpEn').onclick = () => preview('en-US');
    $('#chirpNb').onclick = () => preview('nb-NO');
    window.addEventListener('pagehide', reset);
  }
  window.LCChirp = { bind, synthesize };
})();
