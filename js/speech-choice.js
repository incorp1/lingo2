/* Локальный выбор движка не меняет общие настройки карточек. */
window.SpeechChoice = (() => {
  let menu, anchor, cancelPlayback;
  const speaker = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>';
  function close() {
    anchor?.setAttribute('aria-expanded', 'false');
    menu?.remove();
    anchor = menu = null;
  }
  function reset() {
    close();
    silence();
    const cancel = cancelPlayback;
    cancelPlayback = null;
    cancel?.();
  }
  let flight, sourceButton, selectionRequest = 0;
  function mark(button, google) {
    if (!button) return;
    button.classList.toggle('chirp-tag', Boolean(google));
  }
  async function markSelection(word, lang) {
    const button = document.getElementById('selectionSpeakBtn');
    const request = ++selectionRequest;
    mark(button, false);
    if (!button || !window.LCChirp) return;
    try {
      const hit = await LCChirp.cachedSpeech(speechText(word), lang);
      if (request === selectionRequest) mark(button, hit);
    } catch (e) { /* Без IndexedDB тап использует системный голос. */ }
  }
  function silence() {
    flight?.remove();
    flight = sourceButton = null;
  }
  function positionFlight() {
    if (!flight) return;
    const rect = sourceButton.getBoundingClientRect();
    flight.hidden = !rect.width || flight.dataset.paused === "true";
    flight.style.left = (rect.left + rect.width / 2 - 7) + 'px';
    flight.style.top = Math.max(20, rect.top + 1) + 'px';
  }
  document.addEventListener('scroll', positionFlight, true);
  window.addEventListener('resize', positionFlight);
  function indicate(button, google) {
    silence();
    if (!button?.isConnected) return;
    sourceButton = button;
    flight = document.createElement('span');
    flight.className = 'speech-flight';
    flight.setAttribute('role', 'status');
    flight.setAttribute('aria-label', google ? 'Google Chirp 3 HD' : t('chirp.system'));
    flight.innerHTML = google ? '<b aria-hidden="true">AI</b>' : speaker;
    positionFlight();
    document.body.appendChild(flight);
  }
  function show(button, action, keyboard) {
    close();
    anchor = button;
    button.setAttribute('aria-expanded', 'true');
    menu = document.createElement('button');
    menu.className = 'speech-choice';
    menu.type = 'button';
    menu.innerHTML = '<b aria-hidden="true">AI</b>';
    menu.append(button.dataset.speechLabel || 'Google Chirp 3 HD');
    menu.onclick = event => {
      event.stopPropagation();
      close();
      if (button.isConnected && button.getClientRects().length) action(true);
    };
    document.body.appendChild(menu);
    const rect = button.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, rect.left + (rect.width - menu.offsetWidth) / 2))}px`;
    menu.style.top = `${rect.top > menu.offsetHeight + 12 ? rect.top - menu.offsetHeight - 6 : rect.bottom + 6}px`;
    if (keyboard) menu.focus({preventScroll:true});
  }
  function outside(event) {
    if (menu && !menu.contains(event.target) && !anchor.contains(event.target)) close();
  }
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('click', outside, true);
  document.addEventListener('scroll', close, true);
  window.addEventListener('resize', close);
  window.addEventListener('keydown', event => {
    if (!menu) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      anchor.focus({preventScroll:true});
      close();
    } else if (event.key === 'Tab') close();
  }, true);
  function bind(button, action, {label, hint} = {}) {
    let timer, origin, held = false;
    button.classList.add('speech-trigger');
    button.setAttribute('aria-expanded', 'false');
    button.title = hint || t('speech.hold');
    if (label) button.dataset.speechLabel = label;
    const end = () => { clearTimeout(timer); origin = null; };
    function start(point) {
      end();
      held = false;
      origin = point;
      timer = setTimeout(() => {
        if (!button.isConnected || !button.getClientRects().length) return;
        held = true;
        show(button, action, false);
      }, 480);
    }
    function move(point) {
      if (origin && Math.hypot(point.clientX - origin.clientX, point.clientY - origin.clientY) > 10) end();
    }
    button.addEventListener('touchstart', e => e.touches.length === 1 ? start(e.touches[0]) : end(), {passive:true});
    button.addEventListener('touchmove', e => move(e.touches[0]), {passive:true});
    button.addEventListener('touchend', e => { end(); if (held && e.cancelable) e.preventDefault(); }, {passive:false});
    button.addEventListener('touchcancel', end);
    button.onpointerdown = e => { if (e.pointerType !== 'touch' && !e.button) start(e); };
    button.onpointermove = e => { if (e.pointerType !== 'touch') move(e); };
    button.onpointerleave = button.onpointerup = button.onpointercancel = e => { if (e.pointerType !== 'touch') end(); };
    button.oncontextmenu = e => { e.preventDefault(); end(); held = true; show(button, action, false); };
    button.onkeydown = e => {
      if (e.key !== 'ArrowDown' && e.key !== 'ContextMenu') return;
      e.preventDefault();
      show(button, action, true);
    };
    button.onclick = e => {
      e.stopPropagation();
      if (!held || !e.detail) { close(); action(false); }
      held = false;
    };
  }
  async function play(button, text, lang, mode, hooks = {}) {
    stopSpeech();
    const generation = speechGeneration;
    cancelPlayback = hooks.cancel;
    const live = () => generation === speechGeneration;
    const started = google => {
      if (!live()) return;
      if (button.id === 'selectionSpeakBtn' && document.getElementById('selectionPopoverWord')?.textContent.trim() === text.trim()) {
        selectionRequest++;
        mark(button, google);
      }
      indicate(button, google);
      hooks.start?.(google);
    };
    const finish = () => {
      if (!live()) return;
      silence();
      cancelPlayback = null;
      hooks.end?.();
    };
    const failed = () => { if (live()) { stopSpeech(); toast(t('speech.failed'), {error:true}); } };
    let phrase = speechText(text);
    if (mode !== 'system') {
      speechLoading(true);
      try {
        await playChirp(phrase, lang, null, generation, mode === 'refresh', {cachedOnly:mode === 'cached', end:finish, error:failed, clock:hooks.clock, fraction:hooks.fraction, audioPosition:hooks.audioPosition});
        started(true);
        return;
      } catch (error) {
        if (!live()) return;
        releaseCardAudio();
        if (mode === 'chirp' || mode === 'refresh') {
          const reason = ['chirp.minute','chirp.limit','chirp.empty','chirp.storage'].includes(error.message) ? error.message : 'chirp.error';
          toast(t(reason), {error:true});
          if (mode === 'refresh') return;
          hooks.fallback?.();
        }
      } finally { if (live()) speechLoading(false); }
    }
    if (hooks.wordOffset) phrase = phrase.slice(hooks.wordOffset);
    if (live()) speakSystem(phrase, null, lang, generation, {start:() => started(false), end:finish, error:failed, boundary:hooks.boundary});
  }
  function pause(google) {
    try {
      if (!google) window.speechSynthesis.pause();
      else if (speechSource) return false;
      else cardPlayer.pause();
      if (flight) { flight.dataset.paused = 'true'; flight.hidden = true; }
      return true;
    } catch (e) { return false; }
  }
  function resume(google) {
    try {
      if (flight) { delete flight.dataset.paused; positionFlight(); }
      if (!google) window.speechSynthesis.resume();
      else {
        const generation = speechGeneration;
        cardPlayer.play().catch(() => {
          if (generation === speechGeneration) { stopSpeech(); toast(t('speech.failed'), {error:true}); }
        });
      }
      return true;
    } catch (e) { return false; }
  }
  return { bind, play, reset, speaker, pause, resume, mark, markSelection, indicate, silence };
})();
