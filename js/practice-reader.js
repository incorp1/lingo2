function practiceReadingHTML(text) {
  return text.split(/\n+/).map(paragraph => {
    const html = escape(paragraph).replace(/\*\*(.+?)\*\*/g, '<strong class="practice-target">$1</strong>');
    return `<span class="reading-part">${html}</span>`;
  }).join('</p><p>');
}

// Сохраняем пробелы и выделение жирным. Пунктуация после </strong> относится к тому же слову.
function readingWords(part) {
  const words = [];
  let offset = 0;
  function wrap(parent) {
    for (const node of [...parent.childNodes]) {
      if (node.nodeType === 1) { wrap(node); continue; }
      if (node.nodeType !== 3) continue;
      const fragment = document.createDocumentFragment();
      for (const chunk of node.data.match(/\s+|\S+/g) || []) {
        if (chunk.trim()) {
          const span = document.createElement('span');
          span.className = 'reading-word';
          span.textContent = chunk;
          fragment.appendChild(span);
          const previous = words[words.length - 1];
          if (!previous || previous.start + previous.value.length !== offset) {
            words.push({start:offset, value:'', spans:[]});
          }
          const word = words[words.length - 1];
          word.spans.push(span);
          word.value += chunk;
        } else fragment.appendChild(document.createTextNode(chunk));
        offset += chunk.length;
      }
      parent.replaceChild(fragment, node);
    }
  }
  wrap(part);
  const leading = part.textContent.length - part.textContent.trimStart().length;
  for (const word of words) word.start -= leading;
  return words;
}

