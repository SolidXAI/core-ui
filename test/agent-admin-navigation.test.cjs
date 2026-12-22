const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the host's rendered chat props and the real message/completion methods,
// with React, socket and DOM boundaries kept in memory.
function setup(initialPath = '/admin/core/sales/order/list') {
    const root = path.resolve(__dirname, '../src');
    const cache = new Map();
    let pathname = initialPath, cursor = 0, chat;
    const hooks = [], effects = [], navigations = [], refreshes = [];
    const storage = new Map();
    const state = { sessionId: 'host-session', mode: 'compact', connection: 'open', items: [] };
    const react = {
        useRef(value) { const i = cursor++; return hooks[i] ??= { current: value }; },
        useState(value) { const i = cursor++; hooks[i] ??= { value: typeof value === 'function' ? value() : value }; return [hooks[i].value, () => {}]; },
        useMemo(fn) { cursor++; return fn(); },
        useCallback(fn) { cursor++; return fn; },
        useEffect(fn, deps) {
            const i = cursor++, previous = hooks[i];
            if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
                previous?.cleanup?.();
                hooks[i] = { deps };
                effects.push(() => { hooks[i].cleanup = fn(); });
            }
        },
    };
    const noOp = () => {};
    const dom = { addEventListener: noOp, removeEventListener: noOp };
    const globals = { AbortController, URL, URLSearchParams, TextEncoder, HTMLElement: class {}, queueMicrotask, console: { log: noOp, error: console.error },
        localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
        window: { ...dom, innerWidth: 1200, dispatchEvent: noOp },
        document: { ...dom, body: { classList: { toggle: noOp, remove: noOp } },
            documentElement: { style: { setProperty: noOp } } },
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    };
    const Chat = () => {};
    const overrides = {
        react,
        'react/jsx-runtime': { jsx: (type, props) => { if (type === Chat) chat = props; return { type, props }; }, jsxs: (type, props) => ({ type, props }) },
        'react-redux': { useDispatch: () => noOp, useSelector: fn => fn({ solidAgent: state }) },
        'react-router': { useNavigate: () => target => navigations.push(target), useLocation: () => ({ pathname }) },
        'lucide-react': { Sparkles: noOp },
    };
    const localOverrides = {
        'components/core/solid-agent/SolidAgentChat.tsx': { SolidAgentChat: Chat },
        'components/core/solid-agent/useAgentAvailability.ts': { useAgentAvailability: () => ({ ready: true, enabled: true, launcherEnabled: true, canUse: true, agentUrl: 'https://hub.example' }) },
        'redux/features/agentSlice.ts': new Proxy({}, { get: (_, type) => payload => ({ type, payload }) }),
        'redux/api/solidEntityApi.tsx': { createSolidEntityApi: () => ({ useGetSolidEntitiesQuery: () => ({ data: { records: [{ name: 'solidx-native', title: 'Solid Native' }] } }) }) },
        'helpers/adminViewRefresh.ts': { requestAdminViewRefresh: request => refreshes.push(request) },
        'helpers/registry.ts': { getAgentChatWidgetCatalog: () => [] },
        'redux/store/solidEntityApiPool.ts': { getSolidStoreDispatch: () => noOp },
        'components/core/solid-agent/client/agentSocket.ts': { AgentSocket: class {
            currentSessionId = 'host-session';
            constructor(_url, initialSessionId) { this.initialSessionId = initialSessionId; }
            onEvent() { return noOp; } onStatus() { return noOp; } onSent() { return noOp; } onDiscarded() { return noOp; } accepting = true;
            setOnSessionExpired() {} connect() {} send(frame) { this.sent = frame; }
        } },
        'components/core/solid-agent/client/agentAuth.ts': { isExternalAgentAuth: () => false },
        'components/core/solid-agent/client/agentRest.ts': {},
        'components/core/solid-agent/client/agentAttachmentMedia.ts': {},
        'components/core/solid-agent/client/agentBrowser.ts': { AgentBrowserChannel: class { handle() { return false; } } },
    };
    const context = vm.createContext(globals);
    function load(file) {
        file = path.resolve(file);
        const relative = path.relative(root, file);
        if (localOverrides[relative]) return localOverrides[relative];
        if (file.endsWith('.css')) return { default: {} };
        if (cache.has(file)) return cache.get(file);
        const exports = {};
        cache.set(file, exports);
        const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
            module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX,
        } }).outputText;
        vm.runInContext(`(function(exports, require) { ${source}\n })`, context, { filename: file })(exports, function(specifier) {
            if (overrides[specifier]) return overrides[specifier];
            if (!specifier.startsWith('.')) return require(specifier);
            const base = path.resolve(path.dirname(file), specifier);
            const resolved = [base, `${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate));
            if (!resolved) throw new Error(`Missing module ${specifier}`);
            return load(resolved);
        });
        return exports;
    }
    const Host = load(path.join(root, 'components/core/solid-agent/SolidAgentHost.tsx')).default;
    const { AgentRuntime } = load(path.join(root, 'components/core/solid-agent/client/agentRuntime.ts'));
    function createRuntime(host = false, url = 'https://hub.example?agentName=solidx-native', persist = false) {
        return new AgentRuntime(url, noOp, () => state, 'agentHub', persist, undefined, 'solidx-native', host);
    }
    const runtime = createRuntime(true);
    function render(nextPath = pathname) {
        pathname = nextPath; cursor = 0;
        Host();
        effects.splice(0).forEach(effect => effect());
        return chat;
    }
    function complete(payload, sessionId = state.sessionId) {
        runtime.socket.currentSessionId = sessionId;
        runtime.handleFrame({ type: 'turn_complete', data: { content: JSON.stringify({
            widgetName: 'navigation-intent', data: { schemaVersion: 1, kind: 'navigation', domain: 'solidx.admin', payload },
        }) } });
    }
    return { render, runtime, createRuntime, complete, navigations, refreshes, storage,
        module: relative => load(path.join(root, relative)),
        json: value => vm.runInContext(`JSON.parse(${JSON.stringify(JSON.stringify(value))})`, context) };
}

test('Solid Native sends current list and record context through message_context', async () => {
    const env = setup();
    let chat = env.render();
    assert.equal(chat.agentRuntime, 'agentHub');
    assert.equal(chat.agentName, 'solidx-native');
    const beforeSend = chat.beforeSend;
    await env.runtime.sendMessage('Refresh this list', {}, [], undefined, chat.beforeSend);
    let sent = env.runtime.socket.sent;
    assert.equal(sent.content, 'Refresh this list');
    assert.deepEqual(JSON.parse(JSON.stringify(sent.message_context.namespaces['solidx.admin'].context)),
        { moduleName: 'sales', modelName: 'order', viewName: 'list' });
    chat = env.render('/admin/core/sales/customer-order/form/42');
    await env.runtime.sendMessage('Open this record', {}, [], undefined, beforeSend);
    sent = env.runtime.socket.sent;
    assert.deepEqual(JSON.parse(JSON.stringify(sent.message_context.namespaces['solidx.admin'].context)),
        { moduleName: 'sales', modelName: 'customerOrder', viewName: 'form', modelId: '42' });
    const cancelled = new AbortController();
    cancelled.abort();
    await assert.rejects(chat.beforeSend({}, cancelled.signal), /cancelled/);
    chat = env.render('/admin');
    await env.runtime.sendMessage('Hello', {}, [], undefined, chat.beforeSend);
    assert.equal(env.runtime.socket.sent.message_context, undefined);
    // Another chat without this host's callback receives no admin page contribution.
    env.render('/admin/core/sales/order/list');
    await env.runtime.sendMessage('Hello from an embed', {});
    assert.equal(env.runtime.socket.sent.message_context, undefined);
});

test('Solid Native completions navigate and refresh only the host conversation', () => {
    const env = setup();
    env.render();
    const target = { moduleName: 'sales', modelName: 'order', viewName: 'list' };
    env.complete(target);
    env.complete({ ...target, viewName: 'form', recordId: '42' });
    env.complete({ moduleName: 'sales', viewName: 'dashboard', dashboardName: 'overview' });
    env.complete({ moduleName: 'sales', viewName: 'custom', customRoute: '/admin/settings' });
    assert.deepEqual(env.navigations, ['/admin/core/sales/order/list', '/admin/core/sales/order/form/42?viewMode=view',
        '/admin/core/sales/dashboard/overview', '/admin/settings']);
    env.complete({ ...target, operation: 'refresh', scope: 'collection' });
    env.complete({ ...target, viewName: 'form', recordId: '42', operation: 'refresh', scope: 'record' });
    assert.equal(env.refreshes.length, 2);
    assert.equal(env.refreshes[1].recordId, '42');
    env.complete(target, 'embedded-session');
    env.complete({ ...target, operation: 'refresh', scope: 'collection' }, 'embedded-session');
    env.complete({ ...target, moduleName: '../bad' }, 'host-session');
    env.complete({ ...target, viewName: 'custom', customRoute: 'https://example.com' }, 'host-session');
    assert.equal(env.navigations.length, 4);
    assert.equal(env.refreshes.length, 2);
});

test('SDK, embedded and widget context is namespaced, refreshed per message and validated before sending', async () => {
    const env = setup();
    const runtime = env.createRuntime();
    await runtime.sendMessage('Open the order', { recordId: '42', route: '/orders/42' }, [], { workspace: 'sales' });
    let sent = runtime.socket.sent;
    assert.equal(sent.context, undefined);
    assert.equal(sent.message_context.namespaces['solidx.context'].context.recordId, '42');
    assert.equal(sent.inputs.workspace, 'sales');
    const revision = sent.message_context.namespaces['solidx.context'].revision;
    await runtime.replyToWidget('choice-1', 'select', 'Open', undefined, { recordId: '43' });
    sent = runtime.socket.sent;
    assert.equal(sent.message_context.namespaces['solidx.context'].context.recordId, '43');
    assert.notEqual(sent.message_context.namespaces['solidx.context'].revision, revision);
    assert.equal(sent.widget_reply.widgetId, 'choice-1');
    await runtime.sendMessage('Next turn');
    assert.equal(runtime.socket.sent.message_context, undefined);
    runtime.socket.sent = null;
    await assert.rejects(runtime.sendMessage('Invalid context', { amount: NaN }), /unsupported JSON/);
    assert.equal(runtime.socket.sent, null);
    await assert.rejects(runtime.sendMessage('Oversized context', { text: 'x'.repeat(32768) }), /32 KiB/);
    assert.equal(runtime.socket.sent, null);
});

test('global context contributors reach the host only and merge with a chat-specific callback', async () => {
    const env = setup();
    const { onBeforeUserMessageSend } = env.module('components/core/solid-agent/client/beforeUserMessageSend.ts');
    const unsubscribe = onBeforeUserMessageSend(() => env.json({ schemaVersion: 1,
        namespaces: { workspace: { context: { name: 'sales' }, revision: '1' } } }));
    const chat = env.render();
    await env.runtime.sendMessage('Here', { requestId: 'sdk-request' }, [], undefined, chat.beforeSend);
    assert.deepEqual(Object.keys(env.runtime.socket.sent.message_context.namespaces).sort(), ['solidx.admin', 'solidx.context', 'workspace']);
    const embedded = env.createRuntime();
    await embedded.sendMessage('Private chat', { modelName: 'order' });
    assert.deepEqual(Object.keys(embedded.socket.sent.message_context.namespaces), ['solidx.context']);
    await embedded.sendMessage('External host contribution', {}, [], undefined, async () => env.json({ schemaVersion: 1,
        namespaces: { portal: { context: { customer: 7 }, revision: '2' } } }));
    assert.deepEqual(Object.keys(embedded.socket.sent.message_context.namespaces), ['portal']);
    unsubscribe();
});

test('events distinguish two conversations even when both watch the same agent and session', () => {
    const env = setup();
    env.render();
    const embedded = env.createRuntime();
    assert.notEqual(embedded.conversationId, env.runtime.conversationId);
    const { onAgentConversationEvent, solidAgent } = env.module('components/core/solid-agent/sdk/solidAgent.ts');
    const { onAgentPublicEvent } = env.module('components/core/solid-agent/client/agentPublicEvents.ts');
    const hostChanges = [], embedChanges = [], sdkChanges = [], publicEvents = [];
    onAgentConversationEvent('sessionChanged', env.runtime.conversationId, value => hostChanges.push(value));
    onAgentConversationEvent('sessionChanged', embedded.conversationId, value => embedChanges.push(value));
    solidAgent.on('sessionChanged', value => sdkChanges.push(value));
    onAgentPublicEvent(value => publicEvents.push(value));
    for (const [runtime, provider] of [[embedded, 'external-provider'], [env.runtime, 'admin-provider']]) {
        runtime.handleFrame({ type: 'session_updated', session_id: 'host-session', data: { provider, model: 'model-1' } });
    }
    assert.equal(hostChanges.length, 1);
    assert.equal(hostChanges[0].provider, 'admin-provider');
    assert.equal(embedChanges.length, 1);
    assert.equal(embedChanges[0].provider, 'external-provider');
    assert.equal(sdkChanges.length, 1);
    embedded.handleFrame({ type: 'turn_complete', data: { content: JSON.stringify({ widgetName: 'navigation-intent',
        data: { schemaVersion: 1, kind: 'navigation', domain: 'solidx.admin', payload: { moduleName: 'sales', modelName: 'order', viewName: 'list' } } }) } });
    assert.equal(env.navigations.length, 0);
    assert.equal(publicEvents.find(value => value.event === 'onAgentNavigationRequested').conversationId, embedded.conversationId);
    embedded.emitWidgetEvent('record-selected', { recordId: 7 });
    const widgetEvent = publicEvents.find(value => value.event === 'onWidgetEvent');
    assert.equal(widgetEvent.conversationId, embedded.conversationId);
    assert.equal(widgetEvent.payload.payload.recordId, 7);
});

test('session resume storage preserves host history without reusing retired or host sessions in embeds', () => {
    const env = setup();
    env.storage.set('solid-agent.session_id', 'retired-session');
    env.storage.set('solid-agent.agentHub.solidx-native.session_id', 'saved-host-session');
    const host = env.createRuntime(true, undefined, true);
    const embedded = env.createRuntime(false, undefined, true);
    assert.equal(host.socket.initialSessionId, 'saved-host-session');
    assert.equal(embedded.socket.initialSessionId, null);
    assert.equal(env.storage.get('solid-agent.session_id'), 'retired-session');
});
