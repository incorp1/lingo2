const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = name => require('node:fs').readFileSync(`js/${name}.js`, 'utf8');

function editor() {
  const fields = { '#edDeck':{value:'d'}, '#edType':{value:'cloze'}, '#edCloze':{value:'', focus(){this.focused=true;}} };
  const ctx = vm.createContext({$:id => fields[id] || (fields[id]={value:''}), editorGeneratedExample:null,
    editingCardId:null, escape:String, t:String, toast:key => {ctx.message=key;}, writes:0,
    mutateAndFlush:async () => {ctx.writes++; return false;}});
  const study = read('study');
  vm.runInContext(study.slice(study.indexOf('function stripCloze('), study.indexOf('function cardEnglishTerm(')),ctx);
  const cards = read('cards');
  vm.runInContext(cards.slice(cards.indexOf('function applyEditorFields('), cards.indexOf('function openDeckEditor(')),ctx);
  return ctx;
}

test('План-15 04: недопустимый пропуск сохраняет черновик, не вызывает запись', async () => {
  for (const editing of [null,'old']) for (const stay of [true,false]) {
    for (const value of ['','I work','I {{}}','{{  }}','{{x','x}}','{{a {{b}}}}','{{ok}} {{','{{ok}} {{ }}']) {
      const ctx = editor();
      ctx.editingCardId = editing;
      const input = ctx.$('#edCloze');
      input.value = value;
      await ctx.saveCardFromEditor(stay);
      assert.equal(ctx.writes,0);
      assert.equal(ctx.message,'toast.clozeRequired');
      assert.ok(input.focused);
      assert.equal(input.value,value);
    }
  }
});

test('План-15 04: показ, сохранение и речь распознают одинаковые фрагменты', async () => {
  for (const value of ['{{work}}','{{два слова}} {{blåbær}}','A {{line\nbreak}}']) {
    const ctx = editor();
    ctx.$('#edCloze').value = value;
    await ctx.saveCardFromEditor(true);
    assert.equal(ctx.writes,1);
    assert.equal(ctx.stripCloze(value),value.replace(/[{}]/g,''));
    assert.equal(ctx.renderCloze(value,false).match(/cloze hidden/g).length,value.match(/\{\{/g).length);
    assert.doesNotMatch(ctx.renderCloze(value,true),/hidden|[{}]/);
  }
});
