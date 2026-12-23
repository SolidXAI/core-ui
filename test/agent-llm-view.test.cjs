const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, sampleCatalog, plain, settle } = require('./helpers/componentHarness.cjs');

const DIR = 'routes/pages/admin/core/agent-providers/llm';
const PROVIDERS = {
    anthropic: { type: 'anthropic', apiKey: 'sk-ant-api03-ABCDEFGH-xy' },
    deepseek: { type: 'openai-compatible', apiKey: 'ds-key-0000', baseUrl: 'https://api.deepseek.com' },
};   // OpenAI is added by the config reader, with no key.
const SLOT = (providerId, model) => ({ providerId, model, behavior: { streaming: false, custom: '' } });

function setup({ providers = PROVIDERS, models = {}, canEdit = true, saving = false, result = true } = {}) {
    const H = createHarness({ catalog: sampleCatalog() });
    const L = H.load(`${DIR}/llmConfig.ts`);
    const { LlmProvidersView } = H.load(`${DIR}/LlmProvidersView.tsx`);
    const config = L.parseLlmConfig({ providers, models });
    const commits = [];
    const state = { result };
    const R = H.runtime;
    R.mount(LlmProvidersView, { config, canEdit, saving, onCommit: async (next, options) => { commits.push({ next: plain(next), options }); return state.result; } });
    const label = n => [].concat(n.props.children).join('').trim();
    return {
        H, L, R, config, commits, state,
        cards: () => R.find(n => n.type === 'article').map(n => n.props['aria-label']),
        todo: () => R.find(n => n.type === 'article' && /is-todo/.test(n.props.className)).map(n => n.props['aria-label']),
        button: text => R.find(n => n.type === 'SolidButton' && label(n) === text)[0],
        named: aria => R.find(n => n.type === 'SolidButton' && n.props['aria-label'] === aria)[0],
        dialogs: () => R.find(n => n.type === 'Dialog').length,
        search: () => R.find(n => n.type === 'SolidInput' && n.props['aria-label'] === 'Search providers')[0],
        text: () => R.text(),
    };
}

test('providers that can be used are cards on top, those still to set up come under "To be configured"', () => {
    const t = setup();
    assert.deepEqual(plain(t.cards()), ['Anthropic', 'deepseek', 'OpenAI']);
    assert.deepEqual(plain(t.todo()), ['OpenAI']);
    const text = t.text();
    assert.ok(text.indexOf('To be configured') > text.indexOf('deepseek') && text.indexOf('To be configured') < text.lastIndexOf('OpenAI'));
});

test('with every provider ready there is no "To be configured" heading', () => {
    const t = setup({ providers: { ...PROVIDERS, openai: { type: 'openai', apiKey: 'sk' } } });
    assert.deepEqual(plain(t.cards()), ['OpenAI', 'Anthropic', 'deepseek']);
    assert.doesNotMatch(t.text(), /To be configured/);
});

test('searching narrows the cards by name, key or type, and says when nothing matches', () => {
    const t = setup();
    t.search().props.onChange({ target: { value: 'anth' } });
    assert.deepEqual(plain(t.cards()), ['Anthropic']);
    t.search().props.onChange({ target: { value: 'compat' } });
    assert.deepEqual(plain(t.cards()), ['deepseek']);
    t.search().props.onChange({ target: { value: 'zzz' } });
    assert.deepEqual(plain(t.cards()), []);
    assert.match(t.text(), /No providers match "\s*zzz\s*"/);
    t.search().props.onChange({ target: { value: '' } });
    assert.equal(t.cards().length, 3);
});

