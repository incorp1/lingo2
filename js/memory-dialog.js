/* Диалог не оценивает карточку и не двигает учебную очередь. */
window.MemoryDialog = (() => {
  let current = null;
  const modal = () => $('#memoryModal');
  const body = () => $('#memoryBody');
  const label = key => t(`memory.${key}`);
  function reset(title) {
    $('#memoryTitle').textContent = label(title);
    body().replaceChildren();
    body().scrollTop = 0;
    if (!modal().hidden) $('#memoryClose').focus({preventScroll:true});
  }
  function line(value,kind='') {
    const el = document.createElement('p');
    el.className = `memory-line ${kind}`;
    el.textContent = value;
    body().append(el);
    return el;
  }
  function button(value,action,style='') {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `btn ${style}`;
    el.textContent = value;
    el.onclick = () => { if (current && !current.busy && body().contains(el)) action(); };
    body().append(el);
    return el;
  }
  function closed() {
    if (!current) return;
    current.stopTimer?.();
    if (current.job) cancelAiJobsForContext(current.job.contextId);
    current = null;
    stopSpeech();
  }
  function close() { closeDialog(modal()); }
  function present(card) {
    stopSpeech();
    current = {id:card.id,front:card.front,back:card.back,generation:currentLanguageGeneration(),lang:aiTargetLangName()};
    openDialog(modal(),$('#memoryClose'));
  }
  function live(ctx) {
    const card = getCardById(ctx.id);
    return current === ctx && !modal().hidden && isLanguageGenerationCurrent(ctx.generation) && card &&
      card.front === ctx.front && card.back === ctx.back && card.type !== 'cloze' && ctx.lang === aiTargetLangName();
  }
  async function store(ctx,memory) {
    if (!live(ctx)) return false;
    ctx.busy = true;
    const saved = await mutateAndFlush(() => {
      const card = getCardById(ctx.id);
      card.memory = memory;
      markCardDirty(card);
    });
    ctx.busy = false;
    if (!live(ctx)) return false;
    if (!saved) { close(); toast(t('toast.saveFailed'),{error:true}); }
    return saved;
  }
  function phrase(value) {
    const el = button(value,() => speak(value,{lang:learningSpeechLocale()}),'memory-phrase');
    el.setAttribute('aria-label',`${t('study.pronounce')}: ${value}`);
  }
  function alternatives() {
    if (wordInfoAiReady()) button(label('another'),() => create(),'ghost');
  }
  function reveal(scene,branch,saved=false) {
    reset('title');
    if (saved) line(scene.setup,'memory-note');
    line(scene.choices[branch].consequence,'memory-story');
    phrase(scene.phrase);
    line(scene.translation);
    line(scene.why,'memory-note');
    if (!saved) button(label('keep'),async()=>{
      const ctx = current;
      const memory = getCardById(ctx.id).memory;
      if (await store(ctx,{...memory,saved:scene,branch,dueFrom:Date.now()})) {
        close();
        skipped.delete(ctx.id);
        invalidateStudyStage();
        renderStudy();
        toast(label('later'));
      }
    },'primary');
    else button(label('check'),() => check(getCardById(current.id).memory),'primary');
    alternatives();
  }
  function check(memory) {
    const scene = memory.saved;
    reset('check');
    line(scene.test.cue,'memory-story');
    line(label('say'),'memory-note');
    button(label('compare'),()=>{
      reset('compare');
      line(scene.test.cue);
      phrase(scene.test.answer);
      button(label('done'),async()=>{
        if (!memory.dueFrom || await store(current,{...memory,dueFrom:0})) close();
      },'primary');
      button(label('recall'),()=>reveal(scene,memory.branch,true),'ghost');
    },'primary');
    const hint = button(label('hint'),()=>{hint.remove();line(scene.setup,'memory-note');},'ghost');
  }
  function problem(error) {
    const code = Number(error?.status);
    if (code === 429) return 'limit';
    if (code === 401 || code === 403 || (code === 400 && /API_KEY_INVALID|API key not valid/i.test(error.message))) return 'access';
    if (code === 404 || code === 400) return 'model';
    if (error?.name === 'SceneBlocked') return 'blocked';
    if (error?.name === 'TimeoutError' || code === 408 || code === 504) return 'timeout';
    if (code >= 500) return 'server';
    if (error?.name === 'SyntaxError' || /Malformed AI JSON/.test(error?.message)) return 'format';
    if (error?.name === 'TypeError' && /network|fetch|load failed|internet/i.test(error.message)) return 'network';
    return 'failed';
  }
  function waiting(ctx) {
    const status = line(label('writing'),'memory-wait');
    status.setAttribute('role','status');
    const clock = line('0:00','memory-clock');
    clock.setAttribute('aria-hidden','true');
    clock.setAttribute('aria-live','off');
    const start = Date.now();
    const timer = setInterval(()=>{
      const seconds = Math.floor((Date.now()-start)/1000);
      clock.textContent = `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
    },1000);
    ctx.stopTimer = () => clearInterval(timer);
    return key => { if (status.isConnected) status.textContent = label(key); };
  }
  function failure(key,code) {
    reset('title');
    line(label(key));
    if (Number.isInteger(code) && code >= 400 && code <= 599) line(`HTTP ${code}`,'memory-note');
    if (key !== 'empty') button(label('retry'),()=>create(current.sense),'primary');
    button(t('study.info.button'),()=>{
      const card = getCardById(current.id);
      close();
      if (card) openWordInfo(card);
    },'ghost');
  }
  async function create(chosenSense='') {
    const ctx = current;
    if (!live(ctx) || ctx.busy) return;
    ctx.busy = true;
    ctx.sense = chosenSense;
    stopSpeech();
    reset('title');
    const status = waiting(ctx);
    let retried = false;
    const job = await startAiJob('memory',`memory:${ctx.id}`);
    ctx.job = job;
    if (!job || !live(ctx)) {
      if (job) finishAiJob(job);
      if (current === ctx) close();
      return;
    }
    try {
      const card = getCardById(ctx.id);
      const own = card.memory?.history || [];
      const others = activeCards().filter(c => c.id !== ctx.id && c.memory).flatMap(c=>c.memory.history).sort((a,b)=>a.at-b.at);
      const {aiProvider,aiModel,aiKey} = state.settings;
      const api = window.LCAi;
      const result = await window.LCMemory.generate({word:ctx.front,translation:ctx.back,chosenSense,
        example:card.exampleSentence || card.example || '',learningLanguage:learningLangName(),explanationLanguage:ctx.lang,
        level:$('#practiceLevel')?.value || 'auto'},own,others,async (system,data,temp)=>{
          const phase = data.candidates ? 'checking' : 'writing';
          const signal = job.controller.signal;
          const send = async retry => {
            if (!live(ctx) || !isCurrentAiJob(job)) throw new DOMException('stale','AbortError');
            const showPhase = () => status(retry ? 'retrying' : phase);
            showPhase();
            const response = await api.chatJson(aiProvider,aiModel || api.PROVIDER_DEFAULTS[aiProvider].model,aiKey,system,JSON.stringify(data),temp,
              {signal,scene:true,timeoutMs:Math.max(AI_TIMEOUT_MS,45000),onWait:()=>status('queue'),onSend:showPhase});
            const valid = data.candidates ? (response?.selectedId === null || Number.isInteger(response?.selectedId))
              : (Array.isArray(response?.candidates) || Array.isArray(response?.needsSense));
            if (!valid) throw new SyntaxError('Invalid scene response');
            return response;
          };
          try { return await send(false); }
          catch (error) {
            if (retried || signal.aborted || window.navigator?.onLine === false || !['server','timeout','network','format'].includes(problem(error))) throw error;
            retried = true;
            return send(true);
          }
        });
      if (!live(ctx) || !isCurrentAiJob(job)) return;
      if (!result) return failure('empty');
      if (result.senses) {
        reset('sense');
        line(ctx.front,'memory-story');
        result.senses.forEach(s=>button(s,()=>create(s)));
        return;
      }
      const {scene} = result;
      const entry = {plot:scene.plot,setup:scene.setup,cue:scene.test.cue,sense:chosenSense,at:Date.now()};
      const old = card.memory?.lang === ctx.lang ? card.memory : {};
      if (!await store(ctx,{...old,lang:ctx.lang,history:[...own,entry]}) || !isCurrentAiJob(job)) return;
      reset('title');
      line(scene.setup,'memory-story');
      scene.choices.forEach((choice,i)=>button(choice.label,()=>reveal(scene,i),'memory-choice'));
      alternatives();
    } catch (error) {
      if (live(ctx) && isCurrentAiJob(job)) failure(problem(error),error?.status);
    } finally {
      ctx.stopTimer?.();
      ctx.busy = false;
      ctx.job = null;
      if (current === ctx && (!live(ctx) || !isCurrentAiJob(job))) close();
      finishAiJob(job);
    }
  }
  function open(card) {
    if (activeDialog || gradeSaving || !session?.revealed || session.currentId !== card.id) return;
    present(card);
    if (card.memory?.saved && card.memory.lang === current.lang) reveal(card.memory.saved,card.memory.branch,true);
    else if (wordInfoAiReady()) create();
    else {reset('title');line(t('examples.aiRequired'));}
  }
  function afterGrade() {
    if (activeDialog || current || hasActiveAiJob() || document.body.dataset.view !== 'study') return;
    const cards = activeCards(session?.deckId || null);
    const due = cards.filter(c => c.memory?.dueFrom && !skipped.has(c.id) && c.memory.saved && c.state !== 'suspended' && c.id !== session?.currentId && c.memory.lang === aiTargetLangName()).sort((a,b)=>a.memory.dueFrom-b.memory.dueFrom)[0];
    if (!due || cards.filter(c=>c.id !== due.id && c.lastReview > due.memory.dueFrom).length < 3) return;
    if (skipped.has(due.id)) return;
    skipped.add(due.id);
    present(due);
    check(due.memory);
  }
  const skipped = new Set();
  return {open,closed,afterGrade};
})();
