const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, sampleCatalog, plain } = require('./helpers/componentHarness.cjs');

const DIR = 'routes/pages/admin/core/agent-providers/llm';
const GROQ = { type: 'openai-compatible', apiKey: 'groq-secret-key-123', baseUrl: 'https://api.groq.com/openai/v1', disabledModels: ['m1'] };

function setup(providers = {}, models = {}) {
    const H = createHarness({ catalog: sampleCatalog() });
    const L = H.load(`${DIR}/llmConfig.ts`);
    const { ProviderDialog } = H.load(`${DIR}/ProviderDialog.tsx`);
    const config = L.parseLlmConfig({ providers, models });
    const calls = { saved: [], removed: [], closed: 0 };
    const R = H.runtime;
    const mount = (editKey = null, props = {}) => R.mount(ProviderDialog, {
        open: true, config, editKey, locked: false,
        onSave: next => calls.saved.push(plain(next)), onRemove: key => calls.removed.push(key), onClose: () => { calls.closed++; }, ...props,
    });
    const select = placeholder => R.find(n => n.type === 'Select' && n.props.placeholder === placeholder)[0];
    const input = placeholder => R.find(n => n.type === 'SolidInput' && n.props.placeholder === placeholder)[0];
    const key = () => R.find(n => n.type === 'SolidPasswordInput')[0];
    const type = (node, value) => node.props.onChange({ target: { value } });
    const button = label => R.find(n => n.type === 'SolidButton' && [].concat(n.props.children).join('').trim() === label)[0];
    const confirm = () => R.find(n => n.type === 'ConfirmDialog')[0];
    return { H, L, R, config, calls, mount, select, input, key, type, button, confirm, text: () => R.text() };
}

test('editing a provider: the saved key is never shown, a blank key keeps it, the other fields change', () => {
    const t = setup({ groq: GROQ });
    t.mount('groq');
    assert.match(t.text(), /Edit groq/);
    assert.equal(t.key().props.placeholder, 'groq-s••••••••23', 'a hint, not the key');
    assert.equal(t.key().props.value, '');
    assert.match(t.text(), /Leave blank to keep the saved key\./);
    assert.match(t.text(), /Restart all agents using this provider/);
    assert.equal(t.button('Save').props.disabled, false);
    t.type(t.input('https://api.example.com/v1'), 'https://api.groq.com/new/v1');
    t.button('Save').props.onClick();
    assert.equal(t.calls.saved.length, 1);
    const saved = t.calls.saved[0];
    assert.equal(saved.providers.groq.apiKey, 'groq-secret-key-123', 'the saved key is kept');
    assert.equal(saved.providers.groq.baseUrl, 'https://api.groq.com/new/v1');
    assert.deepEqual(saved.providers.groq.disabledModels, ['m1'], 'what is switched off is kept');
    assert.deepEqual(Object.keys(saved.providers), ['openai', 'anthropic', 'groq'], 'the other providers are untouched');
});

test('typing a new key replaces the saved one', () => {
    const t = setup({ groq: GROQ });
    t.mount('groq');
    t.type(t.key(), '  new-key-value  ');
    t.button('Save').props.onClick();
    assert.equal(t.calls.saved[0].providers.groq.apiKey, 'new-key-value');
});

test('a built-in provider without a key asks for one, and saves it under its own name', () => {
    const t = setup();
    t.mount('openai');
    assert.match(t.text(), /Add API key for OpenAI/);
    assert.equal(t.R.find(n => n.type === 'SolidPasswordInput')[0].props.placeholder, 'Paste the key');
    assert.equal(t.button('Save').props.disabled, true);
    t.button('Save').props.onClick();
    assert.equal(t.calls.saved.length, 0, 'a blocked Save saves nothing');
    t.type(t.key(), 'sk-new');
    assert.equal(t.button('Save').props.disabled, false);
    t.button('Save').props.onClick();
    assert.equal(t.calls.saved[0].providers.openai.apiKey, 'sk-new');
    assert.equal(t.calls.saved[0].providers.openai.type, 'openai');
    assert.ok(!('baseUrl' in t.calls.saved[0].providers.openai));
});

test('adding a compatible provider from the catalog: its base URL is filled in only when it speaks the chosen protocol', () => {
    const t = setup({ groq: GROQ });
    t.mount(null);
    assert.match(t.text(), /Add provider/);
    assert.equal(t.button('Add').props.disabled, true);
    assert.equal(t.select('Select provider type').props.options.map(o => o.value).sort().join(), 'anthropic-compatible,bedrock,openai-compatible');
    t.select('Select provider type').props.onChange('openai-compatible');
    const names = t.select('Select provider').props.options.map(o => o.value);
    assert.ok(names.includes('deepseek') && names.includes('__other_provider__'));
    assert.ok(!names.includes('groq'), 'a provider already added is not offered again');
    t.select('Select provider').props.onChange('deepseek');
    assert.equal(t.input('https://api.example.com/v1').props.value, 'https://api.deepseek.com');
    assert.equal(t.R.find(n => n.type === 'a')[0].props.href, 'https://api-docs.deepseek.com', 'a link to where its key comes from');
    assert.equal(t.button('Add').props.disabled, true, 'still needs a key');
    t.type(t.key(), 'sk-ds');
    assert.equal(t.button('Add').props.disabled, false);
    t.button('Add').props.onClick();
    assert.deepEqual(t.calls.saved[0].providers.deepseek, { type: 'openai-compatible', apiKey: 'sk-ds', baseUrl: 'https://api.deepseek.com' });

    // The same provider under the other protocol: its adapter does not match, so nothing is guessed.
    t.select('Select provider type').props.onChange('anthropic-compatible');
    t.select('Select provider').props.onChange('deepseek');
    assert.equal(t.input('https://api.example.com/v1').props.value, '');
});

