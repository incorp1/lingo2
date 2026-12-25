const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync('js/ai-practice.js','utf8');
const stepSource = src.slice(src.indexOf('function practiceShowStep('),src.indexOf('function closePractice('));

function fixture() {
  const nodes = {};
  const $ = id => nodes[id] ||= {scrollTop:150};
  const ctx = vm.createContext({$,practiceState:{},clearPracticeCheckStatus(){},cancelPracticeCheck(){},persistPracticeDraft(){}});
  vm.runInContext(stepSource,ctx);
  return ctx;
}

test('UI-04: при смене шага сбрасываются обе оболочки, не список истории', () => {
  const ctx = fixture();
  const containers = ['.practice-body','.practice-panel'].map(ctx.$);
  for(const step of ['run','result','run','setup']) {
    containers.forEach(el=>{el.scrollTop=340;});
    ctx.practiceShowStep(step);
    assert.deepEqual(containers.map(el=>el.scrollTop),[0,0]);
    assert.equal(ctx.$('#practiceHistoryList').scrollTop,150);
  }
});

test("UI-05: фокус выбирается по пригодности черновика", () => {
  const ctx = fixture();
  Object.assign(ctx, {state:{settings:{aiMode:"ai",aiKey:"test"}},restorePracticeDraft:()=>true,
    practiceDeckId:()=>1,syncPracticeFormFromState(){},applyI18NSafe(){},renderPracticeHistory(){},
    renderPracticeStory(){}, restorePracticeAnswers(){},renderPracticeFeedback(){},updatePracticeCounts(){},
    openDialog(modal,target){ctx.focus=target;}});
  vm.runInContext(src.slice(src.indexOf("function openPractice()"),src.indexOf("function syncPracticeFormFromState(")),ctx);
  for(const step of ["setup","run","result"]) {
    for(const payload of [null,{text:"abc",questions:[]}]) {
      ctx.practiceState = {step,payload,feedback:{}};
      ctx.openPractice();
      const reading = payload && step !== "setup";
      assert.equal(ctx.focus,ctx.$(reading ? "#practiceModal .modal-head [data-close]" : "#practiceDays"));
      assert.equal(ctx.$("#practiceSetup").hidden,!!reading);
    }
  }
});
