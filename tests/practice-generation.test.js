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
