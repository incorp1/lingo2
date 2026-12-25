const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('ai.js','utf8');

test('План-15 08: образец JSON из фактического запроса разбирается один раз', async () => {
  let prompt;
  const ctx=vm.createContext({SYSTEM_PROMPT:'', PROVIDER_DEFAULTS:{openai:{}}, throwIfAborted(){},
    withRetry:fn=>fn({}),callOpenAICompatible(...args){prompt=args[5];}});
  vm.runInContext(source.slice(source.indexOf('function userPrompt('),source.indexOf('function wordInfoSystemPrompt('))+
    source.slice(source.indexOf('async function callLLM('),source.indexOf('async function callOpenAICompatible(')),ctx);
  for (const word of ['bank','a"b','a\\b',"don't",'a\nb','blåbær']) {
    await ctx.callLLM('openai','model','test',word,'Russian','Norwegian Bokmål');
    const schema=JSON.parse(prompt.split('if truly not applicable):\n')[1]);
    assert.deepEqual(Object.keys(schema),['translation','ipa','example','exampleTranslation','exampleTargetTerm','synonyms']);
    assert.ok(Array.isArray(schema.synonyms));
    assert.ok(schema.example.includes(`"${word}"`));
    assert.ok(schema.exampleTargetTerm.endsWith(word));
    assert.match(schema.ipa,/Norwegian Bokmål/);
  }
});
