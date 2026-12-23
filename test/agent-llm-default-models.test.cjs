const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, sampleCatalog, plain } = require('./helpers/componentHarness.cjs');

const DIR = 'routes/pages/admin/core/agent-providers/llm';
const PROVIDERS = {
    openai: { type: 'openai', apiKey: 'sk-o', disabledModels: ['gpt-4o'] },
    deepseek: { type: 'openai-compatible', apiKey: 'ds', baseUrl: 'https://api.deepseek.com' },
    'other(Acme)': { type: 'openai-compatible', apiKey: 'ac', baseUrl: 'https://acme.example/v1' },
};   // Anthropic is added by the config reader, with no key: it is not set up.

function setup(models = {}, providers = PROVIDERS, catalog = sampleCatalog()) {
    const H = createHarness({ catalog });
    const L = H.load(`${DIR}/llmConfig.ts`);
    const { DefaultModelsDialog } = H.load(`${DIR}/DefaultModelsDialog.tsx`);
    const config = L.parseLlmConfig({ providers, models, keep: 'me' });
    const saved = [];
    const R = H.runtime;
    const mount = (props = {}) => R.mount(DefaultModelsDialog, { open: true, config, locked: false, onSave: next => saved.push(plain(next)), onClose() {}, ...props });
    const slot = label => R.find(n => n.type === 'section' && n.props['aria-label'] === label)[0];
    const inSlot = (label, type, pred = () => true) => R.find(n => n.type === type && pred(n), slot(label));
    return {
        H, L, R, config, saved, mount, slot,
        provider: label => inSlot(label, 'Select', n => n.props.placeholder?.includes('provider'))[0],
        model: label => inSlot(label, 'Select', n => n.props.placeholder?.includes('model') || n.props.placeholder === 'Loading models...')[0],
        typed: label => inSlot(label, 'SolidInput', n => /model ID/.test(n.props['aria-label'] ?? ''))[0],
        custom: label => inSlot(label, 'SolidTextarea')[0],
        streaming: label => inSlot(label, 'SolidSwitch')[0],
        clear: label => inSlot(label, 'SolidButton', n => [].concat(n.props.children).join('') === 'Clear')[0],
        save: () => R.find(n => n.type === 'SolidButton' && [].concat(n.props.children).join('') === 'Save')[0],
        text: () => R.text(),
    };
}
const choose = (t, label, providerId, model) => { t.provider(label).props.onChange(providerId); if (model) t.model(label).props.onChange(model); };

test('only providers that are set up can be chosen, each with its models that are switched on', () => {
    const t = setup();
    t.mount();
    assert.deepEqual(plain(t.provider('Intelligent model').props.options.map(o => o.value)), ['openai', 'other(Acme)', 'deepseek'], 'OpenAI first, then by name');
    assert.equal(t.provider('Intelligent model').props.options[2].label, 'deepseek (OpenAI Compatible)');
    assert.equal(t.provider('Fast model').props.options.length, 3);
    t.provider('Intelligent model').props.onChange('openai');
    assert.deepEqual(plain(t.model('Intelligent model').props.options.map(o => o.value)), ['gpt-5', '__other__'], 'GPT-4o is switched off');
    assert.equal(t.model('Intelligent model').props.options[0].label, 'GPT-5 (gpt-5)');
    assert.equal(t.model('Fast model').props.disabled, true, 'the other slot is untouched');
});

test('saving hands back the whole config with the two slots, and keeps everything else', () => {
    const t = setup();
    t.mount();
    choose(t, 'Intelligent model', 'openai', 'gpt-5');
    choose(t, 'Fast model', 'deepseek', 'deepseek-chat');
    t.streaming('Fast model').props.onChange(true);
    t.custom('Fast model').props.onChange({ target: { value: '{ "temperature": 0.2 }' } });
    t.save().props.onClick();
    assert.equal(t.saved.length, 1);
    const next = t.saved[0];
    assert.deepEqual(next.models.default, { providerId: 'openai', model: 'gpt-5', behavior: { streaming: false, custom: '' } });
    assert.deepEqual(next.models.fast, { providerId: 'deepseek', model: 'deepseek-chat', behavior: { streaming: true, custom: '{ "temperature": 0.2 }' } });
    assert.deepEqual(Object.keys(next.providers), Object.keys(t.config.providers));
    assert.equal(next.keep, 'me', 'fields this page does not know are kept');
});

