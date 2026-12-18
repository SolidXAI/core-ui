const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Run the real runtime against a small socket/REST/store boundary, without mounting a host app.
function setup() {
    let state = { items: [], connection: 'idle', historySessionId: null, loadingHistory: false };
    let history = { messages: [{ id: 'old-turn' }] }, historyCalls = 0;
    const resumeCalls = [];
    const browser = { reset() {}, sessionStarted() {}, handle() { return false; } };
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
        status(status) { this.statuses.forEach(fn => fn(status)); }
        block() { this.blocks++; this.status('blocked'); }
        started() { this.status('open'); this.event({ type: 'session_started', session_id: this.currentSessionId }); }
    }
    const slice = new Proxy({}, { get: (_target, type) => payload => ({ type, payload }) });
    function dispatch({ type, payload }) {
        if (type === 'agentConnectionChanged') state.connection = payload;
        if (type === 'agentThreadReset') state = { ...state, items: [], historySessionId: payload?.historySessionId ?? null, loadingHistory: payload?.loadingHistory ?? false };
        if (type === 'agentEventReceived' && payload.eventType === 'session_started') state.historySessionId = payload.frame.session_id;
        if (type === 'agentHistoryLoadingStarted') state.loadingHistory = true;
        if (type === 'agentHistoryLoadingChanged') state.loadingHistory = payload;
        if (type === 'agentHistoryLoaded') state.items = [...payload.items, ...state.items];
    }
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
                return history;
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
        history: value => { history = value; }, settle };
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
    assert.deepEqual(env.state().items.map(item => item.id), ['old-turn', 'missed-completion']);
    assert.equal(env.state().loadingHistory, false);
});

test('failed recovery history keeps the chat blocked and the next Resume retries it', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.runtime.socket.block();
    env.history(new Error('offline'));
    env.runtime.socket.started();
    await env.settle();
    assert.equal(env.runtime.socket.blocks, 2);
    assert.equal(env.state().connection, 'blocked');
    env.history({ messages: [{ id: 'recovered' }] });
    env.runtime.socket.started();
    await env.settle();
    assert.equal(env.historyCalls(), 3);
    assert.equal(env.state().items[0].id, 'recovered');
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
