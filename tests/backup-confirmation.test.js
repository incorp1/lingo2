const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/import-export.js'), 'utf8');
const actions = source.slice(source.indexOf('async function confirmBackupSaved('), source.indexOf('function importErrorMessage('));

for (const [mode, accepted, expected] of [
  ['download', false, ['download', 'confirm']],
  ['download', true, ['download', 'confirm', 'lastConfirmedBackupAt']],
  ['fallback', false, ['download', 'confirm']],
  ['share', true, ['share', 'confirm', 'lastConfirmedBackupAt']],
  ['abort', true, ['share']],
]) {
  test(`Подтверждение копии: ${mode}, ответ ${accepted}`, async () => {
    const calls = [];
    const context = vm.createContext({
      window: { LCStorage: { setLocalMetadata: key => calls.push(key) } },
      buildBackupFile: async () => ({ filename: 'copy.json', file: {}, text: '{}' }),
      downloadBackupFile: () => calls.push('download'),
      confirmDialog: async () => { calls.push('confirm'); return accepted; },
      t: key => key, toast: key => calls.push(key),
      navigator: mode === 'fallback' ? {} : { share: async () => {
        calls.push('share');
        if (mode === 'abort') throw new DOMException('Отмена', 'AbortError');
      } }, DOMException,
    });
    vm.runInContext(actions, context);
    if (mode === 'download') await context.exportData();
    else await context.shareExportData();
    assert.deepEqual(calls, expected);
  });
}
