const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function setup({ providersList, onProviderModels, onListProviders, onSaveSettings, onCheckProvider, onProviderCredentials, onSaveCredentials }) {
    const timers = [];
    let nextTimerId = 1;
    let mounted = true;
    let renderedTree = null;

    // Minimal recursive React element renderer using real useState/useEffect/useRef per component instance key.
    const instances = new Map();
    let activeKey = null;
    let hookCursor = 0;
    let pendingEffects = [];

    function slotStore(key) {
        if (!instances.has(key)) instances.set(key, { hooks: [] });
        return instances.get(key).hooks;
    }

    const React = {
        Fragment: 'Fragment',
        useState(initial) {
            const hooks = slotStore(activeKey);
            const idx = hookCursor++;
            if (!(idx in hooks)) {
                hooks[idx] = { value: typeof initial === 'function' ? initial() : initial };
            }
            const slot = hooks[idx];
            const set = (next) => {
                const resolved = typeof next === 'function' ? next(slot.value) : next;
                if (!Object.is(resolved, slot.value)) {
                    slot.value = resolved;
                    renderAll();
                }
            };
            return [slot.value, set];
        },
        useRef(initial) {
            const hooks = slotStore(activeKey);
            const idx = hookCursor++;
            if (!(idx in hooks)) hooks[idx] = { current: initial };
            return hooks[idx];
        },
        useCallback(fn, deps) {
            const hooks = slotStore(activeKey);
            const idx = hookCursor++;
            const prev = hooks[idx];
            if (!prev || !deps || deps.some((d, i) => d !== prev.deps[i])) {
                hooks[idx] = { fn, deps };
            }
            return hooks[idx].fn;
        },
        useEffect(fn, deps) {
            const hooks = slotStore(activeKey);
            const idx = hookCursor++;
            const prev = hooks[idx];
            if (!prev || !deps || deps.some((d, i) => d !== prev.deps[i])) {
                const hookObj = hooks[idx] = { deps, cleanup: prev?.cleanup };
                pendingEffects.push(() => {
                    hookObj.cleanup?.();
                    hookObj.cleanup = fn();
                });
            }
        },
    };

    const jsx = (type, props) => ({ type, props: props ?? {} });
    const SolidSwitch = function SolidSwitch() { return null; };
    const SolidTabGroup = function SolidTabGroup(props) { return props.tabs.find(t => t.value === props.value)?.content ?? null; };
    const SolidPanel = function SolidPanel(props) { return jsx('div', { children: [props.header, props.children] }); };
    const SolidButton = function SolidButton(props) { return jsx('button', props); };
    const SolidMessage = function SolidMessage(props) { return jsx('div', { children: props.children }); };
    const SolidSpinner = function SolidSpinner() { return null; };
    const SolidTag = function SolidTag(props) { return jsx('span', props); };
    const SolidDialog = function SolidDialog() { return null; };
    const SolidSegmentedControl = function SolidSegmentedControl(props) { return jsx('div', props); };
    const SolidPasswordInput = function SolidPasswordInput(props) { return jsx('input', props); };
    const SolidAutocomplete = function SolidAutocomplete(props) { return jsx('input', props); };
    const passthrough = () => null;

    const api = {
        listProviders: (force) => onListProviders ? onListProviders(force) : Promise.resolve({ providers: providersList, canEdit: true }),
        checkProvider: (id) => onCheckProvider ? onCheckProvider(id) : Promise.resolve(providersList.find(p => p.id === id)),
        providerModels: (id) => onProviderModels ? onProviderModels(id) : Promise.resolve({ status: 'ok', models: [] }),
        providerSettings: () => Promise.resolve({ provider: 'codex', enabled: true, program_path: '', config_dir: '', program_name: 'codex', default_program: '', folder_choice: false, default_config_dir: '', canEdit: false }),
        saveProviderSettings: (id, ch) => onSaveSettings ? onSaveSettings(id, ch) : Promise.resolve({}),
        providerCredentials: (id) => onProviderCredentials ? onProviderCredentials(id)
            : Promise.resolve({ method: 'account', api_key_supported: true, several_keys: false, keys: [{ variable: 'OPENAI_API_KEY', label: 'OpenAI API key', saved: false, hint: '' }], problem: '', canEdit: true }),
        saveProviderCredentials: (id, ch) => onSaveCredentials ? onSaveCredentials(id, ch)
            : Promise.resolve({ method: ch.method || 'account', api_key_supported: true, several_keys: false, keys: [{ variable: 'OPENAI_API_KEY', label: 'OpenAI API key', saved: true, hint: '••••1234' }], problem: '', canEdit: true }),
        providerInstall: () => Promise.resolve({ phase: 'idle', message: '', button: false, canInstall: false }),
        startProviderInstall: () => Promise.resolve({}),
        cancelProviderInstall: () => Promise.resolve({}),
        installRunning: () => false,
        problem: (_e, fallback) => fallback,
    };

    const context = vm.createContext({
        console,
        Map,
        Set,
        Date,
        Promise,
        setTimeout(fn, delay) {
            const entry = { id: nextTimerId++, fn, delay, cleared: false };
            timers.push(entry);
            return entry.id;
        },
        clearTimeout(id) {
            const found = timers.find(t => t.id === id);
            if (found) found.cleared = true;
        },
        setInterval() { return 0; },
        clearInterval() {},
        navigator: {},
    });

    const pagePath = path.resolve(__dirname, '../src/routes/pages/admin/core/agent-providers/AgentProvidersPage.tsx');
    const source = ts.transpileModule(fs.readFileSync(pagePath, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;

    const exports = {};
    vm.runInContext(`(function(exports, require) { ${source}\n })`, context)(exports, (spec) => {
        if (spec === 'react') return React;
        if (spec === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: React.Fragment };
        if (spec === 'lucide-react') return { Check: passthrough, Copy: passthrough, ExternalLink: passthrough, RefreshCw: passthrough };
        if (spec.endsWith('/providers.css')) return {};
        if (spec.endsWith('/AgentProviderDropdown')) return { checkedAgo: () => 'just now' };
        if (spec.endsWith('/shad-cn-ui')) {
            return {
                SolidAutocomplete, SolidButton, SolidDialog, SolidDialogBody: passthrough, SolidDialogClose: passthrough,
                SolidDialogFooter: passthrough, SolidDialogHeader: passthrough, SolidDialogTitle: passthrough,
                SolidInput: passthrough, SolidMessage, SolidPanel, SolidPasswordInput, SolidSegmentedControl,
                SolidSpinner, SolidSwitch, SolidTabGroup, SolidTag,
            };
        }
        if (spec === './providersApi') return api;
        throw new Error(`Unexpected import: ${spec}`);
    });

    function expand(node, pathKey = 'root') {
        if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return node;
        if (Array.isArray(node)) return node.map((child, i) => expand(child, `${pathKey}[${i}]`));
        if (typeof node.type === 'function') {
            if (node.type === SolidSwitch || node.type === SolidButton) {
                return node;
            }
            const name = node.type.name || 'Comp';
            const prevKey = activeKey;
            const prevCursor = hookCursor;
            activeKey = `${pathKey}:${name}`;
            hookCursor = 0;
            const out = node.type(node.props);
            activeKey = prevKey;
            hookCursor = prevCursor;
            if (node.type === SolidTabGroup) {
                return { type: SolidTabGroup, props: node.props, rendered: expand(out, `${pathKey}:${name}`) };
            }
            return expand(out, `${pathKey}:${name}`);
        }
        return { type: node.type, props: { ...node.props, children: expand(node.props.children, pathKey) } };
    }

    function renderAll() {
        if (!mounted) return;
        pendingEffects = [];
        renderedTree = expand(jsx(exports.default, {}));
        const toRun = pendingEffects;
        pendingEffects = [];
        for (const run of toRun) run();
    }

    function collect(node, pred, out = []) {
        if (!node || typeof node !== 'object') return out;
        if (Array.isArray(node)) { node.forEach(n => collect(n, pred, out)); return out; }
        if (pred(node)) out.push(node);
        if (node.rendered) collect(node.rendered, pred, out);
        if (node.props?.children !== undefined) collect(node.props.children, pred, out);
        return out;
    }

    renderAll();

    return {
        renderAll,
        tree: () => renderedTree,
        switches: () => collect(renderedTree, n => n.type === SolidSwitch),
        tabGroups: () => collect(renderedTree, n => n.type === SolidTabGroup),
        findAll: (pred) => collect(renderedTree, pred),
        textContent: () => JSON.stringify(renderedTree),
        pendingTimers: () => timers.filter(t => !t.cleared),
        runNextTimer() {
            const idx = timers.findIndex(t => !t.cleared);
            if (idx === -1) return null;
            const [entry] = timers.splice(idx, 1);
            entry.fn();
            return entry.delay;
        },
        settle: async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); },
    };
}