test('a slot needs both a provider and a model, or to be cleared', () => {
    const t = setup();
    t.mount();
    assert.equal(t.save().props.disabled, false, 'nothing chosen is fine');
    t.provider('Intelligent model').props.onChange('openai');
    assert.equal(t.save().props.disabled, true);
    assert.match(t.text(), /Choose both a provider and a model/);
    t.save().props.onClick();
    assert.equal(t.saved.length, 0);
    t.clear('Intelligent model').props.onClick();
    assert.equal(t.save().props.disabled, false);
    assert.doesNotMatch(t.text(), /Choose both a provider and a model/);
});

test('custom parameters must be a JSON object before the dialog can be saved', () => {
    const t = setup();
    t.mount();
    t.custom('Fast model').props.onChange({ target: { value: '{ not json' } });
    assert.match(t.text(), /not valid JSON/);
    assert.equal(t.save().props.disabled, true);
    t.custom('Fast model').props.onChange({ target: { value: '[1]' } });
    assert.match(t.text(), /must be a JSON object/);
    t.custom('Fast model').props.onChange({ target: { value: '' } });
    assert.equal(t.save().props.disabled, false);
});

test('a provider without a model list, or a model not in the list, takes the model ID by typing', () => {
    const a = setup({ default: { providerId: 'other(Acme)', model: 'acme-1', behavior: { streaming: false, custom: '' } } });
    a.mount();
    assert.equal(a.typed('Intelligent model').props.value, 'acme-1');
    assert.equal(a.model('Intelligent model'), undefined, 'no list to choose from');

    const b = setup({ default: { providerId: 'openai', model: 'my-finetune', behavior: { streaming: false, custom: '' } } });
    b.mount();
    assert.equal(b.model('Intelligent model').props.value, '__other__');
    assert.equal(b.typed('Intelligent model').props.value, 'my-finetune');
    b.typed('Intelligent model').props.onChange({ target: { value: 'my-other-finetune' } });
    b.save().props.onClick();
    assert.equal(b.saved[0].models.default.model, 'my-other-finetune');

    const c = setup();
    c.mount();
    c.provider('Intelligent model').props.onChange('openai');
    c.model('Intelligent model').props.onChange('__other__');
    assert.ok(c.typed('Intelligent model'), '"Other" opens the typed field');
});

test('a chosen provider that is no longer set up stays visible, marked, so the choice can be seen and changed', () => {
    const t = setup({ default: { providerId: 'anthropic', model: 'claude-opus', behavior: { streaming: false, custom: '' } } });
    t.mount();
    const options = t.provider('Intelligent model').props.options;
    assert.deepEqual(plain(options.map(o => o.label)), ['OpenAI', 'Acme (OpenAI Compatible)', 'deepseek (OpenAI Compatible)', 'Anthropic (not set up)']);
    assert.equal(t.provider('Intelligent model').props.value, 'anthropic');
});

test('with no provider set up yet, the dialog says so instead of offering an empty list', () => {
    const t = setup({}, {});
    t.mount();
    assert.equal(t.provider('Intelligent model').props.placeholder, 'No provider has an API key yet');
    assert.equal(t.provider('Intelligent model').props.disabled, true);
});

test('the draft is thrown away on Cancel and is not replaced when the config is saved underneath it', () => {
    const t = setup();
    t.mount();
    choose(t, 'Intelligent model', 'openai', 'gpt-5');
    const newer = t.L.parseLlmConfig({ providers: PROVIDERS, models: { default: { providerId: 'deepseek', model: 'deepseek-chat' } } });
    t.R.update({ config: newer });
    assert.equal(t.provider('Intelligent model').props.value, 'openai', 'what was being chosen stays');
    t.R.update({ open: false });
    t.R.update({ open: true });
    assert.equal(t.provider('Intelligent model').props.value, 'deepseek', 'reopened: from the saved config');
});

test('while a save runs the dialog cannot be saved again or closed', () => {
    const closed = [];
    const t = setup();
    t.mount({ locked: true, onClose: () => closed.push(1) });
    assert.equal(t.save().props.disabled, true);
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    assert.equal(closed.length, 0);
});

test('while models.dev loads, the model list says so', () => {
    const t = setup();
    t.H.catalogState.loading = true;
    t.mount({ config: t.L.parseLlmConfig({ providers: PROVIDERS, models: { default: { providerId: 'openai', model: 'gpt-5' } } }) });
    assert.equal(t.model('Intelligent model').props.placeholder, 'Loading models...');
    assert.equal(t.model('Intelligent model').props.disabled, true);
});
