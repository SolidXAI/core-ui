const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, sampleCatalog, plain } = require('./helpers/componentHarness.cjs');

const DIR = 'routes/pages/admin/core/agent-providers/llm';
const KEY = 'sk-ant-api03-ABCDEFGH-xy';

function setup(configProviders = {}, catalog = sampleCatalog()) {
    const H = createHarness({ catalog });
    const L = H.load(`${DIR}/llmConfig.ts`);
    const { ProviderCard } = H.load(`${DIR}/ProviderCard.tsx`);
    const config = L.parseLlmConfig({ providers: configProviders });
    const calls = { edit: 0, toggles: [] };
    const mount = (key, props = {}) => {
        const { configured, toConfigure } = L.groupProviders(config);
        const row = [...configured, ...toConfigure].find(r => r.key === key);
        H.runtime.mount(ProviderCard, {
            row, usedAs: [], locked: false, canEdit: true,
            onEdit: () => { calls.edit++; }, onToggleModels: (ids, enabled) => calls.toggles.push(plain([ids, enabled])), ...props,
        });
    };
    const R = H.runtime;
    const button = label => R.find(n => n.type === 'SolidButton' && n.props['aria-label'] === label)[0];
    const byText = text => R.find(n => n.type === 'SolidButton' && [].concat(n.props.children).join('').trim() === text)[0];
    const switches = () => R.find(n => n.type === 'SolidSwitch');
    return { H, L, R, calls, mount, button, byText, switches, text: () => R.text() };
}

