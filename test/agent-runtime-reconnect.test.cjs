const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Run the real runtime against a small socket/REST/store boundary, without mounting a host app.
function setup() {
    // Load the real Redux reducer and its pure event helpers as CommonJS.
    const modules = new Map();
    function loadSource(file) {
        if (modules.has(file)) return modules.get(file);
        const exports = {};
        modules.set(file, exports);
        const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
            module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true,
        } }).outputText;
        vm.runInNewContext(source, { exports, console, require(specifier) {
            if (!specifier.startsWith('.')) return require(specifier);
            const base = path.resolve(path.dirname(file), specifier);
            const resolved = [base, `${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
            if (!resolved) throw new Error(`Cannot resolve ${specifier} from ${file}`);
            return loadSource(resolved);
        } }, { filename: file });
        return exports;
    }
    const slice = loadSource(path.resolve(__dirname, '../src/redux/features/agentSlice.ts'));
    let state = slice.default(undefined, { type: '@@init' });
    let history = { messages: [{ id: 'old-turn' }] }, historyCalls = 0;
    const resumeCalls = [];
    const browser = { reset() {}, sessionStarted() {}, dispose() {}, handle() { return false; } };
    class Socket {
        currentSessionId = 'session-1';
        currentProvider = 'solidx';
        blocks = 0;
        onEvent(fn) { this.event = fn; return () => {}; }
        onStatus(fn) { (this.statuses ??= []).push(fn); return () => {}; }
        onSent() { return () => {}; }
        setOnSessionExpired() {}
        connect() {}
        resume(sessionId, opts) { resumeCalls.push({ sessionId, opts }); }
        close() {}
        status(status) { this.statuses.forEach(fn => fn(status)); }
        block() { this.blocks++; this.status('blocked'); }
        started(data = {}) { this.status('open'); this.event({ type: 'session_started', session_id: this.currentSessionId, ...data }); }
    }
    function dispatch(action) { state = slice.default(state, action); }
    const exports = {};
    const file = path.resolve(__dirname, '../src/components/core/solid-agent/client/agentRuntime.ts');
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021,
    } }).outputText;
    vm.runInNewContext(source, {
        exports, queueMicrotask, localStorage: { getItem() { return null; }, setItem() {} },
        require(specifier) {
            if (specifier.endsWith('/eventBus')) return { eventBus: { emit() {} } };
            if (specifier.endsWith('/agentSlice')) return slice;
            if (specifier === '../agentEvents') return {
                normalizeAgentFrame: frame => ({ eventType: frame.type, eventData: frame.data ?? {}, frame }),
                historyToItems: items => items,
            };
            if (specifier === '../types') return { AgentEventTypes: { sessionStarted: 'session_started', sessionUpdated: 'session_updated' } };
            if (specifier === './agentAuth') return { isExternalAgentAuth: () => false };
            if (specifier === './agentUrls') return { agentIdOf() {}, agentNameOf() {} };
            if (specifier.endsWith('/registry')) return { getAgentChatWidgetCatalog: () => [] };
            if (specifier === './agentSocket') return { AgentSocket: Socket };
            if (specifier === './agentBrowser') return { AgentBrowserChannel: class { constructor() { return browser; } } };
            if (specifier === './agentRest') return { fetchSessionHistory: async () => {
                historyCalls++;
                if (history instanceof Error) throw history;
                return typeof history === 'function' ? history() : history;
            } };
            if (specifier === './agentAttachmentMedia') return { resolveAttachmentMedia: async items => items };
            if (specifier === './agentPublicEvents') return { emitAgentPublicEvent() {} };
            if (specifier === '../sdk/solidAgent') return { SOLID_AGENT_EVENTS: {} };
            if (specifier === '../humanReview') return { humanReviewId: id => `review-${id}` };
            return {};
        },
    });
    const runtime = new exports.AgentRuntime('https://runtime.example', dispatch, () => state);
    const settle = async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => setImmediate(resolve)); };
    return { runtime, state: () => state, historyCalls: () => historyCalls,
        resumeCalls: () => resumeCalls,
        history: value => { history = value; },
        liveItem: item => { state = { ...state, items: [...state.items, item] }; }, settle };
}

test('a resumed socket reloads missed history even when the old thread already contained messages', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    assert.equal(env.historyCalls(), 1);
    assert.equal(env.state().items[0].id, 'old-turn');
    env.runtime.socket.block();
    await env.settle();
    env.history({ messages: [{ id: 'old-turn' }, { id: 'missed-completion' }] });
    env.runtime.socket.started();
    await env.settle();
    assert.equal(env.historyCalls(), 2);
    assert.deepEqual(Array.from(env.state().items, item => item.id), ['old-turn', 'missed-completion']);
    assert.equal(env.state().loadingHistory, false);
});

test('failed recovery history leaves the WebSocket open and retries HTTP without another Resume', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.runtime.socket.block();
    env.history(new Error('temporary HTTP failure'));
    env.runtime.socket.started();
    await env.settle();
    assert.equal(env.runtime.socket.blocks, 1, 'history failure must not close the healthy socket');
    assert.equal(env.state().connection, 'open');
    assert.equal(env.state().historyLoadFailed, true);
    assert.equal(env.state().loadingHistory, false);
    assert.equal(env.state().items[0].id, 'old-turn', 'keep the visible thread while refresh is unavailable');
    await env.runtime.retryHistory();
    assert.equal(env.state().historyLoadFailed, true);
    assert.equal(env.runtime.socket.blocks, 1, 'repeated HTTP failures must not reopen the blocker');
    env.history({ messages: [{ id: 'old-turn' }, { id: 'recovered' }] });
    await env.runtime.retryHistory();
    await env.settle();
    assert.equal(env.historyCalls(), 4);
    assert.deepEqual(Array.from(env.state().items, item => item.id), ['old-turn', 'recovered']);
    assert.equal(env.state().historyLoadFailed, false);
    assert.equal(env.state().connection, 'open');
    assert.equal(env.runtime.socket.blocks, 1);
});

test('history refresh replaces stale items while preserving newly arriving live events', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.runtime.socket.block();
    let finish;
    env.history(() => new Promise(resolve => { finish = resolve; }));
    env.runtime.socket.started();
    assert.equal(env.state().items[0].id, 'old-turn');
    env.liveItem({ id: 'live-event' });
    finish({ messages: [{ id: 'old-turn', content: 'updated history' }, { id: 'missed-event' }] });
    await env.settle();
    assert.deepEqual(Array.from(env.state().items, item => item.id), ['old-turn', 'missed-event', 'live-event']);
    assert.equal(env.state().items[0].content, 'updated history');
});

test('a queued connection status from a disposed runtime cannot overwrite the new chat state', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.runtime.socket.block();
    env.runtime.dispose();
    await env.settle();
    assert.equal(env.state().connection, 'open');
});

test('AgentRuntime.resume forwards reasoning and speed options to AgentSocket.resume', () => {
    const env = setup();
    env.runtime.resume('session-2', 'codex', 'gpt-6-sol', { reasoning: 'high', speed: 'fast' });
    assert.deepEqual(JSON.parse(JSON.stringify(env.resumeCalls())), [{
        sessionId: 'session-2',
        opts: { provider: 'codex', model: 'gpt-6-sol', reasoning: 'high', speed: 'fast' },
    }]);
});

test('a pending approval restored by the handshake survives history refresh', async () => {
    const env = setup();
    const frame = { status: 'awaiting_approval', pendingRequest: {
        request_id: 7, kind: 'approval', question: 'Allow this tool?', options: [],
    } };
    env.runtime.socket.started(frame);
    await env.settle();
    assert.equal(env.state().pendingReview.requestId, 7);
    env.runtime.socket.block();
    env.runtime.socket.started(frame);
    await env.settle();
    assert.equal(env.state().connection, 'open');
    assert.equal(env.state().pendingReview.requestId, 7);
    assert.ok(env.state().items.some(item => item.id === 'human-request-7'));
});

test('every open approval restored by the handshake survives history refresh, not only the first', async () => {
    const env = setup();
    const ask = id => ({ request_id: id, kind: 'approval', question: `Allow tool ${id}?`, options: [] });
    const frame = { status: 'awaiting_approval', pendingRequest: ask(7), pendingRequests: [ask(7), ask(8)] };
    env.runtime.socket.started(frame);
    await env.settle();
    // Arrays from the runtime's context: copied into this one so deepEqual compares content only.
    const cards = () => Array.from(env.state().items, item => item.id).filter(id => id.startsWith('human-request-')).sort();
    const before = cards();
    assert.equal(env.state().pendingReviews.length, 2);
    env.runtime.socket.block();
    env.runtime.socket.started(frame);
    await env.settle();
    assert.equal(env.state().connection, 'open');
    assert.deepEqual(Array.from(env.state().pendingReviews, entry => entry.request.requestId), [7, 8]);
    assert.deepEqual(cards(), before);
});
