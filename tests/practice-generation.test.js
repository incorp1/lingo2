const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/ai-practice.js','utf8');

function practiceFixture() {
  const nodes = {};
  const $ = id => nodes[id] || (nodes[id]={hidden:false,classList:{add(){},remove(){}}});
  const ctx = vm.createContext({$, state:{settings:{aiMode:'ai',aiKey:'test'}}, practiceState:{},
    prepareAiJob:()=>true, practiceDeckId:()=>1, practiceChosenCards:()=>[{front:'hus'}], sampleRandom:x=>x,
    activeLearningLanguageCode:()=>ctx.code, currentLanguageGeneration:()=>1, learningLangName:()=>ctx.code==='nb'?'Norwegian Bokmål':'English',
    uid:()=>1, startAiJob:()=>({controller:new AbortController()}), practiceContextId:()=>`practice:${ctx.practiceState.id}`,
    t:String, AI_TIMEOUT_MS:1000, isCurrentAiJob:()=>true, ownsAiJob:()=>true, finishAiJob(){},
    isLanguageGenerationCurrent:()=>true, practiceTemperatureSetting:()=>0.5, isAbortError:()=>false, toast(){}, shortErr:String,
    window:{LCAi:{}}, code:'nb'});
  vm.runInContext(source.slice(source.indexOf('const PRACTICE_LEVELS'),source.indexOf('function bumpPracticeRevision('))+
    source.slice(source.indexOf('async function practiceGenerate('),source.indexOf('function renderPracticeRun(')),ctx);
  vm.runInContext(source.slice(source.indexOf('function clonePracticePayload('),source.indexOf('function sampleRandom(')),ctx);
  return ctx;
}

test('План-15 07: язык B1 и остальных уровней не зависит от интерфейса', async () => {
  const ctx=practiceFixture();
  for(const code of ['en','nb']) for(const ui of ['ru','uk','en']) for(const format of ['story','dialogue','article']) {
    for(const level of ['auto','A1','A2','B1','B2','C1']) {
      ctx.code=code;
      ctx.state.settings.language=ui;
      ctx.$('#practiceLevel').value=level;
      ctx.$('#practiceFormat').value=format;
      let prompt;
      ctx.window.LCAi.chatJson=async (...args)=>{prompt=args[4];ctx.code=code==='en'?'nb':'en';return {};};
      await ctx.practiceGenerate();
      assert.ok(prompt.includes(`must be written in ${code==='nb'?'Norwegian Bokmål':'English'}`));
      if(code==='nb') assert.doesNotMatch(prompt,/English/i);
      if(level==='B1') assert.match(prompt,/CEFR B1/);
      assert.equal(ctx.practiceState.payload,undefined);
      assert.notEqual(ctx.$('#practiceSetupStatus').className,'ai-status error');
    }
  }
});

test('План-15 12: отклонить повреждённые ответы до смены черновика', async () => {
  const ctx = practiceFixture();
  const history = [];
  ctx.addPracticeHistory = entry => history.push(entry);
  ctx.renderPracticeRun = () => {ctx.rendered = true;};
  const old = {text:'old'};
  Object.assign(ctx.practiceState,{payload:old,id:'old'});
  const valid = {story:' OK ',questions:['A',{q:'B',hint:{}},{question:'C'}],title:[]};
  for (const bad of [{},[],42,' ',null]) {
    for (const data of [{...valid,story:bad},{...valid,questions:[{q:bad},'B','C']},{...valid,questions:['A','B']}]) {
      ctx.window.LCAi.chatJson=async()=>data;
      await ctx.practiceGenerate();
      assert.equal(ctx.practiceState.id,'old');
      assert.equal(ctx.practiceState.payload,old);
      assert.equal(history.length,0);
      assert.equal(ctx.$('#practiceSetupStatus').className,'ai-status error');
      assert.equal(ctx.$('#practiceStartBtn').textContent,'practice.start');
    }
  }
  ctx.window.LCAi.chatJson=async()=>valid;
  await ctx.practiceGenerate();
  assert.equal(history.length,1);
  assert.ok(ctx.rendered);
  assert.equal(ctx.practiceState.payload.text,'OK');
  assert.equal(ctx.practiceState.payload.questions[1].hint,'');
  assert.equal(ctx.generatedPracticePayload({...valid,text:'text'}).text,'text');
  assert.equal(ctx.normalizePracticePayload(old).text,'old');
});