test('a provider models.dev does not know is named by hand, as other(...), without the characters that break a model key', () => {
    const t = setup({ 'other(Acme)': { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://a' } });
    t.mount(null);
    t.select('Select provider type').props.onChange('openai-compatible');
    t.select('Select provider').props.onChange('__other_provider__');
    const other = t.R.find(n => n.type === 'SolidInput' && n.props['aria-label'] === 'Other provider name')[0];
    t.type(other, 'Run:po(ol)');
    assert.equal(t.R.find(n => n.type === 'SolidInput' && n.props['aria-label'] === 'Other provider name')[0].props.value, 'Runpool');
    t.type(t.input('https://api.example.com/v1'), 'https://runpod.example/v1');
    t.type(t.key(), 'rp-key');
    t.button('Add').props.onClick();
    assert.deepEqual(Object.keys(t.calls.saved[0].providers), ['openai', 'anthropic', 'other(Acme)', 'other(Runpool)']);
    assert.equal(t.calls.saved[0].providers['other(Runpool)'].baseUrl, 'https://runpod.example/v1');

    t.type(t.R.find(n => n.type === 'SolidInput' && n.props['aria-label'] === 'Other provider name')[0], 'Acme');
    assert.match(t.text(), /A provider with this name already exists\./);
    assert.equal(t.button('Add').props.disabled, true);
});

test('Amazon Bedrock: named amazon-bedrock unless that is taken, and it needs a region', () => {
    const t = setup();
    t.mount(null);
    t.select('Select provider type').props.onChange('bedrock');
    assert.equal(t.input('amazon-bedrock').props.value, 'amazon-bedrock');
    t.type(t.key(), 'bedrock-key');
    assert.equal(t.button('Add').props.disabled, true, 'no region yet');
    t.type(t.input('us-west-2'), ' us-east-1 ');
    t.button('Add').props.onClick();
    assert.deepEqual(t.calls.saved[0].providers['amazon-bedrock'], { type: 'bedrock', apiKey: 'bedrock-key', region: 'us-east-1' });

    const taken = setup({ 'amazon-bedrock': { type: 'bedrock', apiKey: 'k', region: 'us-west-2' } });
    taken.mount(null);
    taken.select('Select provider type').props.onChange('bedrock');
    assert.equal(taken.input('amazon-bedrock').props.value, '', 'the name is left for the user to choose');
});

test('what is wrong shows once a field is touched, and blocks Save', () => {
    const t = setup({ groq: GROQ });
    t.mount('groq');
    assert.doesNotMatch(t.text(), /Enter a full URL/);
    t.type(t.input('https://api.example.com/v1'), 'ftp://nope');
    assert.match(t.text(), /Enter a full URL, starting with http/);
    assert.equal(t.button('Save').props.disabled, true);
    t.type(t.input('https://api.example.com/v1'), '');
    assert.match(t.text(), /Base URL is required/);
    t.type(t.input('https://api.example.com/v1'), 'https://ok.example/v1');
    assert.doesNotMatch(t.text(), /Enter a full URL|Base URL is required/);
    assert.equal(t.button('Save').props.disabled, false);
});

test('removing asks first, names what it affects, and only then removes', () => {
    const t = setup({ groq: GROQ }, { default: { providerId: 'groq', model: 'llama' } });
    t.mount('groq');
    assert.equal(t.confirm(), undefined);
    t.button('Remove').props.onClick();
    assert.ok(t.confirm());
    assert.match(t.text(), /groq and its saved API key are deleted/);
    assert.match(t.text(), /It is the intelligent model in Default models: it will be cleared, so choose another afterwards\./);
    assert.match(t.text(), /Agents that use its models stop working/);
    t.confirm().props.onCancel();
    assert.equal(t.confirm(), undefined);
    assert.deepEqual(t.calls.removed, []);
    t.button('Remove').props.onClick();
    t.confirm().props.onConfirm();
    assert.deepEqual(t.calls.removed, ['groq']);

    const builtIn = setup({ openai: { type: 'openai', apiKey: 'sk' } });
    builtIn.mount('openai');
    builtIn.button('Remove key').props.onClick();
    assert.match(builtIn.text(), /OpenAI stays in the list, without its saved API key/);
});

test('while a save runs, the dialog cannot be saved again, cancelled or closed', () => {
    const t = setup({ groq: GROQ });
    t.mount('groq', { locked: true });
    assert.equal(t.button('Save').props.disabled, true);
    assert.equal(t.button('Cancel').props.disabled, true);
    assert.equal(t.button('Remove').props.disabled, true);
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    assert.equal(t.calls.closed, 0);
    t.mount('groq');
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    assert.equal(t.calls.closed, 1);
});

test('opening it for another provider starts from that provider, not from what was typed before', () => {
    const t = setup({ groq: GROQ, deepseek: { type: 'openai-compatible', apiKey: 'ds-key-0000', baseUrl: 'https://api.deepseek.com' } });
    t.mount('groq');
    t.type(t.key(), 'typed-for-groq');
    t.type(t.input('https://api.example.com/v1'), 'https://changed');
    t.R.update({ editKey: 'deepseek' });
    assert.match(t.text(), /Edit deepseek/);
    assert.equal(t.key().props.value, '');
    assert.equal(t.input('https://api.example.com/v1').props.value, 'https://api.deepseek.com');
});
