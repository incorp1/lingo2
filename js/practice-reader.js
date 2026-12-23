/* Граница фразы — общая точка синхронизации для Web Speech и MP3 на Safari. */
function practicePhrases(text) {
  const parts = [];
  let phrase = '';
  for (const token of text.match(/(?:\*\*[^*]+?\*\*|[^\s*]+|\*|\s+)/g) || []) {
    if (/^\s/.test(token) && (/[.!?…][”’"»)*]*$/.test(phrase) || phrase.length >= 135)) {
      parts.push(phrase);
      phrase = '';
    }
    phrase += token;
  }
  if (phrase) parts.push(phrase);
  return parts;
}

function practiceReadingHTML(text) {
  return text.split(/\n+/).map(paragraph => practicePhrases(paragraph).map(phrase => {
    const html = escape(phrase).replace(/\*\*(.+?)\*\*/g, '<strong class="practice-target">$1</strong>');
    return phrase.trim() ? `<span class="reading-part">${html}</span>` : html;
  }).join('')).join('</p><p>');
}

function bindPracticeReader(story, lang, id) {
  const parts = [...story.querySelectorAll('.reading-part')];
  const bar = document.createElement('div');
  bar.className = 'reading-bar';
  bar.innerHTML = `<button type="button" id="practiceTtsBtn" class="reading-toggle"></button>
    <input type="range" min="0" value="0" step="1" aria-label="${escape(t('speech.seek'))}">
    <span class="reading-count"></span>`;
  story.after(bar);
  const button = bar.querySelector('button');
  const seek = bar.querySelector('input');
  const count = bar.querySelector('span');
  seek.max = String(Math.max(0, parts.length - 1));
  seek.disabled = parts.length < 2;
  const key = 'lc:reading:' + lang + ':' + id.replace(/^history-/, '');
  let google = false, index = 0, active, playing = false, paused = false, started = false;
  let dragging = false, resumeAfterSeek = false;
  try { google = localStorage.getItem(key) === 'chirp'; } catch (e) {}
  const pauseIcon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="10" y="2" width="3.5" height="12" rx="1"/></svg>';
  function update() {
    const label = t(playing ? 'speech.pause' : paused ? 'speech.resume' : 'practice.listen');
    button.innerHTML = (playing ? pauseIcon : SpeechChoice.speaker) + '<span>' + escape(label) + '</span>';
    SpeechChoice.mark(button, google);
    button.setAttribute('aria-label', label + '. ' + t('speech.hold'));
    seek.value = String(index);
    count.textContent = `${index + 1}/${parts.length}`;
    seek.setAttribute('aria-valuetext', count.textContent);
  }
  function highlight() {
    active?.classList.remove('reading-current');
    active = parts[index];
    active.classList.add('reading-current');
    const rect = active.getBoundingClientRect(), box = story.getBoundingClientRect();
    if (rect.top < box.top + 6 || rect.bottom > box.bottom - 6) {
      story.scrollTop += rect.top - box.top - Math.max(8, (box.height - rect.height) / 3);
    }
  }
  function reset() {
    active?.classList.remove('reading-current');
    active = null;
    playing = paused = started = false;
    update();
  }
  function read() {
    if (!bar.isConnected || !parts[index]) return;
    const part = parts[index];
    SpeechChoice.play(button, part.textContent, lang, google ? 'chirp' : 'system', {
      start(usingGoogle) {
        started = true;
        if (usingGoogle) {
          try { localStorage.setItem(key, 'chirp'); } catch (e) {}
        }
        highlight();
      },
      end() {
        if (index + 1 >= parts.length) { index = 0; reset(); return; }
        index++;
        if (paused) { started = false; highlight(); update(); return; }
        read();
      },
      fallback() { google = false; update(); },
      cancel: reset
    });
    playing = true;
    paused = started = false;
    update();
  }
  function toggle(force) {
    if (force) { google = true; read(); return; }
    if (playing) {
      if (!started || !SpeechChoice.pause(google)) { stopSpeech(); highlight(); }
      playing = false;
      paused = true;
      update();
    } else if (paused && started && SpeechChoice.resume(google)) {
      paused = false;
      playing = true;
      update();
    } else read();
  }
  SpeechChoice.bind(button, toggle);
  seek.oninput = () => {
    const next = Number(seek.value);
    if (!dragging) {
      dragging = true;
      resumeAfterSeek = playing;
      stopSpeech();
    }
    index = next;
    paused = true;
    highlight();
    update();
  };
  seek.onchange = () => {
    if (!dragging) return;
    dragging = false;
    if (resumeAfterSeek) read();
  };
  update();
}