test('default models: a note when none are chosen yet, a warning when one cannot work, nothing when all is well', () => {
    const none = setup();
    assert.match(none.text(), /No default models are chosen yet/);
    assert.doesNotMatch(none.text(), /need attention/);

    const bad = setup({ models: { default: SLOT('openai', 'gpt-5'), fast: SLOT('deepseek', 'deepseek-chat') } });
    assert.match(bad.text(), /Default models need attention: Intelligent model \(OpenAI is not set up\)/);
    assert.doesNotMatch(bad.text(), /Fast model \(/);
    assert.doesNotMatch(bad.text(), /No default models are chosen yet/);
    assert.equal(bad.R.find(n => n.type === 'button' && /Open default models/.test(n.props.children))[0] !== undefined, true);

    const fine = setup({ models: { default: SLOT('anthropic', 'claude-opus') } });
    assert.doesNotMatch(fine.text(), /need attention|No default models/);
});

test('the toolbar and the cards are off for someone who cannot edit, and while a save runs', () => {
    for (const props of [{ canEdit: false }, { saving: true }]) {
        const t = setup(props);
        assert.equal(t.button('Default models').props.disabled, true);
        assert.equal(t.button('Add provider').props.disabled, true);
        assert.equal(t.named('Edit deepseek').props.disabled, true);
        assert.equal(t.named('Add API key for OpenAI').props.disabled, true);
    }
    const ok = setup();
    assert.equal(ok.button('Add provider').props.disabled, false);
    assert.equal(ok.button('Default models').props.disabled, false);
});

test('Add provider, a card\'s button and Default models each open their own dialog', () => {
    const t = setup();
    assert.equal(t.dialogs(), 0);
    t.button('Add provider').props.onClick();
    assert.equal(t.dialogs(), 1);
    assert.match(t.text(), /Add provider/);
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    assert.equal(t.dialogs(), 0);
    t.named('Edit deepseek').props.onClick();
    assert.match(t.text(), /Edit deepseek/);
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    t.named('Add API key for OpenAI').props.onClick();
    assert.match(t.text(), /Add API key for OpenAI/);
    t.R.find(n => n.type === 'Dialog')[0].props.onOpenChange(false);
    t.button('Default models').props.onClick();
    assert.match(t.text(), /Intelligent model/);
});

test('a saved change closes its dialog; a failed one leaves it open so nothing typed is lost', async () => {
    const t = setup();
    t.named('Edit deepseek').props.onClick();
    t.R.find(n => n.type === 'SolidPasswordInput')[0].props.onChange({ target: { value: 'ds-new-key' } });
    t.state.result = false;
    t.button('Save').props.onClick();
    await settle();
    assert.equal(t.commits.length, 1);
    assert.equal(t.commits[0].next.providers.deepseek.apiKey, 'ds-new-key');
    assert.deepEqual(plain(t.commits[0].options), { message: 'Provider saved' });
    assert.equal(t.dialogs(), 1, 'still open after a failure');
    t.state.result = true;
    t.button('Save').props.onClick();
    await settle();
    assert.equal(t.commits.length, 2);
    assert.equal(t.dialogs(), 0, 'closed once it was saved');
});

test('removing a provider saves the config without it, after asking', async () => {
    const t = setup();
    t.named('Edit deepseek').props.onClick();
    t.button('Remove').props.onClick();
    assert.equal(t.commits.length, 0, 'nothing yet');
    t.R.find(n => n.type === 'ConfirmDialog')[0].props.onConfirm();
    await settle();
    assert.equal(t.commits.length, 1);
    assert.ok(!('deepseek' in t.commits[0].next.providers));
    assert.deepEqual(plain(t.commits[0].options), { message: 'Provider removed' });
    assert.equal(t.dialogs(), 0);
});

test('a model switch on a card is saved quietly, with no dialog', async () => {
    const t = setup();
    const toggle = t.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0];
    toggle.props.onClick();   // the first card (Anthropic) opens its models
    t.R.find(n => n.type === 'SolidSwitch')[0].props.onChange(false);
    await settle();
    assert.equal(t.commits.length, 1);
    assert.deepEqual(t.commits[0].next.providers.anthropic.disabledModels, ['claude-opus']);
    assert.deepEqual(plain(t.commits[0].options), { quiet: true });
    assert.equal(t.dialogs(), 0);
});

test('saving the default models hands the whole new config on', async () => {
    const t = setup();
    t.button('Default models').props.onClick();
    // Looked up again each time: the dialog draws a new tree after every change.
    const pick = placeholder => t.R.find(n => n.type === 'Select' && n.props.placeholder === placeholder,
        t.R.find(n => n.type === 'section' && n.props['aria-label'] === 'Intelligent model')[0])[0];
    pick('Select provider').props.onChange('anthropic');
    pick('Select model').props.onChange('claude-opus');
    t.button('Save').props.onClick();
    await settle();
    assert.equal(t.commits.length, 1);
    assert.deepEqual(t.commits[0].next.models.default, SLOT('anthropic', 'claude-opus'));
    assert.deepEqual(plain(t.commits[0].options), { message: 'Default models saved' });
    assert.equal(t.dialogs(), 0);
});
