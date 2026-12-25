const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync('js/ai-practice.js','utf8');
test('План-15 11: комментарий без оценки не означает ошибку', () => {
  const node={querySelector:()=>null};
  const ctx=vm.createContext({$:()=>node, t:String, escape:String, persistPracticeDraft(){}, practiceState:{payload:{questions:[{q:'?'}]},answers:['a']}});
  vm.runInContext(src.slice(src.indexOf('function normalizePracticeGrammar('),src.indexOf('function showPracticeFeedback('))+
    src.slice(src.indexOf('function renderPracticeFeedback('),src.indexOf('function practiceBack(')),ctx);
  for(const grammar of [undefined,{}, {note:' '},{verdict:'unknown'}, {note:'Ошибок нет'}, {verdict:'unknown',note:'Ошибок нет'}, ...['correct','partial','incorrect'].map(verdict=>({verdict}))]) {
    const result=ctx.normalizePracticeResult({items:[{verdict:'correct',grammar}]});
    ctx.renderPracticeFeedback(result);
    ctx.renderPracticeFeedback(JSON.parse(JSON.stringify(ctx.practiceState.feedback)));
    assert.match(node.innerHTML,/1\/1/);
    if(grammar?.verdict && grammar.verdict!=='unknown') assert.ok(node.innerHTML.includes('practice.grammar.'+grammar.verdict));
    else {
      assert.doesNotMatch(node.innerHTML,/practice\.grammar\./);
      if(grammar?.note?.trim()) assert.match(node.innerHTML,/Ошибок нет/);
      else assert.doesNotMatch(node.innerHTML,/practice-fb-grammar/);
    }
  }
  assert.throws(()=>ctx.normalizePracticeResult({items:[{verdict:'unknown'}]}));
});