test('Models tab stops polling with backoff after ~2 minutes instead of polling forever', async () => {
    let calls = 0;
    const env = setup({
        providersList: [{ id: 'codex', name: 'Codex', installed: true, enabled: true, checking: false }],
        onProviderModels: () => { calls++; return Promise.resolve({ status: 'checking', models: [] }); },
    });
    await env.settle();

    // Switch detail tabs to "models".
    const tabs = env.tabGroups()[0];
    assert.ok(tabs);
    tabs.props.onValueChange('models');
    await env.settle();

    const delays = [];
    for (let i = 0; i < 20; i++) {
        const nextDelay = env.runNextTimer();
        if (nextDelay === null) break;
        delays.push(nextDelay);
        await env.settle();
    }

    assert.equal(env.pendingTimers().length, 0, 'polling should stop instead of running forever');
    assert.ok(delays.length >= 5 && delays.length <= 15, `expected bounded backoff polls, got ${delays}`);
    assert.equal(delays[0], 1500);
    assert.equal(delays[1], 3000);
    assert.equal(delays[2], 6000);
    assert.equal(Math.max(...delays), 15000);
    assert.match(env.textContent(), /Still checking: try Check again later\./);
    assert.ok(calls >= 5);
});

test('on/off switch stays off when a stale background poll resolves while toggling', async () => {
    const deferred = () => {
        let resolve;
        const promise = new Promise(r => { resolve = r; });
        return { promise, resolve };
    };
    const stalePoll = deferred();
    const pendingSave = deferred();
    const pendingCheck = deferred();
    let listCalls = 0;

    const env = setup({
        onListProviders: () => {
            listCalls++;
            if (listCalls === 1) {
                return Promise.resolve({
                    providers: [{ id: 'codex', name: 'Codex', installed: true, enabled: true, checking: true }],
                    canEdit: true,
                });
            }
            return stalePoll.promise;
        },
        onSaveSettings: () => pendingSave.promise,
        onCheckProvider: () => pendingCheck.promise,
    });
    await env.settle();

    // Background checking poll starts (listCalls === 2) while codex is enabled: true.
    assert.equal(env.runNextTimer(), 1500);
    assert.equal(listCalls, 2);

    // Admin flips codex off while the stale background poll is still in flight.
    env.switches()[0].props.onChange(false);
    await env.settle();
    assert.equal(env.switches()[0].props.checked, false);

    // Stale background poll returns enabled: true; switch must stay off (no flicker).
    stalePoll.resolve({
        providers: [{ id: 'codex', name: 'Codex', installed: true, enabled: true, checking: true }],
        canEdit: true,
    });
    await env.settle();
    assert.equal(env.switches()[0].props.checked, false);

    // Finish saving & checking; subsequent poll reflects authoritative data cleanly.
    pendingSave.resolve({ enabled: false });
    await env.settle();
    pendingCheck.resolve({ id: 'codex', name: 'Codex', installed: true, enabled: false, checking: false });
    await env.settle();
    assert.equal(env.switches()[0].props.checked, false);
});

