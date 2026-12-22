const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const KEY = 'solidXGenAiCodeBuilderConfig';
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const plain = value => JSON.parse(JSON.stringify(value));
const SAVED = JSON.stringify({ models: { default: { providerId: 'groq', model: 'llama' }, fast: {} }, providers: { groq: { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x/v1' } } });

function load(file, require) {
    const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const mod = {};
    return { mod, run: context => vm.runInNewContext(`(function(exports, require) { ${source}\n })`, context)(mod, require) };
}

/** The panel, mounted with a tiny hooks runtime: `render()` runs it again after each state change. */
function mount({ settings, bulkUpdate = async () => ({ statusCode: 200 }) }) {
    const hooks = []; let cursor = 0;
    const toasts = [], saves = [], events = []; let refetched = 0;
    const response = { data: settings };
    const React = {
        useState(initial) {
            const i = cursor++;
            if (!(i in hooks)) hooks[i] = { value: initial };
            const slot = hooks[i];
            return [slot.value, next => { slot.value = typeof next === 'function' ? next(slot.value) : next; render(); }];
        },
        useRef(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = { current: initial }; return hooks[i]; },
        useMemo(fn) { cursor++; return fn(); },
    };
    const payload = load('../src/helpers/settingsPayload.ts', () => ({}));
    payload.run({ console });
    const llm = load('../src/routes/pages/admin/core/agent-providers/llm/llmConfig.ts', () => { throw new Error('no run-time imports expected'); });
    llm.run({ console });
    class FormDataStub { constructor() { this.entries = {}; } append(k, v) { this.entries[k] = v; } }
    const el = (type, props) => ({ type, props: props ?? {} });
    const Marker = name => function () { return null; };
    const LlmProvidersView = Marker('LlmProvidersView');
    const stubs = {
        react: React,
        'react/jsx-runtime': { jsx: el, jsxs: el, Fragment: 'Fragment' },
        'react-redux': { useDispatch: () => action => toasts.push(action) },
        '../../../../../helpers/settingsPayload': payload.mod,
        '../../../../../constants/error-messages': { ERROR_MESSAGES: { FAILED: 'Failed', SOMETHING_WRONG: 'Something went wrong' } },
        '../../../../../redux/features/toastSlice': { showToast: p => p },
        '../../../../../redux/api/solidSettingsApi': {
            useGetSolidSettingsQuery: () => ({ data: response, isLoading: false, isError: false, refetch: async () => { refetched++; } }),
            useBulkUpdateSolidSettingsMutation: () => [args => ({ unwrap: async () => { saves.push(args.data.entries); return bulkUpdate(args); } })],
        },
        '../../../../../components/shad-cn-ui': { SolidMessage: Marker('Message'), SolidSpinner: Marker('Spinner') },
        './llm/LlmProvidersView': { LlmProvidersView },
        './llm/llmConfig': llm.mod,
    };
    const panel = load('../src/routes/pages/admin/core/agent-providers/LlmEngineSetupPanel.tsx', spec => { if (spec in stubs) return stubs[spec]; throw new Error(`Unexpected import: ${spec}`); });
    panel.run({ console, FormData: FormDataStub, CustomEvent: class { constructor(name) { this.name = name; } }, window: { dispatchEvent: e => events.push(e.name) } });

    let tree;
    function render() { cursor = 0; tree = panel.mod.LlmEngineSetupPanel(); }
    render();
    const find = (node, pred, out = []) => {
        if (!node || typeof node !== 'object') return out;
        if (Array.isArray(node)) { node.forEach(n => find(n, pred, out)); return out; }
        if (pred(node)) out.push(node);
        for (const v of Object.values(node.props ?? {})) find(v, pred, out);
        return out;
    };
    return {
        toasts, saves, events, refetched: () => refetched, text: () => JSON.stringify(tree),
        view: () => find(tree, n => n.type === LlmProvidersView)[0],
    };
}

const row = (over = {}) => ({ moduleName: 'solid-core', key: KEY, value: SAVED, level: 'system-admin-editable', encrypted: true,
    label: 'LLM Engine Setup', controlType: 'custom', settingsWidget: 'solidXGenAiCodeBuilderConfigWidget', editable: true, ...over });
const withProvider = (config, key, entry) => ({ ...config, providers: { ...config.providers, [key]: entry } });

test('shows the stored config as provider cards, with the two built-in providers added', () => {
    const env = mount({ settings: [row()] });
    const view = env.view();
    assert.ok(view, 'the providers view is shown');
    assert.deepEqual(plain(Object.keys(view.props.config.providers)), ['openai', 'anthropic', 'groq']);
    assert.equal(view.props.config.models.default.model, 'llama');
    assert.equal(view.props.canEdit, true);
    assert.equal(view.props.saving, false);
});

test('a change is saved at once: only this setting, as the Settings screen does, then announced and refetched', async () => {
    const env = mount({ settings: [row()] });
    const next = withProvider(env.view().props.config, 'deepseek', { type: 'openai-compatible', apiKey: 'sk-1', baseUrl: 'https://api.deepseek.com' });

    const saved = await env.view().props.onCommit(next, { message: 'Provider saved' });

    assert.equal(saved, true);
    assert.equal(env.saves.length, 1);
    assert.deepEqual(plain(JSON.parse(env.saves[0].settings)), [{ key: KEY, value: JSON.stringify(next), type: 'system' }]);
    assert.deepEqual(plain(env.toasts.at(-1)), { severity: 'success', summary: 'Updated', detail: 'Provider saved' });
    assert.deepEqual(plain(env.events), ['solid:settings-updated']);
    assert.equal(env.refetched(), 1);
    assert.equal(env.view().props.saving, false);
    assert.equal(JSON.parse(env.saves[0].settings)[0].type, 'system');
});

test('a model switch is saved without a message', async () => {
    const env = mount({ settings: [row()] });
    await env.view().props.onCommit(withProvider(env.view().props.config, 'groq', { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x/v1', disabledModels: ['m'] }), { quiet: true });
    assert.equal(env.saves.length, 1);
    assert.equal(env.toasts.length, 0);
});

test('while a save runs the change is shown as saved, and a second change waits for it', async () => {
    let release;
    const env = mount({ settings: [row()], bulkUpdate: () => new Promise(resolve => { release = () => resolve({ statusCode: 200 }); }) });
    const first = withProvider(env.view().props.config, 'a', { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://a' });
    const running = env.view().props.onCommit(first);
    await settle();
    assert.equal(env.view().props.saving, true);
    assert.ok('a' in env.view().props.config.providers, 'the change shows at once');
    const second = await env.view().props.onCommit(withProvider(first, 'b', { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://b' }));
    assert.equal(second, false, 'refused while the first runs');
    assert.equal(env.saves.length, 1);
    release();
    assert.equal(await running, true);
    assert.equal(env.view().props.saving, false);
    assert.ok(!('a' in env.view().props.config.providers), 'back to what is stored (the mocked server still holds the old value)');
});

test('a failed save brings the stored config back and says why', async () => {
    const env = mount({ settings: [row()], bulkUpdate: async () => { throw { data: { message: 'Not allowed' } }; } });
    const next = withProvider(env.view().props.config, 'x', { type: 'openai-compatible', apiKey: 'k', baseUrl: 'https://x' });
    assert.equal(await env.view().props.onCommit(next), false);
    assert.deepEqual(plain(env.toasts.at(-1)), { severity: 'error', summary: 'Failed', detail: 'Not allowed' });
    assert.ok(!('x' in env.view().props.config.providers));
    assert.equal(env.view().props.saving, false);
    assert.equal(await env.view().props.onCommit(next), false, 'and a new try is possible');
    assert.equal(env.saves.length, 2);
});

test('someone core does not give the setting to sees a note, not the providers', () => {
    const env = mount({ settings: [{ moduleName: 'solid-core', key: 'appTitle', value: 'x', level: 'system-admin-editable', editable: true }] });
    assert.equal(env.view(), undefined);
    assert.match(env.text(), /shown only to administrators/);
});

test('a read only setting shows the providers but saves nothing', async () => {
    const env = mount({ settings: [row({ editable: false })] });
    assert.match(env.text(), /read only/);
    assert.equal(env.view().props.canEdit, false);
    assert.equal(await env.view().props.onCommit(env.view().props.config), false);
    assert.equal(env.saves.length, 0);
});
