const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = path => require('node:fs').readFileSync(path,'utf8');
const tick = () => new Promise(resolve=>setImmediate(resolve));
const scene = {setup:'На сцене ты забыл слова.',choices:[{label:'Взглянуть в зал',consequence:'Зал подпевает.'},{label:'Замолчать',consequence:'Друг подсказывает.'}],phrase:'I am relieved.',translation:'Отлегло.',why:'Страх прошёл.',plot:{goal:'выступление',obstacle:'память',resolution:'помощь',detail:'голос'},test:{cue:'Врач сообщил хорошие новости. Твоя реакция?',answer:'So relieved!'}};
async function fixture(t) {
  const {Window} = await import('happy-dom');
  const win = new Window({width:375,height:667});
  t.after(()=>win.happyDOM.close());
  const document = win.document;
  document.body.innerHTML = read('index.html').match(/<div class="modal" id="memoryModal"[\s\S]*?(?=<div class="modal" id="wordInfoModal")/)[0];
  document.body.dataset.view='study';
  const card = {id:'a',front:'relieved',back:'отлегло',deckId:'d',reps:2,type:'basic'};
  const cards = [card];
  const asks=[];
  const $ = s=>document.querySelector(s);
  const modal = $('#memoryModal');
  const window = {LCAi:{chatJson:async(provider,model,key,system,json)=>{
    asks.push(JSON.parse(json));
    return asks.length===1 ? {candidates:[scene]} : {selectedId:1,rejected:[]};
  }}};
  const ctx = vm.createContext({document,window,$,DOMException,setInterval,clearInterval,AI_TIMEOUT_MS:25000,activeDialog:null,gradeSaving:false,
    state:{settings:{aiProvider:'google',aiModel:'selected'}},session:{revealed:true,currentId:card.id},
    t:key=>key,stopSpeech(){},getCardById:()=>card,activeCards:()=>cards,hasActiveAiJob:()=>false,
    currentLanguageGeneration:()=>0,isLanguageGenerationCurrent:()=>true,wordInfoAiReady:()=>true,
    learningLangName:()=> 'English',aiTargetLangName:()=> 'Russian',
    openDialog:()=>{modal.hidden=false;ctx.activeDialog=modal;},closeDialog:()=>{window.MemoryDialog.closed();modal.hidden=true;ctx.activeDialog=null;},
    startAiJob:async()=>({controller:new AbortController()}),isCurrentAiJob:()=>true,finishAiJob(){},cancelAiJobsForContext(){},
    mutateAndFlush:async fn=>{fn();return true;},markCardDirty(){},renderStudy(){},invalidateStudyStage(){},toast(){} });
  for (const path of ['js/memory.js','js/memory-dialog.js','backup.js']) vm.runInContext(read(path),ctx);
  const click = async text=>{const el=[...document.querySelectorAll('#memoryBody button')].find(b=>b.textContent===text);assert.ok(el,text);el.click();await tick();};
  return {ctx,window,card,cards,modal,click,asks};
}
test('Две генерации, выбор без сети, полная копия и отложенная проверка без изменения reps',async t=>{
  const {ctx,window,card,cards,modal,click,asks} = await fixture(t);
  window.MemoryDialog.open(card);await tick();
  assert.equal(asks.length,2);
  assert.ok(!modal.textContent.includes(scene.phrase));
  await click('Замолчать');
  assert.ok(modal.textContent.includes(scene.choices[1].consequence));
  await click('memory.keep');
  assert.equal(card.memory.branch,1);
  const exported=window.LCBackup.buildFullExport({state:{cards,decks:[{id:'d',name:'A'}],settings:{}}},{includeSecrets:false});
  const imported=window.LCBackup.parse(exported);
  assert.equal(imported.state.cards[0].memory.saved.phrase,scene.phrase);
  ctx.session.currentId='e';
  for (const id of ['b','c','d']) {
    cards.push({id,lastReview:card.memory.dueFrom+1});
    window.MemoryDialog.afterGrade();
    assert.equal(modal.hidden,id!=='d');
  }
  assert.ok(!modal.textContent.includes(scene.test.answer));
  await click('memory.hint');assert.ok(modal.textContent.includes(scene.setup));
  await click('memory.compare');assert.ok(modal.textContent.includes(scene.test.answer));
  await click('memory.done');assert.equal(card.memory.dueFrom,0);
  assert.equal(asks.length,2);assert.equal(card.reps,2);
});
test('Сцены: ожидание в очереди, тайм-аут, повтор только шага проверки',async t=>{
  const {window,card,modal}=await fixture(t);
  let n=0, release;
  window.LCAi.chatJson=async (provider,model,key,system,json,temp,options)=>{
    n++;
    if (n===1) {
      options.onWait(1000);
      await new Promise(resolve=>{release=resolve;});
      options.onSend();
      return {candidates:[scene]};
    }
    if (n===2) throw Object.assign(Error(),{name:'TimeoutError'});
    return {selectedId:1};
  };
  window.MemoryDialog.open(card);await tick();
  const queued=modal.textContent;
  release();await tick();
  assert.match(queued,/memory.queue/);assert.match(queued,/0:00/);
  assert.equal(n,3);assert.ok(modal.textContent.includes(scene.setup));
  assert.equal(modal.querySelector('.memory-clock'),null);
});
test('Сцены: различаем сбои, не повторяем отказ доступа, не выводим ответ сервера',async t=>{
  const {ctx,window,card,modal}=await fixture(t);
  for (const [code,key,tries] of [[403,'access',1],[429,'limit',1],[503,'server',2],[0,'format',2]]) {
    let count=0;
    window.LCAi.chatJson=async()=>{count++;if(!code)return {};throw Object.assign(Error('private data'),{status:code});};
    window.MemoryDialog.open(card);await tick();
    assert.equal(count,tries);assert.ok(modal.textContent.includes('memory.'+key));
    assert.doesNotMatch(modal.textContent,/private data/);ctx.closeDialog();
  }
});
test('Gemini: объединяет текстовые части ответа',async()=>{
  const window={};
  const parts=[{thought:true,text:'ignored'},{text:'{"selected'},{text:'Id":1}'}];
  const context=vm.createContext({window,AbortController,DOMException,setTimeout,clearTimeout,fetch:async()=>({ok:true,headers:new Headers(),json:async()=>({candidates:[{content:{parts}}]})})});
  vm.runInContext(read('ai.js'),context);
  const result=await window.LCAi.chatJson('google','model','test','system','data',1,{scene:true});
  assert.equal(result.selectedId,1);
});
test('Закрытие до ответа не сохраняет и не показывает устаревшую сцену',async t=>{
  const {ctx,window,card,modal} = await fixture(t);
  let finish;
  window.LCAi.chatJson=()=>new Promise(resolve=>{finish=resolve;});
  window.MemoryDialog.open(card);await tick();ctx.closeDialog();
  finish({candidates:[scene]});await tick();
  assert.equal(card.memory,undefined);assert.equal(modal.hidden,true);
});