test('Sign-in tab switches to API key mode, saves a trimmed key, and re-checks the provider', async () => {
    const savedCalls = [];
    const checkedIds = [];
    const env = setup({
        providersList: [{ id: 'codex', name: 'Codex', installed: true, enabled: true, checking: false }],
        onCheckProvider: (id) => {
            checkedIds.push(id);
            return Promise.resolve({ id, name: 'Codex', installed: true, enabled: true, checking: false });
        },
        onSaveCredentials: (id, ch) => {
            savedCalls.push({ id, ch });
            return Promise.resolve({
                method: 'api_key',
                api_key_supported: true,
                several_keys: false,
                keys: [{ variable: 'OPENAI_API_KEY', label: 'OpenAI API key', saved: true, hint: '••••5678' }],
                problem: '',
                canEdit: true,
            });
        },
    });
    await env.settle();

    env.tabGroups()[0].props.onValueChange('sign-in');
    await env.settle();

    const seg = env.findAll(n => typeof n.props?.onChange === 'function' && Array.isArray(n.props?.options))[0];
    assert.ok(seg);
    seg.props.onChange('api_key');
    await env.settle();

    const input = env.findAll(n => n.props?.placeholder === 'Paste the key')[0];
    assert.ok(input);
    input.props.onChange({ target: { value: '  sk-proj-12345678  ' } });
    await env.settle();

    const form = env.findAll(n => n.type === 'form' && typeof n.props?.onSubmit === 'function')[0];
    assert.ok(form);
    form.props.onSubmit({ preventDefault() {} });
    await env.settle();

    assert.deepEqual(JSON.parse(JSON.stringify(savedCalls)),
        [{ id: 'codex', ch: { method: 'api_key', keys: { OPENAI_API_KEY: 'sk-proj-12345678' } } }]);
    assert.deepEqual(checkedIds, ['codex']);
    assert.match(env.textContent(), /••••5678/);
});
