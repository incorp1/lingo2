const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = name => require('node:fs').readFileSync(`js/${name}.js`, 'utf8');

test('План-15 06: скрытые данные не переходят между типами', async () => {
  const fields = {edType:'cloze',edDeck:'d',edFront:'bank',edBack:'берег',edCloze:'A {{river}} flows.',edExample:'Пример',edHint:''};
  const card = {id:'1',deckId:'d',front:'bank',back:'берег',info:'old',type:'basic',due:123};
  const ctx = vm.createContext({$:id=>({value:fields[id.slice(1)]}),editingCardId:'1',editorGeneratedExample:null,
    getCardById:()=>card,markCardDirty(){},mutateAndFlush:async fn=>{fn(); return false;}});
  for(const [name,start,end] of [['cards','applyEditorFields','openDeckEditor'],['study','stripCloze','cardEnglishTerm'],['decks','browseCardLabel','filterBrowseCards']]) {
    const src=read(name);
    vm.runInContext(src.slice(src.indexOf(`function ${start}(`),src.indexOf(`function ${end}(`)),ctx);
  }
  await ctx.saveCardFromEditor(false);
  assert.deepEqual([card.front,card.back,card.info,card.example,card.due],['','','','Пример',123]);
  assert.equal(fields.edFront,'bank');
  const legacy={...card,front:'bank',back:'берег'};
  assert.equal(ctx.browseCardLabel(legacy),'A river flows.');
  assert.doesNotMatch(ctx.browseSearchText(legacy),/bank|берег/);
  assert.match(ctx.browseSearchText(legacy),/river/);
  fields.edType='basic'; card.info='legacy';
  await ctx.saveCardFromEditor(false);
  assert.deepEqual([card.cloze,card.front,card.info,card.id],['','bank','','1']);
  card.info='keep'; fields.edBack='банк';
  await ctx.saveCardFromEditor(false);
  assert.equal(card.info,'keep');
});
