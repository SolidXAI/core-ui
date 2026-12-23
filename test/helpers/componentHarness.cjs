/**
 * A tiny React runtime and module loader for testing components without a browser or a bundler.
 *
 * Real source files (.ts / .tsx under src/) are transpiled and run, so a test exercises the component's own code and the
 * files it imports from the project. Only what cannot run here is replaced: React itself (a small runtime with useState,
 * useRef, useMemo, useCallback, useEffect), the SolidX component library (every component becomes a plain element that
 * keeps its props, so a test can read them and call onClick / onChange), icons, and the models.dev hook (given a catalog).
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const SRC = path.resolve(__dirname, '../../src');

const OPTIONS = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX };

function createRuntime() {
    const store = new Map();
    let activeKey = null, cursor = 0, effectQueue = [], tree = null, root = null, rendering = false, dirty = false;
    const hooksOf = key => { if (!store.has(key)) store.set(key, []); return store.get(key); };
    const sameDeps = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

    const React = {
        Fragment: 'Fragment',
        useState(initial) {
            const hooks = hooksOf(activeKey), i = cursor++;
            if (!(i in hooks)) hooks[i] = { value: typeof initial === 'function' ? initial() : initial };
            const slot = hooks[i];
            return [slot.value, next => {
                const value = typeof next === 'function' ? next(slot.value) : next;
                if (!Object.is(value, slot.value)) { slot.value = value; render(); }
            }];
        },
        useRef(initial) { const hooks = hooksOf(activeKey), i = cursor++; if (!(i in hooks)) hooks[i] = { current: initial }; return hooks[i]; },
        useMemo(fn, deps) {
            const hooks = hooksOf(activeKey), i = cursor++, prev = hooks[i];
            if (!prev || !sameDeps(prev.deps, deps)) hooks[i] = { value: fn(), deps };
            return hooks[i].value;
        },
        useCallback(fn, deps) { return React.useMemo(() => fn, deps); },
        useEffect(fn, deps) {
            const hooks = hooksOf(activeKey), i = cursor++, prev = hooks[i];
            if (!prev || !deps || !sameDeps(prev.deps, deps)) {
                const slot = hooks[i] = { deps, cleanup: prev?.cleanup };
                effectQueue.push(() => { slot.cleanup?.(); slot.cleanup = fn(); });
            }
        },
    };

    React.default = React;   // for `import React from "react"`

    const jsx = (type, props, key) => ({ type, props: props ?? {}, key });

    function expand(node, pathKey) {
        if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return node;
        if (Array.isArray(node)) return node.map((child, i) => expand(child, `${pathKey}[${child?.key ?? i}]`));
        if (typeof node.type === 'function') {
            const name = node.type.name || 'Component';
            const savedKey = activeKey, savedCursor = cursor;
            activeKey = `${pathKey}:${name}`; cursor = 0;
            const out = node.type(node.props);
            activeKey = savedKey; cursor = savedCursor;
            return expand(out, `${pathKey}:${name}`);
        }
        return { type: node.type, props: { ...node.props, children: expand(node.props.children, `${pathKey}/${typeof node.type === 'string' ? node.type : 'x'}`) } };
    }

    function render() {
        if (rendering) { dirty = true; return; }
        rendering = true;
        let guard = 0;
        do {
            dirty = false; cursor = 0; effectQueue = [];
            tree = expand(jsx(root.type, root.props), 'root');
            const run = effectQueue; effectQueue = [];
            for (const effect of run) effect();
        } while (dirty && ++guard < 50);
        rendering = false;
    }

    const walk = (node, visit) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(child => walk(child, visit)); return; }
        visit(node);
        walk(node.props?.children, visit);
    };

    return {
        React, jsx,
        mount(type, props) { root = { type, props }; render(); },
        setProps(props) { root.props = props; render(); },
        /** Change some of the root component's props and render again. */
        update(patch) { root.props = { ...root.props, ...patch }; render(); },
        tree: () => tree,
        find(pred, from = tree) { const out = []; walk(from, node => { if (pred(node)) out.push(node); }); return out; },
        text() { const out = []; const collect = node => { if (typeof node === 'string' || typeof node === 'number') out.push(String(node)); else if (Array.isArray(node)) node.forEach(collect); else if (node && typeof node === 'object') collect(node.props?.children); }; collect(tree); return out.join(' ').replace(/\s+/g, ' '); },
    };
}

/** The SolidX components as plain elements that keep their props. Dialogs render their content only while open. */
function uiStubs(jsx) {
    const el = name => name;
    const dialog = function SolidDialog({ open, onOpenChange, children }) { return open ? jsx('Dialog', { onOpenChange, children }) : null; };
    const confirm = function SolidConfirmDialog(props) { return props.open ? jsx('ConfirmDialog', { ...props, children: [props.message] }) : null; };
    return {
        SolidButton: el('SolidButton'), SolidInput: el('SolidInput'), SolidPasswordInput: el('SolidPasswordInput'), SolidSwitch: el('SolidSwitch'),
        SolidTag: el('SolidTag'), SolidMessage: el('SolidMessage'), SolidSpinner: el('SolidSpinner'), SolidTextarea: el('SolidTextarea'), SolidAutocomplete: el('Autocomplete'),
        SolidDialog: dialog, SolidDialogHeader: el('DialogHeader'), SolidDialogTitle: el('DialogTitle'), SolidDialogBody: el('DialogBody'),
        SolidDialogFooter: el('DialogFooter'), SolidConfirmDialog: confirm,
    };
}

