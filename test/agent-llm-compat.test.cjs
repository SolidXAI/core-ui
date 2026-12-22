const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, sampleCatalog, plain } = require('./helpers/componentHarness.cjs');

// Two older places read the same setting as the new tab. They must not undo what the tab saves.

test('the Agent editor does not offer a provider\'s switched-off models, but keeps the ones already chosen', () => {
    const H = createHarness({ catalog: sampleCatalog() });
    const { buildModelOptions } = H.load('routes/pages/admin/core/agentModelOptions.ts');
    const providers = {
        openai: { type: 'openai', apiKey: 'sk', disabledModels: ['gpt-4o'] },
        anthropic: { type: 'anthropic', apiKey: '' },
        deepseek: { type: 'openai-compatible', apiKey: 'ds' },
    };
    const values = options => plain(options.map(o => o.value));

    assert.deepEqual(values(buildModelOptions(providers, {}, sampleCatalog(), [])), ['openai:gpt-5', 'deepseek:deepseek-reasoner', 'deepseek:deepseek-chat'],
        'GPT-4o is off, and Anthropic has no key');

    const kept = buildModelOptions(providers, { Reasoning: { providerId: 'openai', model: 'gpt-4o' } }, sampleCatalog(), ['openai:gpt-4o']);
    assert.deepEqual(values(kept).slice(0, 2), ['openai:gpt-4o', 'openai:gpt-5'], 'a model switched off is still offered where it is already in use');
    assert.deepEqual(plain(kept[0].note), 'Reasoning model in AI settings');

    const none = buildModelOptions({ openai: { type: 'openai', apiKey: 'sk' } }, {}, sampleCatalog(), []);
    assert.deepEqual(values(none), ['openai:gpt-5', 'openai:gpt-4o'], 'nothing off: every model, as before');
    assert.deepEqual(values(buildModelOptions({ openai: { type: 'openai', apiKey: 'sk', disabledModels: 'nonsense' } }, {}, sampleCatalog(), [])), ['openai:gpt-5', 'openai:gpt-4o'], 'a malformed list is ignored');
});

test('editing a provider on the Settings screen keeps the models switched off on the Providers page', () => {
    const H = createHarness({ catalog: sampleCatalog() });
    const { ProvidersTab } = H.load('components/common/SolidSettings/LlmSettings/AiModelConfigTab.tsx');
    const R = H.runtime;
    const changes = [];
    const providers = { groq: { type: 'openai-compatible', apiKey: 'old-key', baseUrl: 'https://api.groq.com/openai/v1', disabledModels: ['m1', 'm2'] } };
    R.mount(ProvidersTab, { providers, onProvidersChange: next => changes.push(plain(next)) });

    // OpenAI and Anthropic are always listed first, so groq is the third row.
    R.find(n => n.type === 'tr' && n.props.className === 'solid-table-row-hover')[2].props.onClick();
    assert.equal(R.find(n => n.type === 'Dialog').length, 1, 'the edit dialog is open');
    R.find(n => n.type === 'SolidInput' && n.props.type === 'password')[0].props.onChange({ target: { value: 'new-key' } });
    R.find(n => n.type === 'SolidButton' && [].concat(n.props.children).join('').trim() === 'Save')[0].props.onClick();

    assert.equal(changes.length, 1);
    assert.equal(changes[0].groq.apiKey, 'new-key');
    assert.deepEqual(changes[0].groq.disabledModels, ['m1', 'm2'], 'the switched-off models survive the edit');
    assert.equal(changes[0].groq.baseUrl, 'https://api.groq.com/openai/v1');
});
