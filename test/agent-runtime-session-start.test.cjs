const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// The real runtime, session storage and public event bus, with the socket kept in memory.
function setup(savedSessionId = 'saved-session') {
    const root = path.resolve(__dirname, '../src');
    const storage = new Map();
    const sockets = [];
    const noOp = () => {};
    class Socket {
        currentSessionId = null;
        constructor(_url, restoreSession) { this.restoreSession = restoreSession; sockets.push(this); }
        onEvent(fn) { this.event = fn; return noOp; }
        onStatus() { return noOp; }
        onSent() { return noOp; }
        setOnSessionExpired(fn) { this.expired = fn; }
        // What AgentSocket.connect does when a user's agent login appears.
        connect() {}
        signIn(ownerChanged = false) { this.currentSessionId = this.restoreSession({ solidUserId: 'u1', user: { id: 7 } }, ownerChanged); }
        newSession() { this.currentSessionId = null; }
        resume(sessionId) { this.currentSessionId = sessionId; }
        send() {}
        close() {}
    }
    const overrides = {
        'helpers/eventBus.ts': { eventBus: { emit: noOp } },
        'helpers/registry.ts': { getAgentChatWidgetCatalog: () => [] },
        'components/core/solid-agent/client/agentSocket.ts': { AgentSocket: Socket },
        'components/core/solid-agent/client/agentAuth.ts': { isExternalAgentAuth: () => false, clearAllAgentAuth: noOp },
        'components/core/solid-agent/client/agentRest.ts': { fetchSessionHistory: async () => ({ messages: [] }) },
        'components/core/solid-agent/client/agentAttachmentMedia.ts': { resolveAttachmentMedia: async items => items },
        'components/core/solid-agent/client/agentBrowser.ts': { AgentBrowserChannel: class { reset() {} sessionStarted() {} dispose() {} handle() { return false; } } },
    };
    const context = vm.createContext({ console, queueMicrotask, URL, URLSearchParams, setTimeout, clearTimeout,
        requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
        localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
    const cache = new Map();
    function load(file) {
        const relative = path.relative(root, file);
        if (overrides[relative]) return overrides[relative];
        if (cache.has(file)) return cache.get(file);
        const exports = {};
        cache.set(file, exports);
        const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
            module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true,
        } }).outputText;
        vm.runInContext(`(function(exports, require) { ${source}\n })`, context, { filename: file })(exports, specifier => {
            if (!specifier.startsWith('.')) return require(specifier);
            const base = path.resolve(path.dirname(file), specifier);
            const resolved = [base, `${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
            if (!resolved) throw new Error(`Cannot resolve ${specifier} from ${file}`);
            return load(resolved);
        });
        return exports;
    }
    const slice = load(path.join(root, 'redux/features/agentSlice.ts'));
    const { AgentRuntime } = load(path.join(root, 'components/core/solid-agent/client/agentRuntime.ts'));
    const { onAgentPublicEvent } = load(path.join(root, 'components/core/solid-agent/client/agentPublicEvents.ts'));
    const savedKey = 'solid-agent.agentHub.embedded.last-session.host.7.user.u1';
    storage.set(savedKey, JSON.stringify({ userId: 'u1', sessionId: savedSessionId }));
    function create(sessionStart) {
        let state = slice.default(undefined, { type: '@@init' });
        const runtime = new AgentRuntime('https://hub.example', action => { state = slice.default(state, action); }, () => state,
            'agentHub', true, undefined, false, sessionStart);
        return { runtime, socket: sockets[sockets.length - 1], state: () => state };
    }
    return { create, storage, savedKey, onAgentPublicEvent };
}

test('without session options an embedded chat resumes and updates the saved last session', () => {
    const env = setup();
    const { runtime, socket } = env.create();
    socket.signIn();
    assert.equal(socket.currentSessionId, 'saved-session');
    runtime.newChat();
    assert.equal(env.storage.has(env.savedKey), false);
});

test('initialSessionId opens that session and leaves the shared last session alone', () => {
    const env = setup();
    const { runtime, socket, state } = env.create({ initialSessionId: 'agent-session' });
    socket.signIn();
    assert.equal(socket.currentSessionId, 'agent-session');
    socket.event({ type: 'session_started', session_id: 'agent-session' });
    assert.equal(state().sessionId, 'agent-session');
    runtime.newChat();
    runtime.resume('another-session');
    assert.equal(JSON.parse(env.storage.get(env.savedKey)).sessionId, 'saved-session');
    // Another signed-in user never inherits the pinned session.
    socket.signIn(true);
    assert.equal(socket.currentSessionId, null);
});

test('startFresh never resumes the saved session', () => {
    const env = setup();
    const { socket } = env.create({ startFresh: true });
    socket.signIn();
    assert.equal(socket.currentSessionId, null);
    socket.currentSessionId = 'fresh-session';
    socket.event({ type: 'session_started', session_id: 'fresh-session' });
    assert.equal(JSON.parse(env.storage.get(env.savedKey)).sessionId, 'saved-session');
});

test('live tool results publish onToolResult for their own conversation', () => {
    const env = setup();
    const events = [];
    const off = env.onAgentPublicEvent(event => events.push(event));
    const first = env.create({ startFresh: true });
    const second = env.create({ startFresh: true });
    first.socket.currentSessionId = 's1';
    first.socket.event({ type: 'ToolCalling', session_id: 's1', data: { tool_name: 'content_crud' } });
    first.socket.event({ type: 'ToolResult', session_id: 's1', data: { output: 'ok', returncode: 0 } });
    first.socket.event({ type: 'ToolCalling', session_id: 's1', data: { tool_name: 'run_sql' } });
    first.socket.event({ type: 'ToolResult', session_id: 's1', data: { tool_name: 'run_sql', returncode: 2, tool_call_id: 'call-9' } });
    off();
    const results = events.filter(event => event.event === 'onToolResult');
    assert.equal(results.length, 2);
    assert.deepEqual({ ...results[0].payload }, { sessionId: 's1', toolName: 'content_crud', status: 'completed', toolCallId: null });
    assert.deepEqual({ ...results[1].payload }, { sessionId: 's1', toolName: 'run_sql', status: 'failed', toolCallId: 'call-9' });
    assert.ok(results.every(event => event.conversationId === first.runtime.conversationId));
    assert.notEqual(first.runtime.conversationId, second.runtime.conversationId);
});
