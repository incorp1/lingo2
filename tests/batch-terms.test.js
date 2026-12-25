const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('ai.js','utf8');

function batchFixture() {
  const ctx=vm.createContext({SYSTEM_PROMPT:'', throwIfAborted(){}, withRetry:fn=>fn({}),
    parsePromptList:x=>[x], randomItem:items=>items[0],
    chatJson(...args){ctx.prompt=args[4];return {items:ctx.items};}});
  vm.runInContext(source.slice(source.indexOf("function batchExamplesPrompt("),source.indexOf("function setLastRateInfo("))+
    source.slice(source.indexOf('function containsExampleTerm('),source.indexOf('window.LCAi = {')),ctx);
  return ctx;
}
const options={key:'test',model:'test',temperature:0.5,topics:'еда',situations:'обед',styles:'диалог',learningLangName:'English'};

test('План-15 09: только целые слова, без потери порядка хороших примеров', async () => {
  const ctx=batchFixture();
  const rows=[['art','The party starts now.'],['he','the'],['hus','huset'],['go on','go online'],['art','art2'],['art','art\u0301'],['c++','ccc'],['art','Art!'],['blåbær','BLA\u030ABÆR.'],['go on','«Go   on!»'],["don't","Don't!"],['well-known','well-known.'],['c++','C++!'],['a.b','(a.b)']];
  const cards=rows.map(([front],i)=>({front,id:String(i)}));
  ctx.items=rows.map(([,example],i)=>({example,id:String(i),exampleTranslation:'перевод'})).reverse();
  const result=await ctx.generateExamplesBatch(cards,options);
  assert.deepEqual(Array.from(result,x=>x.id),cards.slice(7).map(x=>x.id));
});
