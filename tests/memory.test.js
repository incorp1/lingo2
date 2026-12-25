const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync('js/memory.js','utf8'), {window});
const {generate,restore} = window.LCMemory;
const input = {word:'relieved',translation:'отлегло'};
const scene = {setup:'Где твой паспорт?',choices:[{label:'В куртке',consequence:'Нашёл!'},{label:'В сумке',consequence:'Он там!'}],phrase:'I am relieved.',translation:'Отлегло.',why:'Тревога прошла.',plot:{goal:'улететь',obstacle:'потерял',resolution:'нашёл',detail:'карман'},test:{cue:'Вернулся кот. Твоя реакция?',answer:'So relieved!'}};
test('Выбор редактором, восстановление ветки и удаление лишних полей',async()=>{
  const calls=[];
  const result=await generate(input,[],[],async (_,data)=>{calls.push(data);return calls.length===1?{candidates:[scene]}:{selectedId:1};});
  assert.equal(calls.length,2);
  const saved=restore({lang:'Russian',saved:{...result.scene,extra:1},branch:0,history:[]});
  assert.equal(saved.saved.phrase,scene.phrase);
  assert.equal(saved.saved.extra,undefined);
  assert.equal(restore({lang:'Russian',saved:{},history:[null]}).saved,undefined);
});
test('Перефразированный дубль, утечка и невалидная ветка не проходят; один повтор',async()=>{
  let calls=0;
  const history=[{plot:scene.plot,setup:scene.setup,cue:scene.test.cue}];
  assert.equal(await generate(input,history,[],async()=>{calls++;return {candidates:[{...scene,setup:'ГДЕ твой паспорт!!!'},{...scene,choices:[]}]};}),null);
  assert.equal(calls,2);
  assert.equal(await generate(input,[],[],async()=>({candidates:[{...scene,setup:'Ты relieved?'}]})),null);
});
test('Отказ редактора передаётся на вторую попытку, затем остановка',async()=>{
  let count=0;
  assert.equal(await generate(input,[],[],async(_,data)=>{
    count++;
    if(count===3) assert.equal(data.rejected[0].reason,'повтор');
    return count%2 ? {candidates:[scene]} : {selectedId:null,rejected:[{id:1,reason:'повтор'}]};
  }),null);
  assert.equal(count,4);
});
test('Уточнение значения без зацикливания, отмена без повторной отправки',async()=>{
  const ask=async()=>({needsSense:['банк','берег']});
  assert.equal((await generate(input,[],[],ask)).senses.length,2);
  assert.equal(await generate({...input,chosenSense:'банк'},[],[],ask),null);
  await assert.rejects(generate(input,[],[],async()=>{throw Error('abort');}),/abort/);
});