test('a provider without a key is a "to be configured" card: it asks for a key and offers no models', () => {
    const t = setup();
    t.mount('openai');
    assert.match(t.text(), /OpenAI/);
    assert.match(t.text(), /API key required/);
    assert.match(t.text(), /Add an API key to use this provider's models\./);
    const add = t.button('Add API key for OpenAI');
    assert.ok(add, 'the button names the provider');
    assert.equal(add.props.variant, 'primary');
    assert.equal(t.byText('Show models'), undefined);
    assert.match(t.R.find(n => n.type === 'article')[0].props.className, /is-todo/);
    add.props.onClick();
    assert.equal(t.calls.edit, 1);
});

test('a provider with a key shows only a hint of it, never the key, and can be edited', () => {
    const t = setup({ anthropic: { type: 'anthropic', apiKey: KEY } });
    t.mount('anthropic');
    assert.match(t.text(), /API key saved/);
    assert.match(t.text(), /sk-ant••••••••xy/);
    assert.ok(!t.text().includes('api03') && !t.text().includes(KEY));
    const edit = t.button('Edit Anthropic');
    assert.equal(edit.props.variant, 'outline');
    edit.props.onClick();
    assert.equal(t.calls.edit, 1);
    assert.doesNotMatch(t.R.find(n => n.type === 'article')[0].props.className, /is-todo/);
});

test('a key with something missing says what, and asks to finish the setup', () => {
    const t = setup({ deepseek: { type: 'openai-compatible', apiKey: 'k' } });
    t.mount('deepseek');
    assert.match(t.text(), /Base URL missing/);
    assert.match(t.text(), /Finish setting this provider up/);
    assert.ok(t.button('Edit deepseek'));
    assert.equal(t.byText('Show models'), undefined);
});

test('the models of a ready provider open on request, each with a switch; what is off is counted', () => {
    const t = setup({ openai: { type: 'openai', apiKey: 'sk', disabledModels: ['gpt-4o'] } });
    t.mount('openai');
    assert.match(t.text(), /Show models \(2, 1 off\)/);
    assert.equal(t.switches().length, 0, 'closed: no models are drawn');
    t.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
    assert.match(t.text(), /Hide models/);
    assert.match(t.text(), /1 of 2 on/);
    const sw = t.switches();
    assert.deepEqual(plain(sw.map(s => s.props.checked)), [true, false], 'newest first: GPT-5 on, GPT-4o off');
    assert.match(t.text(), /GPT-5/);
    assert.match(t.text(), /400K/);
    assert.match(t.text(), /Reasoning/);
    sw[1].props.onChange(true);
    sw[0].props.onChange(false);
    assert.deepEqual(t.calls.toggles, [[['gpt-4o'], true], [['gpt-5'], false]]);
    t.byText('Turn all off').props.onClick();
    t.byText('Turn all on').props.onClick();
    assert.deepEqual(t.calls.toggles.slice(2), [[['gpt-5', 'gpt-4o'], false], [['gpt-5', 'gpt-4o'], true]]);
});

test('a long list can be filtered, and the bulk switches act on what is shown', () => {
    const many = {};
    for (let i = 0; i < 12; i++) many[`model-${i}`] = { id: `model-${i}`, name: `Model ${i}`, tool_call: true, release_date: `2026-01-${String(i + 1).padStart(2, '0')}` };
    many['special-x'] = { id: 'special-x', name: 'Special X', tool_call: true, release_date: '2025-01-01' };
    const t = setup({ openai: { type: 'openai', apiKey: 'sk' } }, { openai: { name: 'OpenAI', models: many } });
    t.mount('openai');
    t.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
    assert.equal(t.switches().length, 13);
    const filter = t.R.find(n => n.type === 'SolidInput' && n.props['aria-label'] === 'Filter openai models')[0];
    assert.ok(filter, 'more than eight models bring a filter');
    filter.props.onChange({ target: { value: 'special' } });
    assert.equal(t.switches().length, 1);
    t.byText('Turn off shown').props.onClick();
    assert.deepEqual(t.calls.toggles, [[['special-x'], false]]);
    filter.props.onChange({ target: { value: 'nothing matches' } });
    assert.match(t.text(), /No models match/);
});

test('while a save runs, or for someone who cannot edit, nothing can be changed', () => {
    for (const props of [{ locked: true }, { canEdit: false }]) {
        const t = setup({ openai: { type: 'openai', apiKey: 'sk' } });
        t.mount('openai', props);
        assert.equal(t.button('Edit OpenAI').props.disabled, true);
        t.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
        assert.ok(t.switches().every(s => s.props.disabled === true));
        assert.ok(t.R.find(n => n.type === 'SolidButton' && /Turn (all|off|on)/.test([].concat(n.props.children).join(''))).every(b => b.props.disabled === true));
    }
});

test('the default-model slots that use a provider are shown on its card', () => {
    const t = setup({ openai: { type: 'openai', apiKey: 'sk' } });
    t.mount('openai', { usedAs: ['default', 'fast'] });
    const tags = t.R.find(n => n.type === 'SolidTag').map(n => n.props.children);
    assert.deepEqual(plain(tags), ['Intelligent model', 'Fast model']);
});

test('a provider models.dev lists no models for, or cannot be reached, says so instead of an empty list', () => {
    const none = setup({ groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' } });
    none.mount('groq');
    none.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
    assert.match(none.text(), /does not list models for this provider/);
    assert.equal(none.switches().length, 0);

    const down = setup({ openai: { type: 'openai', apiKey: 'sk' } });
    down.H.catalogState.error = 'models.dev responded with 500';
    down.mount('openai');
    down.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
    assert.match(down.text(), /Could not load this provider's models/);

    const loading = setup({ openai: { type: 'openai', apiKey: 'sk' } });
    loading.H.catalogState.loading = true;
    loading.mount('openai');
    loading.R.find(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick();
    assert.ok(loading.R.find(n => n.type === 'SolidSpinner').length === 1);
});

test('the logo comes from models.dev and is drawn in the text colour; without one, the first letter stays', () => {
    const t = setup({ openai: { type: 'openai', apiKey: 'sk' }, 'other(Acme)': { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://a' } });
    t.mount('openai');
    assert.equal(t.H.Image.instances.at(-1).src, 'https://models.dev/logos/openai.svg');
    assert.ok(t.R.find(n => n.props?.className === 'llm-logo-mask').length === 0, 'before it loads: the letter');
    assert.match(t.R.find(n => n.props?.className === 'llm-logo')[0].props.children, /O/);
    t.H.Image.instances.at(-1).onload();
    const mask = t.R.find(n => n.props?.className === 'llm-logo-mask')[0];
    assert.equal(mask.props.style.maskImage, 'url(https://models.dev/logos/openai.svg)');

    const before = t.H.Image.instances.length;
    t.mount('other(Acme)');
    assert.equal(t.H.Image.instances.length, before, 'a provider models.dev does not know asks for no logo');
    assert.match(t.R.find(n => n.props?.className === 'llm-logo')[0].props.children, /A/);
});
