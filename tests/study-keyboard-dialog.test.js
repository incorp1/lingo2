const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/app-shell.js', 'utf8');
const start = source.indexOf('document.addEventListener("keydown", e => {');
const listener = source.slice(start, source.indexOf('\n  });', start) + 6);

function fixture() {
  const grades = [];
  const ctx = vm.createContext({ grades, grade: g => grades.push(g), activeDialog: null,
    document: {addEventListener(name, fn) { ctx.press = fn; }},
    trapDialogFocus() {}, viewingDeckId: null, session: {revealed:true},
    $: () => ({hidden:true, classList:{contains:()=>true}}),
  });
  vm.runInContext(listener,ctx);
  return ctx;
}

test('UI-01: цифры оценивают только вне диалогов', () => {
  const ctx = fixture();
  const digits = () => ['1','2','3','4'].forEach(key=>ctx.press({key,target:{matches:()=>false}}));
  for (const id of ['wordInfoModal','practiceModal','confirmModal','practiceModal']) {
    ctx.activeDialog = {id,hidden:false};
    digits();
    assert.deepEqual(ctx.grades,[]);
  }
  ctx.activeDialog = null;
  digits();
  assert.deepEqual(ctx.grades,[0,1,2,3]);
});