/** What the Settings screen's file exports that the new components use (the same values), with the select as an element. */
function settingsTabStub() {
    return {
        PROVIDER_TYPE_OPTIONS: [
            { label: 'OpenAI', value: 'openai' }, { label: 'Anthropic', value: 'anthropic' }, { label: 'OpenAI Compatible', value: 'openai-compatible' },
            { label: 'Anthropic Compatible', value: 'anthropic-compatible' }, { label: 'Amazon Bedrock', value: 'bedrock' },
        ],
        COMPATIBLE_TYPES: ['openai-compatible', 'anthropic-compatible'],
        BEDROCK_TYPE: 'bedrock',
        BEDROCK_DEFAULT_NAME: 'amazon-bedrock',
        BUILT_IN_TYPES: ['openai', 'anthropic'],
        toOtherProviderKey: name => `other(${name.trim()})`,
        SearchableSettingsSelect: 'Select',
    };
}

/**
 * Builds a loader. `catalog` is the models.dev catalog the hook returns; `catalogState` can set `loading` / `error`.
 * Returns { runtime, load(file), catalogState }, where `load` runs a real source file (path relative to src/).
 */
function createHarness({ catalog = {} } = {}) {
    const runtime = createRuntime();
    const catalogState = { catalog, loading: false, error: null };
    const cache = new Map();
    let hooksStub;

    class FakeImage {
        constructor() { FakeImage.instances.push(this); }
        set src(value) { this.url = value; }
        get src() { return this.url; }
    }
    FakeImage.instances = [];

    const stubFor = spec => {
        if (spec === 'react') return runtime.React;
        if (spec === 'react/jsx-runtime') return { jsx: runtime.jsx, jsxs: runtime.jsx, Fragment: 'Fragment' };
        if (spec === 'lucide-react') return { Plus: () => null, Search: () => null };
        if (spec.endsWith('/shad-cn-ui')) return uiStubs(runtime.jsx);
        if (spec.endsWith('/LlmSettings/AiModelConfigTab')) return settingsTabStub();
        if (spec.endsWith('/hooks/useModelsDevModels')) return hooksStub;
        return undefined;
    };

    function loadFile(file) {
        if (cache.has(file)) return cache.get(file);
        const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: OPTIONS }).outputText;
        const mod = {};
        cache.set(file, mod);
        const context = vm.createContext({ console, Image: FakeImage, Set, Map, JSON, Object, Array, Promise });
        const resolve = (spec, from) => {
            const stub = stubFor(spec);
            if (stub !== undefined) return stub;
            if (!spec.startsWith('.')) throw new Error(`Unexpected import "${spec}" from ${path.relative(SRC, from)}`);
            const base = path.resolve(path.dirname(from), spec);
            const found = [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find(candidate => fs.existsSync(candidate));
            if (!found) throw new Error(`Cannot find "${spec}" from ${path.relative(SRC, from)}`);
            return loadFile(found);
        };
        vm.runInContext(`(function(exports, require) { ${source}\n })`, context)(mod, spec => resolve(spec, file));
        return mod;
    }

    // The real hook file supplies getModelsDevModels (pure); the hooks themselves read the test's catalog.
    const realHooks = loadFile(path.join(SRC, 'hooks/useModelsDevModels.ts'));
    hooksStub = {
        getModelsDevModels: realHooks.getModelsDevModels,
        useModelsDevCatalog: () => ({ catalog: catalogState.catalog, loading: catalogState.loading, error: catalogState.error }),
        useModelsDevModels: ids => {
            const key = ids.filter(Boolean).join('|');
            return {
                models: key && !catalogState.loading ? realHooks.getModelsDevModels(catalogState.catalog, key.split('|')) : [],
                loading: !!key && catalogState.loading, error: catalogState.error,
            };
        },
    };

    return { runtime, catalogState, Image: FakeImage, load: rel => loadFile(path.join(SRC, rel)) };
}

const model = (id, over = {}) => ({ id, name: id, tool_call: true, modalities: { input: ['text'], output: ['text'] }, release_date: '2026-01-01', ...over });
/** A small models.dev catalog: two native providers, one OpenAI-compatible with a base URL, one with its own adapter, one without models. */
const sampleCatalog = () => ({
    openai: { name: 'OpenAI', npm: '@ai-sdk/openai', doc: 'https://platform.openai.com/docs', models: {
        'gpt-5': model('gpt-5', { name: 'GPT-5', reasoning: true, limit: { context: 400000 }, release_date: '2026-03-01' }),
        'gpt-4o': model('gpt-4o', { name: 'GPT-4o', limit: { context: 128000 } }),
    } },
    anthropic: { name: 'Anthropic', npm: '@ai-sdk/anthropic', doc: 'https://docs.anthropic.com', models: { 'claude-opus': model('claude-opus', { name: 'Claude Opus', limit: { context: 1000000 } }) } },
    deepseek: { name: 'DeepSeek', npm: '@ai-sdk/openai-compatible', api: 'https://api.deepseek.com', doc: 'https://api-docs.deepseek.com', models: {
        'deepseek-chat': model('deepseek-chat'), 'deepseek-reasoner': model('deepseek-reasoner', { reasoning: true, release_date: '2026-02-01' }),
    } },
    mistral: { name: 'Mistral', npm: '@ai-sdk/mistral', models: { 'mistral-large': model('mistral-large') } },
    groq: { name: 'Groq', npm: '@ai-sdk/groq', models: {} },
});

const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };

module.exports = { createHarness, sampleCatalog, plain, settle };
