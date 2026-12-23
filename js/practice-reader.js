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

// Размечаем текстовые узлы, не меняя жирный шрифт, пробелы и текст для TTS.
function readingWords(part) {
  const elements = [];
  function wrap(parent) {
    for (const node of [...parent.childNodes]) {
      if (node.nodeType === 1) { wrap(node); continue; }
      if (node.nodeType !== 3) continue;
      const fragment = document.createDocumentFragment();
      for (const chunk of node.data.match(/\s+|\S+/g) || []) {
        if (!chunk.trim()) { fragment.appendChild(document.createTextNode(chunk)); continue; }
        const span = document.createElement('span');
        span.className = 'reading-word';
        span.textContent = chunk;
        fragment.appendChild(span);
        elements.push(span);
      }
      parent.replaceChild(fragment, node);
    }
  }
  wrap(part);
  const text = part.textContent.trim();
  let offset = 0, weight = 0;
  const words = [];
  for (const span of elements) {
    const value = span.textContent;
    const start = text.indexOf(value, offset);
    if (!words.length || start > offset) words.push({start, spans:[], weight});
    words[words.length - 1].spans.push(span);
    weight += 1 + Math.sqrt(value.length) + (/[,;:!?…]$/.test(value) ? 1 : 0);
    offset = start + value.length;
  }
  for (const word of words) word.fraction = word.weight / weight;
  return words;
}

function bindPracticeReader(story, lang, id) {
  const parts = [...story.querySelectorAll('.reading-part')];
  const groups = parts.map(readingWords);
  const words = groups.flat();
  words.forEach((word, i) => { word.index = i; });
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
  let google = false, index = 0, playing = false, paused = false, started = false;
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
  let last = -1, timer, mediaTime, elapsed = 0, origin = 0, boundaries = false;
  function paint(next) {
    if (next === last) return;
    const toggle = (i, name, on) => words[i]?.spans.forEach(span => span.classList.toggle(name, on));
    toggle(last, 'reading-current', false);
    while (last > next) toggle(last--, 'reading-read', false);
    while (last < next) toggle(++last, 'reading-read', true);
    if (next < 0) return;
    toggle(next, 'reading-current', true);
    const rect = words[next].spans[0].getBoundingClientRect(), box = story.getBoundingClientRect();
    if (rect.top < box.top + 6 || rect.bottom > box.bottom - 6) {
      story.scrollTop += rect.top - box.top - Math.max(8, (box.height - rect.height) / 3);
    }
  }
  function highlight() { paint(groups[index][0].index); }
  function freeze() {
    if (timer != null) {
      clearInterval(timer);
      timer = null;
      elapsed += performance.now() - origin;
    }
  }
  function follow() {
    if (boundaries || timer != null || groups[index].length < 2) return;
    origin = performance.now();
    const group = groups[index];
    const duration = group.length * 390 / (Number(state.settings.ttsRate) || .95);
    timer = setInterval(() => {
      const progress = mediaTime ? mediaTime() : (elapsed + performance.now() - origin) / duration;
      if (!Number.isFinite(progress)) return;
      let current = 0;
      while (current + 1 < group.length && group[current + 1].fraction <= progress) current++;
      paint(group[current].index);
    }, 60);
  }
  function reset() {
    freeze();
    paint(-1);
    playing = paused = started = false;
    update();
  }
  function read() {
    if (!bar.isConnected || !parts[index]) return;
    const part = parts[index];
    freeze();
    elapsed = 0;
    mediaTime = null;
    boundaries = false;
    if (!index) paint(-1);
    SpeechChoice.play(button, part.textContent, lang, google ? 'chirp' : 'system', {
      clock(getTime) { mediaTime = getTime; },
      boundary(offset) {
        if (paused || !started || !Number.isFinite(offset)) return;
        const group = groups[index];
        let current = 0;
        while (current + 1 < group.length && group[current + 1].start <= offset) current++;
        if (current > 0) { boundaries = true; freeze(); }
        paint(group[current].index);
      },
      start(usingGoogle) {
        started = true;
        if (usingGoogle) {
          try { localStorage.setItem(key, 'chirp'); } catch (e) {}
        }
        highlight();
        follow();
      },
      end() {
        freeze();
        const group = groups[index];
        paint(group[group.length - 1].index);
        if (index + 1 >= parts.length) {
          index = 0;
          playing = paused = started = false;
          update();
          return;
        }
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
      freeze();
      if (!started || !SpeechChoice.pause(google)) { stopSpeech(); highlight(); }
      playing = false;
      paused = true;
      update();
    } else if (paused && started && SpeechChoice.resume(google)) {
      paused = false;
      playing = true;
      follow();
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
