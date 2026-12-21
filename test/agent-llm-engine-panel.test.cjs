const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const KEY = 'solidXGenAiCodeBuilderConfig';
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const SAVED = JSON.stringify({ models: { default: { providerId: 'google', model: 'gemini' }, fast: {} }, providers: {} });

function load(file, require) {
    const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const exports = {};
    vm.runInNewContext(`(function(exports, require) { ${source}\n })`, { console, FormData, CustomEvent: class {} })(exports, require);
    return exports;
}

/** The panel, mounted with a tiny hooks runtime: `render()` runs it again after each state change. */
function mount({ settings, bulkUpdate = async () => ({ statusCode: 200 }), widget = function Editor() {} }) {
    const hooks = []; let cursor = 0;
    const toasts = [], saves = []; let refetched = 0, announced = 0;
    let response = { data: settings };
    const React = {
        useState(initial) {
            const i = cursor++;
            if (!(i in hooks)) hooks[i] = { value: initial };
            const slot = hooks[i];
            return [slot.value, next => { slot.value = typeof next === 'function' ? next(slot.value) : next; render(); }];
        },
        useMemo(fn) { cursor++; return fn(); },
    };
    const payload = load('../src/helpers/settingsPayload.ts', () => ({}));
    class FormDataStub { constructor() { this.entries = {}; } append(k, v) { this.entries[k] = v; } }
    const el = (type, props) => ({ type, props: props ?? {} });
    const Panel = (name) => function () { return null; };
    const stubs = {
        react: React,
        'react/jsx-runtime': { jsx: el, jsxs: el, Fragment: 'Fragment' },
        'react-redux': { useDispatch: () => action => toasts.push(action) },
        '../../../../../helpers/settingsPayload': payload,
        '../../../../../helpers/registry': { getExtensionComponent: name => name === 'solidXGenAiCodeBuilderConfigWidget' ? widget : null },
        '../../../../../constants/error-messages': { ERROR_MESSAGES: { FAILED: 'Failed', SOMETHING_WRONG: 'Something went wrong' } },
        '../../../../../redux/features/toastSlice': { showToast: p => p },
        '../../../../../redux/api/solidSettingsApi': {
            useGetSolidSettingsQuery: () => ({ data: response, isLoading: false, isError: false, refetch: async () => { refetched++; } }),
            useBulkUpdateSolidSettingsMutation: () => [args => ({ unwrap: async () => { saves.push(args.data.entries); return bulkUpdate(args); } })],
        },
        '../../../../../components/shad-cn-ui': { SolidButton: Panel('Button'), SolidMessage: Panel('Message'), SolidPanel: Panel('Panel'), SolidSpinner: Panel('Spinner') },
    };
    const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/routes/pages/admin/core/agent-providers/LlmEngineSetupPanel.tsx'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const exports = {};
    vm.runInNewContext(`(function(exports, require) { ${source}\n })`, {
        console, FormData: FormDataStub, window: { dispatchEvent() { announced++; } }, CustomEvent: class {},
    })(exports, spec => { if (spec in stubs) return stubs[spec]; throw new Error(`Unexpected import: ${spec}`); });

    let tree;
    function render() { cursor = 0; tree = exports.LlmEngineSetupPanel(); }
    render();
    const find = (node, pred, out = []) => {
        if (!node || typeof node !== 'object') return out;
        if (Array.isArray(node)) { node.forEach(n => find(n, pred, out)); return out; }
        if (pred(node)) out.push(node);
        for (const v of Object.values(node.props ?? {})) find(v, pred, out);
        return out;
    };
    const text = () => JSON.stringify(tree);
    return {
        tree: () => tree, text, toasts, saves, refetched: () => refetched, announced: () => announced,
        editor: () => find(tree, n => n.type === widget)[0],
        saveButton: () => find(tree, n => n.props?.children === 'Save' && n.props?.type === 'button')[0],
    };
}

const row = (over = {}) => ({ moduleName: 'solid-core', key: KEY, value: SAVED, level: 'system-admin-editable', encrypted: true,
    label: 'LLM Engine Setup', helpText: 'Structured AI builder configuration.', controlType: 'custom',
    settingsWidget: 'solidXGenAiCodeBuilderConfigWidget', editable: true, ...over });

test('shows the same editor as the Settings screen, with Save off until something changes', () => {
    const env = mount({ settings: [row()] });
    const editor = env.editor();
    assert.ok(editor, 'the registered editor is shown');
    assert.equal(editor.props.value, SAVED);
    assert.equal(editor.props.editable, true);
    assert.equal(env.saveButton().props.disabled, true);
});

test('saves only this setting, as the Settings screen does, and clears the draft afterwards', async () => {
    const env = mount({ settings: [row()] });
    const edited = { models: { default: { providerId: 'openai', model: 'gpt' }, fast: {} }, providers: { openai: { apiKey: 'k' } } };
    env.editor().props.updateValue(KEY, edited);
    assert.equal(env.editor().props.value, edited, 'the editor shows what was typed');
    assert.equal(env.saveButton().props.disabled, false);

    env.saveButton().props.onClick();
    await settle();

    assert.equal(env.saves.length, 1);
    assert.deepEqual(JSON.parse(env.saves[0].settings), [{ key: KEY, value: JSON.stringify(edited), type: 'system' }]);
    assert.equal(env.toasts.at(-1).severity, 'success');
    assert.equal(env.announced(), 1, 'the rest of the app is told settings changed');
    assert.equal(env.refetched(), 1);
    assert.equal(env.editor().props.value, SAVED, 'back to what is stored (the mocked server still holds the old value)');
    assert.equal(env.saveButton().props.disabled, true);
});

test('a failed save keeps the draft and says so', async () => {
    const env = mount({ settings: [row()], bulkUpdate: async () => { throw { data: { message: 'Not allowed' } }; } });
    const edited = { models: {}, providers: { x: {} } };
    env.editor().props.updateValue(KEY, edited);
    env.saveButton().props.onClick();
    await settle();
    assert.equal(env.toasts.at(-1).severity, 'error');
    assert.equal(env.toasts.at(-1).detail, 'Not allowed');
    assert.equal(env.editor().props.value, edited, 'what was typed is not lost');
    assert.equal(env.saveButton().props.disabled, false, 'it can be tried again');
});

test('someone core does not give the setting to sees a note, not an editor', () => {
    const env = mount({ settings: [{ moduleName: 'solid-core', key: 'appTitle', value: 'x', level: 'system-admin-editable', editable: true }] });
    assert.equal(env.editor(), undefined);
    assert.match(env.text(), /shown only to administrators/);
});

test('a setting that is read only is not offered for editing', () => {
    const env = mount({ settings: [row({ editable: false })] });
    assert.equal(env.editor(), undefined);
    assert.match(env.text(), /read only/);
    assert.equal(env.saveButton().props.disabled, true);
});
