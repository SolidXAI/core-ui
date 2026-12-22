const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const file = path.resolve(__dirname, '../src/routes/pages/admin/core/agent-providers/llm/llmConfig.ts');
const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
}).outputText;
const mod = {};
vm.runInNewContext(`(function(exports, require) { ${source}\n })`, { console })(mod, () => { throw new Error('llmConfig must not import anything at run time'); });
const L = mod;
// Results are built in another context: compare them as plain data.
const plain = value => JSON.parse(JSON.stringify(value));

const cfg = (providers = {}, models = {}) => L.parseLlmConfig({ providers, models });

test('the stored config is read whole: built-in providers added, other fields kept, bad input tolerated', () => {
    const c = cfg({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x/v1', disabledModels: ['a'] } });
    assert.deepEqual(plain(Object.keys(c.providers)), ['openai', 'anthropic', 'groq']);
    assert.deepEqual(plain(c.providers.groq.disabledModels), ['a']);
    assert.equal(c.providers.openai.apiKey, '');
    assert.equal(c.models.default.behavior.streaming, false);
    for (const bad of [null, undefined, 'not json', '[]', 42]) assert.deepEqual(plain(Object.keys(L.parseLlmConfig(bad).providers)), ['openai', 'anthropic']);
    assert.equal(L.parseLlmConfig(JSON.stringify({ providers: { openai: { type: 'openai', apiKey: 'sk' } } })).providers.openai.apiKey, 'sk');
    const extra = L.parseLlmConfig({ future: { a: 1 }, models: { default: { providerId: 'x', model: 'm', legacy: true }, other: 2 }, providers: {} });
    assert.deepEqual(plain(extra.future), { a: 1 });
    assert.equal(extra.models.other, 2);
    assert.equal(extra.models.default.legacy, true);
});

test('a key is shown as a hint, never whole', () => {
    assert.equal(L.keyHint('sk-ant-api03-ABCDEFGH-xy'), 'sk-ant••••••••xy');
    assert.equal(L.keyHint('short'), '••••••••');
    assert.equal(L.keyHint('   '), '');
    assert.equal(L.keyHint(undefined), '');
    assert.ok(!L.keyHint('sk-ant-api03-ABCDEFGH-xy').includes('api03'));
});

test('a provider is usable only with a key, and its base URL or region when its type needs one', () => {
    assert.equal(L.providerProblem({ type: 'openai', apiKey: '' }), 'API key required');
    assert.equal(L.providerProblem({ type: 'openai', apiKey: ' ' }), 'API key required');
    assert.equal(L.providerProblem({ type: 'openai', apiKey: 'k' }), '');
    assert.equal(L.providerProblem({ type: 'openai-compatible', apiKey: 'k' }), 'Base URL missing');
    assert.equal(L.providerProblem({ type: 'anthropic-compatible', apiKey: 'k', baseUrl: 'https://x' }), '');
    assert.equal(L.providerProblem({ type: 'bedrock', apiKey: 'k' }), 'Region missing');
    assert.equal(L.providerProblem({ type: 'bedrock', apiKey: 'k', region: 'us-east-1' }), '');
});

test('providers are grouped as ready or still to set up, OpenAI and Anthropic first, then by name', () => {
    const c = cfg({
        zeta: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://z' },
        'other(Acme)': { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://a' },
        mid: { type: 'openai-compatible', apiKey: '' },
    });
    c.providers.anthropic.apiKey = 'sk';
    const g = L.groupProviders(c);
    assert.deepEqual(plain(g.configured.map(r => r.name)), ['Anthropic', 'Acme', 'zeta']);
    assert.deepEqual(plain(g.toConfigure.map(r => r.name)), ['OpenAI', 'mid']);
    assert.deepEqual(plain(L.groupProviders(c, 'acm').configured.map(r => r.key)), ['other(Acme)']);
    assert.deepEqual(plain(L.groupProviders(c, 'OPENAI COMP').toConfigure.map(r => r.key)), ['mid']);
    assert.equal(L.groupProviders(c, 'nothing like this').configured.length + L.groupProviders(c, 'nothing like this').toConfigure.length, 0);
});

test('switching models off keeps a list of what is off, and drops it when everything is on again', () => {
    const c = cfg({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' } });
    const off = L.setModelsEnabled(c, 'groq', ['b', 'a'], false);
    assert.deepEqual(plain(off.providers.groq.disabledModels), ['a', 'b']);
    assert.equal(c.providers.groq.disabledModels, undefined, 'the config given is not changed');
    const again = L.setModelsEnabled(off, 'groq', ['a'], true);
    assert.deepEqual(plain(again.providers.groq.disabledModels), ['b']);
    assert.ok(!('disabledModels' in L.setModelsEnabled(again, 'groq', ['b'], true).providers.groq));
    assert.equal(L.setModelsEnabled(c, 'missing', ['a'], false), c);
    assert.deepEqual(plain(L.setModelsEnabled(off, 'groq', ['a'], false).providers.groq.disabledModels), ['a', 'b'], 'no duplicates');
});

test('removing: OpenAI and Anthropic only lose their key, any other provider goes', () => {
    const c = cfg({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' } });
    c.providers.openai.apiKey = 'sk';
    const r = L.removeProvider(L.removeProvider(c, 'openai'), 'groq');
    assert.equal(r.providers.openai.apiKey, '');
    assert.ok('openai' in r.providers && !('groq' in r.providers));
    assert.equal(c.providers.openai.apiKey, 'sk', 'the config given is not changed');
});

test('removing a provider also clears the default-model slots that used it, and no others', () => {
    const c = L.parseLlmConfig({
        providers: { groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' }, openai: { type: 'openai', apiKey: 'sk' } },
        models: { default: { providerId: 'groq', model: 'llama', behavior: { streaming: true, custom: '{"a":1}' } }, fast: { providerId: 'openai', model: 'gpt-5' } },
    });
    const r = L.removeProvider(c, 'groq');
    assert.deepEqual(plain(r.models.default), { providerId: '', model: '', behavior: { streaming: false, custom: '' } });
    assert.equal(r.models.fast.providerId, 'openai');                       // another provider's slot stays
    assert.equal(c.models.default.providerId, 'groq', 'the config given is not changed');
    assert.deepEqual(plain(L.slotProblems(r)), {}, 'nothing is left pointing at the removed provider');
    // A built-in provider that only loses its key clears its slots too.
    const rk = L.removeProvider(c, 'openai');
    assert.equal(rk.models.fast.providerId, '');
    assert.equal(rk.providers.openai.apiKey, '');
    // A provider no slot uses changes no slot.
    assert.deepEqual(plain(L.removeProvider(L.parseLlmConfig({ providers: { groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' } } }), 'groq').models),
        plain(L.parseLlmConfig({}).models));
});

test('an edit with a blank key keeps the saved key; a new key replaces it; other fields are kept', () => {
    const existing = { type: 'openai-compatible', apiKey: 'old-key', baseUrl: 'https://old', disabledModels: ['m'] };
    const kept = L.entryFromForm(existing, { type: 'openai-compatible', apiKey: '', baseUrl: ' https://new ' });
    assert.equal(kept.apiKey, 'old-key');
    assert.equal(kept.baseUrl, 'https://new');
    assert.deepEqual(plain(kept.disabledModels), ['m']);
    assert.equal(L.entryFromForm(existing, { type: 'openai-compatible', apiKey: ' new-key ', baseUrl: 'https://new' }).apiKey, 'new-key');
    const bedrock = L.entryFromForm(undefined, { type: 'bedrock', apiKey: 'k', region: ' us-east-1 ' });
    assert.deepEqual(plain(bedrock), { type: 'bedrock', apiKey: 'k', region: 'us-east-1' });
    assert.ok(!('baseUrl' in L.entryFromForm(undefined, { type: 'openai', apiKey: 'k', baseUrl: 'https://ignored' })));
});

test('the form says what is missing: adding needs a key and a free name, editing may leave the key blank', () => {
    assert.deepEqual(plain(L.formProblems({ type: 'openai', name: '', apiKey: '' }, true, false)), { apiKey: 'API key is required.' });
    assert.deepEqual(plain(L.formProblems({ type: 'openai', name: '', apiKey: '' }, false, false)), {});
    const compat = L.formProblems({ type: 'openai-compatible', name: '', apiKey: '', baseUrl: 'ftp://x' }, true, false);
    assert.deepEqual(Object.keys(compat).sort(), ['apiKey', 'baseUrl', 'name']);
    assert.match(compat.baseUrl, /http/);
    assert.equal(L.formProblems({ type: 'openai-compatible', name: 'groq', apiKey: 'k', baseUrl: 'https://api.groq.com/openai/v1' }, true, false).baseUrl, undefined);
    assert.equal(L.formProblems({ type: 'openai-compatible', name: 'groq', apiKey: 'k', baseUrl: 'https://x' }, true, true).name, 'A provider with this name already exists.');
    assert.equal(L.formProblems({ type: 'bedrock', name: 'amazon-bedrock', apiKey: 'k', region: '' }, true, false).region, 'Region is required.');
    assert.equal(L.formProblems({ type: 'bedrock', name: 'x', apiKey: '', region: '' }, false, false).apiKey, undefined);
});

test('a new provider is saved under its name, other(...) for a name models.dev does not know, never over an existing one', () => {
    const c = cfg({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' } });
    assert.equal(L.newProviderKey(c, 'openai', '', false), 'openai');
    assert.equal(L.newProviderKey(c, 'openai-compatible', ' deepseek ', false), 'deepseek');
    assert.equal(L.newProviderKey(c, 'openai-compatible', 'Acme', true), 'other(Acme)');
    assert.equal(L.newProviderKey(c, 'openai-compatible', 'groq', false), '');
    assert.equal(L.newProviderKey(c, 'openai-compatible', '  ', false), '');
});

test('default-model slots: who uses a provider, and what is wrong with each slot', () => {
    const c = cfg({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x', disabledModels: ['old'] } });
    c.models.default = { providerId: 'groq', model: 'llama', behavior: { streaming: false, custom: '' } };
    c.models.fast = { providerId: 'openai', model: 'gpt', behavior: { streaming: false, custom: '' } };
    assert.deepEqual(plain(L.slotsUsing(c, 'groq')), ['default']);
    assert.deepEqual(plain(L.slotProblems(c)), { fast: 'OpenAI is not set up' });
    c.models.default.model = 'old';
    assert.equal(L.slotProblems(c).default, 'old is switched off');
    c.models.default.model = '';
    assert.equal(L.slotProblems(c).default, 'no model chosen');
    c.models.fast = { providerId: 'gone', model: 'x', behavior: { streaming: false, custom: '' } };
    assert.equal(L.slotProblems(c).fast, 'its provider was removed');
    assert.deepEqual(plain(L.slotProblems(cfg())), {}, 'empty slots are not a problem');
});

test('custom parameters must be JSON objects, context windows read short', () => {
    assert.equal(L.customParamsProblem(''), '');
    assert.equal(L.customParamsProblem('  '), '');
    assert.equal(L.customParamsProblem('{ "temperature": 0.7 }'), '');
    assert.match(L.customParamsProblem('{ nope'), /not valid JSON/);
    assert.match(L.customParamsProblem('[1,2]'), /JSON object/);
    assert.match(L.customParamsProblem('"text"'), /JSON object/);
    assert.deepEqual(plain(['', 0, 512, 128000, 200000, 1000000, 2000000].map(n => L.formatContext(n || undefined))), ['', '', '512', '128K', '200K', '1M', '2M']);
    assert.equal(L.formatContext(1048576), '1M');
});