test('План-15 14: отмена очищает только собственное ожидание', async () => {
  const ui = require('node:fs').readFileSync('js/ui.js','utf8');
  for (const order of ['before','during','after','language','history']) {
    const ctx = practiceFixture();
    const history = [], loading = new Set();
    let serial = 0;
    Object.assign(ctx, {AbortController, DOMException, uid:()=>++serial,
      cancelPracticeCheck(){}, clearPracticeCheckStatus(){}, persistPracticeDraft(){},
      closeDialog:n=>{n.hidden=true;}, openDialog:n=>{n.hidden=false;},
      restorePracticeDraft:()=>false, updatePracticeCounts(){}, renderPracticeHistory(){},
      applyI18NSafe(){}, renderPracticeRun(){}, addPracticeHistory:x=>history.push(x)});
    vm.runInContext('let activeAiJob = null;'+ui.slice(ui.indexOf('async function startAiJob('),ui.indexOf('async function runAbortableWorkerPool('))+
      source.slice(source.indexOf('function openPractice()'),source.indexOf('function syncPracticeFormFromState('))+
      source.slice(source.indexOf('function practiceShowStep('),source.indexOf('async function practiceGenerate(')),ctx);
    const btn = ctx.$('#practiceStartBtn'), st = ctx.$('#practiceSetupStatus');
    btn.classList = {add:x=>loading.add(x),remove:x=>loading.delete(x)};
    function check(busy) {
      assert.equal(st.hidden,!busy);
      assert.equal(st.textContent,busy?'practice.generating':'');
      assert.equal(loading.has('loading'),busy);
      assert.equal(btn.textContent,busy?'practice.generating':'practice.start');
      assert.ok(!btn.disabled && !btn.hidden);
    }
    async function begin(story) {
      let finish;
      ctx.window.LCAi.chatJson=()=>new Promise(resolve=>{finish=()=>resolve({story,questions:['a','b','c']});});
      const done=ctx.practiceGenerate();
      await new Promise(resolve=>setImmediate(resolve));
      check(true);
      return async()=>{finish(); await done;};
    }
    ctx.openPractice();
    const a=await begin('A');
    ctx.cancelAiJobsForContext('editor:other');
    check(true);
    if(order==='language') ctx.cancelLanguageAiJobs();
    else if (order === "history") {
      ctx.activePracticeHistory = () => [{id:"H", text:"Old", questions:[]}];
      ctx.practiceHistoryLanguageOf = () => "nb";
      vm.runInContext(source.slice(source.indexOf("function openPracticeFromHistory("), source.indexOf("function uiLocale(")),ctx);
      const signal = vm.runInContext("activeAiJob.controller.signal",ctx);
      ctx.openPracticeFromHistory("missing");
      assert.equal(signal.aborted,false);
      ctx.openPracticeFromHistory("H");
      assert.equal(signal.aborted,true);
      assert.equal(ctx.practiceState.payload.text,"Old");
      assert.equal(ctx.$("#practiceCheckBtn").hidden,true);
      ctx.closePractice();
    }
    else ctx.closePractice();
    if(order==='before') await a();
    ctx.openPractice();
    check(false);
    const b=await begin('B');
    if(order==='during'){await a(); check(true);}
    await b();
    check(false);
    if(order==='after'||order==='language'||order==='history') await a();
    check(false);
    assert.deepEqual(history.map(x=>x.payload.text),['B']);
    ctx.window.LCAi.chatJson=async()=>{throw new Error('offline');};
    await ctx.practiceGenerate();
    assert.equal(st.hidden,false);
    assert.match(st.textContent,/offline/);
    assert.equal(loading.size,0);
  }
});
