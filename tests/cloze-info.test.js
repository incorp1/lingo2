const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/study.js','utf8');

test('План-15 05: для cloze доступна только сохранённая справка', async () => {
  const nodes = {};
  const $ = id => nodes[id] || (nodes[id]={dataset:{},classList:{toggle(){},remove(){},add(){}}});
  const card = {id:1, type:'cloze', front:'old'};
  let starts = 0;
  const ctx = vm.createContext({$, window:{}, state:{settings:{aiMode:'ai',aiKey:'test'}},
    editingCardId:1, getCardById:()=>card, wordInfoModalCard:()=>card, formatWordInfoHTML:String,
    openDialog:modal=>{modal.hidden=false;}, t:String, prepareAiJob:()=>{starts++;return false;}});
  vm.runInContext(source.slice(source.indexOf('function wordInfoAiReady(')),ctx);
  $('#editorModal').hidden=true;
  for (const ai of ['ai','off']) {
    ctx.state.settings.aiMode=ai;
    $('#edType').value='cloze';
    $('#wordInfoModal').hidden=true;
    card.info='';
    ctx.updateEditorInfoBtn();
    assert.ok($('#editorInfoBtn').hidden);
    ctx.openWordInfo(card);
    assert.ok($('#wordInfoModal').hidden);
    card.info='Справка';
    ctx.updateEditorInfoBtn();
    assert.equal($('#editorInfoBtn').hidden,false);
    ctx.openWordInfo(card);
    assert.equal($('#wordInfoContent').innerHTML,card.info);
    assert.equal($('#wordInfoWord').textContent,'');
    assert.ok($('#wordInfoGenerateBtn').hidden && $('#wordInfoRefreshBtn').hidden);
    await ctx.requestWordInfo();
    assert.equal(starts,0);
    assert.equal($('#wordInfoModal').dataset.busy,undefined);
    $('#edType').value='basic';
    ctx.updateEditorInfoBtn();
    assert.equal($('#editorInfoBtn').hidden,false);
  }
  card.type='basic'; card.info=''; ctx.state.settings.aiMode='ai';
  ctx.openWordInfo(card);
  assert.equal($('#wordInfoGenerateBtn').hidden,false);
  assert.equal($('#wordInfoGenerateBtn').disabled,false);
});