function readingTrack(story) {
  const words = [];
  let text = '', weight = 0;
  for (const part of story.querySelectorAll('.reading-part')) {
    const paragraph = part.textContent.trim();
    if (!paragraph) continue;
    if (text) text += '\n';
    for (const word of readingWords(part)) {
      word.start += text.length;
      word.fraction = weight;
      // У MP3 нет меток слов: учитываем длину и паузы у знаков препинания.
      weight += 1 + Math.sqrt(word.value.length) + (/[.!?…][”’"»)]*$/.test(word.value) ? 2 : /[,;:]$/.test(word.value) ? 1 : 0);
      words.push(word);
    }
    text += paragraph;
  }
  for (const word of words) word.fraction /= weight;
  return {text, words};
}

function bindPracticeReader(story, lang, id) {
  const {text, words} = readingTrack(story);
  if (!words.length) return;
  const bar = document.createElement('div');
  bar.className = 'reading-bar';
  bar.innerHTML = `<button type="button" id="practiceTtsBtn" class="reading-toggle"></button>
    <input type="range" min="0" value="0" step="1" aria-label="${escape(t('speech.seek'))}">
    <span class="reading-count"></span>`;
  story.after(bar);
  const button = bar.querySelector('button');
  const seek = bar.querySelector('input');
  const count = bar.querySelector('.reading-count');
  seek.max = String(words.length - 1);
  seek.disabled = words.length < 2;
  const key = 'lc:reading:' + lang + ':' + id.replace(/^history-/, '');
  let google = false, index = 0, playing = false, paused = false, started = false;
  let dragging = false, resumeAfterSeek = false, finished = false;
  try { google = localStorage.getItem(key) === 'chirp'; } catch (e) {}
  const pauseIcon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="10" y="2" width="3.5" height="12" rx="1"/></svg>';
  function position() {
    seek.value = String(index);
    count.textContent = `${index + 1}/${words.length}`;
    seek.setAttribute('aria-valuetext', count.textContent);
  }
  function update() {
    const label = t(playing ? 'speech.pause' : paused ? 'speech.resume' : 'practice.listen');
    button.innerHTML = (playing ? pauseIcon : SpeechChoice.speaker) + '<span>' + escape(label) + '</span>';
    SpeechChoice.mark(button, google);
    button.setAttribute('aria-label', label + '. ' + t('speech.hold'));
    position();
  }
  let last = -1, timer, mediaTime, elapsed = 0, origin = 0, boundaries = false, first = 0;
  function paint(next, scroll = true) {
    if (next === last) return;
    const toggle = (i, name, on) => words[i]?.spans.forEach(span => span.classList.toggle(name, on));
    toggle(last, 'reading-current', false);
    while (last > next) toggle(last--, 'reading-read', false);
    while (last < next) toggle(++last, 'reading-read', true);
    if (next < 0) return;
    index = next;
    position();
    toggle(next, 'reading-current', true);
    if (!scroll) return;
    const rect = words[next].spans[0].getBoundingClientRect(), box = story.getBoundingClientRect();
    if (rect.top < box.top + 6 || rect.bottom > box.bottom - 6) {
      story.scrollTop += rect.top - box.top - Math.max(8, (box.height - rect.height) / 3);
    }
  }
  function freeze() {
    if (timer != null) {
      clearInterval(timer);
      timer = null;
      elapsed += performance.now() - origin;
    }
  }
  function locate(field, value) {
    let low = first, high = words.length;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      if (words[mid][field] <= value) low = mid;
      else high = mid;
    }
    paint(low);
  }
  function follow() {
    if (boundaries || timer != null || first === words.length - 1) return;
    origin = performance.now();
    const duration = words.length * 390 / (Number(state.settings.ttsRate) || .95);
    timer = setInterval(() => {
      const progress = mediaTime ? mediaTime() : words[first].fraction + (elapsed + performance.now() - origin) / duration;
      if (Number.isFinite(progress)) locate('fraction', progress);
    }, 60);
  }
  function reset() {
    freeze();
    paint(-1);
    playing = paused = started = false;
    update();
  }
  function read() {
    if (!bar.isConnected) return;
    if (finished) { index = 0; finished = false; }
    stopSpeech();
    first = index;
    elapsed = 0;
    mediaTime = null;
    boundaries = false;
    playing = true;
    paused = started = false;
    paint(index);
    update();
    SpeechChoice.play(button, text, lang, google ? 'chirp' : 'system', {
      fraction: words[first].fraction,
      wordOffset: words[first].start,
      clock(getTime) { mediaTime = getTime; },
      boundary(offset) {
        if (paused || !started || !Number.isFinite(offset)) return;
        if (offset > 0) { boundaries = true; freeze(); }
        locate('start', words[first].start + offset);
      },
      start(usingGoogle) {
        started = true;
        if (usingGoogle) {
          try { localStorage.setItem(key, 'chirp'); } catch (e) {}
        }
        follow();
      },
      end() {
        freeze();
        paint(words.length - 1);
        finished = true;
        playing = paused = started = false;
        update();
      },
      fallback() { google = false; update(); },
      cancel: reset
    });
  }
  function toggle(force) {
    if (force) { google = true; read(); return; }
    if (playing) {
      freeze();
      if (!started || !SpeechChoice.pause(google)) { stopSpeech(); paint(index); }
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
  function beginSeek() {
    if (dragging) return;
    resumeAfterSeek = playing;
    stopSpeech();
    dragging = true;
    finished = false;
    paused = true;
    paint(index, false);
    update();
  }
  function finishSeek() {
    if (!dragging) return;
    dragging = false;
    if (resumeAfterSeek) read();
  }
  seek.oninput = () => {
    const next = Number(seek.value);
    beginSeek();
    paint(next);
  };
  seek.onchange = finishSeek;
  bindWordSeek(story, words, () => index, beginSeek, paint, finishSeek);
  update();
}

// Контейнер текста пересоздаётся с каждым рассказом, в отличие от самого окна.
function bindWordSeek(story, words, current, begin, paint, finish) {
  const body = story.querySelector('.practice-story-body') || story;
  let drag, frame;
  function start(event, point, pointer) {
    if (drag || !event.target.closest('.reading-current')) return;
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
    drag = {pointer, original:current(), x:point.clientX, y:point.clientY};
    if (pointer !== null) body.setPointerCapture?.(pointer);
    begin();
    body.classList.add('reading-seeking');
  }
  function draw() {
    frame = null;
    if (!drag || !body.isConnected || !body.getClientRects().length) return;
    const box = story.getBoundingClientRect();
    const {x, y} = drag;
    const speed = y < box.top + 26 ? -5 : y > box.bottom - 26 ? 5 : 0;
    const before = story.scrollTop;
    if (speed) story.scrollTop += speed;
    const targetY = Math.max(box.top + 10, Math.min(y, box.bottom - 10));
    let best = Infinity, next = current();
    // В промежутках между словами выбираем ближайший фрагмент на той же строке.
    for (let i = 0; i < words.length; i++) {
      for (const span of words[i].spans) {
        for (const rect of Array.from(span.getClientRects())) {
          const dy = Math.max(0, rect.top - targetY, targetY - rect.bottom);
          const dx = Math.max(0, rect.left - x, x - rect.right);
          const score = dy * (box.width + 1) + dx;
          if (score < best) { best = score; next = i; }
        }
      }
    }
    paint(next, false);
    if (story.scrollTop !== before) frame = requestAnimationFrame(draw);
  }
  function move(point) {
    drag.x = point.clientX;
    drag.y = point.clientY;
    if (frame == null) frame = requestAnimationFrame(draw);
  }
  function end(cancelled) {
    if (!drag) return;
    if (frame != null) {
      cancelAnimationFrame(frame);
      frame = null;
      if (!cancelled) draw();
      if (frame != null) cancelAnimationFrame(frame);
      frame = null;
    }
    if (cancelled) paint(drag.original);
    drag = null;
    body.classList.remove('reading-seeking');
    if (body.isConnected && body.getClientRects().length) finish();
  }
  body.addEventListener('touchstart', event => {
    if (event.touches.length === 1) start(event, event.touches[0], null);
    else end(true);
  }, {passive:false});
  body.addEventListener('touchmove', event => {
    if (drag?.pointer !== null || event.touches.length !== 1) return;
    if (event.cancelable) event.preventDefault();
    move(event.touches[0]);
  }, {passive:false});
  body.addEventListener('touchend', () => { if (drag?.pointer === null) end(false); });
  body.addEventListener('touchcancel', () => { if (drag?.pointer === null) end(true); });
  body.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && event.button === 0) start(event, event, event.pointerId);
  });
  body.addEventListener('pointermove', event => { if (drag?.pointer === event.pointerId) move(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    body.addEventListener(type, event => { if (drag?.pointer === event.pointerId) end(type !== 'pointerup'); });
  }
}
