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
    const emitted = [];
    let history = { messages: [{ id: 'old-turn' }] }, historyCalls = 0;
    const resumeCalls = [];
    const browser = { reset() {}, sessionStarted() {}, dispose() {}, handle() { return false; } };
    class Socket {
        currentSessionId = 'session-1';
        currentProvider = 'solidx';
        blocks = 0;
        onEvent(fn) { this.event = fn; return () => {}; }
        onStatus(fn) { (this.statuses ??= []).push(fn); return () => {}; }
        onSent(fn) { this.sentFn = fn; return () => {}; }
        sentActions = [];
        send(action) { this.sentActions.push(action); return true; }
        cancelled = [];
        cancelResult = true;
        cancelSession(id) { this.cancelled.push(id); return this.cancelResult; }
        newSession() {}
        onDiscarded(fn) { this.discardedFn = fn; return () => {}; }
        accepting = true;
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
        exports, queueMicrotask, AbortController, localStorage: { getItem() { return null; }, setItem() {} },
        require(specifier) {
            if (specifier.endsWith('/eventBus')) return { eventBus: { emit(name, payload) { emitted.push({ name, payload }); } } };
            if (specifier.endsWith('/agentSlice')) return slice;
            if (specifier === '../agentEvents') return {
                normalizeAgentFrame: frame => ({ eventType: frame.type, eventData: frame.data ?? {}, frame }),
                historyToItems: items => items,
            };
            if (specifier === '../types') return { AgentEventTypes: { sessionStarted: 'session_started', sessionUpdated: 'session_updated', error: 'error' } };
            if (specifier === './agentAuth') return { isExternalAgentAuth: () => false };
            if (specifier === './agentUrls') return { agentIdOf() {}, agentNameOf() {} };
            if (specifier === './agentSessionStorage') return { writeSavedSession() {} };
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
            if (specifier === '../sdk/solidAgent') return { SOLID_AGENT_EVENTS: { messageSent: 'messageSent', messageFailed: 'messageFailed' } };
            if (specifier === './agentMessageContext') return { createMessageContext: () => undefined, mergeMessageContexts: (a, b) => a ?? b };
            if (specifier === './beforeUserMessageSend') return { emitBeforeUserMessageSend: async () => [] };
            if (specifier === '../humanReview') return { humanReviewId: id => `review-${id}` };
            return {};
        },
    });
    const runtime = new exports.AgentRuntime('https://runtime.example', dispatch, () => state);
    const settle = async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => setImmediate(resolve)); };
    return { runtime, emitted, state: () => state, historyCalls: () => historyCalls,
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

test('an auto-sent prompt that cannot be sent is reported to the host and rethrown for the chat to show', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.liveItem({ id: 'x' });
    // A pending review refuses new messages.
    env.runtime.getState = () => ({ ...env.state(), pendingReview: { requestId: 1 } });
    await assert.rejects(() => env.runtime.sendMessage('plan it', undefined, [], undefined, undefined, 'prefill'), /pending request/);
    const failed = env.emitted.filter(event => event.name === 'messageFailed');
    assert.equal(failed.length, 1);
    assert.equal(failed[0].payload.source, 'prefill');
    assert.equal(failed[0].payload.code, 'review_pending');
    assert.match(failed[0].payload.message, /pending request/);
    assert.equal(env.runtime.socket.sentActions.length, 0);
});

test('a failing beforeSend contributor and a closed runtime each report their own failure code', async () => {
    const env = setup();
    await assert.rejects(() => env.runtime.sendMessage('hi', undefined, [], undefined, async () => { throw new Error('no context'); }, 'prefill'), /no context/);
    assert.equal(env.emitted.at(-1).payload.code, 'context_preparation_failed');
    env.runtime.dispose();
    await assert.rejects(() => env.runtime.sendMessage('hi', undefined, [], undefined, undefined, 'composer'), /closed/);
    assert.equal(env.emitted.at(-1).payload.code, 'runtime_closed');
    assert.equal(env.emitted.at(-1).payload.source, 'composer');
});

test('a message is announced as sent only when the socket hands it over, with its session and source', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    await env.runtime.sendMessage('plan it', undefined, [], undefined, undefined, 'prefill');
    assert.equal(env.runtime.socket.sentActions.length, 1);
    assert.equal(env.emitted.some(event => event.name === 'messageSent'), false, 'queued or handed to send() is not yet sent');
    env.runtime.socket.sentFn({ action: 'message', session_id: 'session-1', source: 'prefill' });
    const sent = env.emitted.filter(event => event.name === 'messageSent');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].payload.sessionId, 'session-1');
    assert.equal(sent[0].payload.source, 'prefill');
});

test('a queued message discarded by a new session is reported and shown in the thread', async () => {
    const env = setup();
    env.runtime.socket.started();
    await env.settle();
    env.runtime.socket.discardedFn([{ action: 'message', session_id: '', content: 'plan it', source: 'prefill' }, { action: 'cancel' }]);
    const failed = env.emitted.filter(event => event.name === 'messageFailed');
    assert.equal(failed.length, 1, 'only messages are reported, not other queued actions');
    assert.equal(failed[0].payload.code, 'discarded_by_new_session');
    assert.equal(failed[0].payload.source, 'prefill');
    assert.ok(env.state().items.some(item => item.eventType === 'agent_error' || item.eventData?.error), 'the thread shows the failure');
});

test('a session cancelled by id is never queued, on screen or not, and the caller hears whether it was sent', () => {
    const { runtime } = setup();
    assert.equal(runtime.cancel('session-1'), true);
    assert.equal(runtime.cancel('other'), true);
    runtime.socket.cancelResult = false;
    assert.equal(runtime.cancel('session-1'), false);
    assert.equal(runtime.cancel('other'), false);
    assert.deepEqual(runtime.socket.cancelled, ['session-1', 'other', 'session-1', 'other']);
    assert.equal(runtime.socket.sentActions.length, 0);
});

test('the chat\'s own Stop still cancels the session on screen, and reports when there is none', () => {
    const { runtime } = setup();
    assert.equal(runtime.cancel(), true);
    assert.equal(runtime.socket.sentActions[0].session_id, 'session-1');
    runtime.socket.currentSessionId = null;
    assert.equal(runtime.cancel(), false);
    assert.equal(runtime.socket.sentActions.length, 1);
});
