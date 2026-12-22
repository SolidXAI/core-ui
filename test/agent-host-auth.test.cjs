const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the real browser auth client with isolated host/session adapters.
function setup() {
    let userId = '5';
    let post = async () => ({ data: { data: bootstrap } });
    const calls = [];
    const revocations = [];
    const delays = [];
    const storage = new Map();
    const bootstrap = { agentToken: 'token', wsUrl: 'wss://worker.example/ws/agent', httpUrl: 'https://worker.example', user: { id: 5 } };
    function load(file) {
        const exports = {};
        const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
        vm.runInNewContext(source, {
            exports,
            require(specifier) {
                if (specifier.endsWith('/auth/getSession')) return { getSession: async () => ({ user: { id: userId } }) };
                if (specifier.endsWith('/http/solidHttp')) return { solidAxios: { post: (...args) => { calls.push(args); return post(...args); } } };
                if (specifier === './agentUrls') return load(path.join(path.dirname(file), 'agentUrls.ts'));
                throw new Error(`Unexpected import ${specifier}`);
            },
            sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
            fetch: async (...args) => { revocations.push(args); return { ok: true }; },
            setTimeout: (callback, delay) => { delays.push(delay); return setTimeout(callback, 0); }, clearTimeout,
        }, { filename: file });
        return exports;
    }
    const auth = load(path.resolve(__dirname, '../src/components/core/solid-agent/client/agentAuth.ts'));
    return { auth, calls, delays, storage, bootstrap, revocations, setPost: fn => { post = fn; }, setUser: id => { userId = id; } };
}

const agentUrl = 'https://hub.example?agentId=7&agentName=helper';

test('host sign-in sends agent references to Solid, stores the bootstrap and never needs an API key', async () => {
    const { auth, calls, storage } = setup();
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], '/agent-chat/token');
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), { agentId: 7, agentName: 'helper' });
    assert.equal(auth.readStored(agentUrl).solidUserId, '5');
    assert.equal(auth.readStored(agentUrl).agentToken, 'token');
    assert.equal(storage.size, 1);
    assert.equal(auth.getStoredActiveApiKey(), null);
});

test('concurrent bootstrap requests share one exchange and notify subscribers', async () => {
    const { auth, calls, setPost, bootstrap } = setup();
    let finish;
    setPost(() => new Promise(resolve => { finish = resolve; }));
    let notified = 0;
    auth.onAgentAuthChange(agentUrl, () => { notified++; });
    const first = auth.signInWithHostSession(agentUrl);
    const second = auth.signInWithHostSession(agentUrl);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 1);
    finish({ data: { data: bootstrap } });
    assert.equal((await first).ok, true);
    assert.equal((await second).ok, true);
    assert.equal(notified, 1);
});

test('endpoint failures and invalid success responses leave the client signed out for the fallback screen', async () => {
    const { auth, setPost, storage } = setup();
    setPost(async () => { throw { response: { status: 403 } }; });
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, false);
    assert.equal(auth.readStored(agentUrl), null);
    setPost(async () => ({ data: { data: { agentToken: 'incomplete' } } }));
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, false);
    assert.equal(storage.size, 0);
});

test('account changes during bootstrap discard the token and an absent host login makes no request', async () => {
    const { auth, setPost, setUser, storage, bootstrap, calls } = setup();
    setPost(async () => { setUser('6'); return { data: { data: bootstrap } }; });
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, false);
    assert.equal(storage.size, 0);
    setUser(null);
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, false);
    assert.equal(calls.length, 1);
});

test('a stored login cannot be reused by another Solid user', async () => {
    const { auth, setUser } = setup();
    await auth.signInWithHostSession(agentUrl);
    setUser('6');
    assert.equal(await auth.loadAgentAuth(agentUrl), null);
    assert.equal(auth.readStored(agentUrl), null);
});

test('worker startup keeps the exchange pending and retries Solid’s wrapped error response', async () => {
    const { auth, setPost, calls, delays, bootstrap } = setup();
    let attempts = 0;
    setPost(async () => {
        if (attempts++ === 0) throw { response: { status: 503, data: { message: 'Service unavailable', data: { message: 'Worker is starting' } } } };
        return { data: { data: bootstrap } };
    });
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, true);
    assert.equal(calls.length, 2);
    assert.deepEqual(delays, [3000]);
});

test('Admin logout suppresses renewal before notifying listeners and reopening allows a new exchange', async () => {
    const { auth, calls, bootstrap, revocations } = setup();
    await auth.signInWithHostSession(agentUrl);
    auth.setStoredActiveApiKey('manual-fallback-key');
    let renewal;
    const off = auth.onAgentAuthChange(agentUrl, () => { renewal = auth.signInWithHostSession(agentUrl); });
    await auth.signOutOfAgent(agentUrl, { suspendHostSignIn: true });
    assert.equal((await renewal).ok, false);
    assert.equal(calls.length, 1, 'logout notifications must not start another token request');
    assert.equal(auth.readStored(agentUrl), null);
    assert.equal(await auth.loadAgentAuth(agentUrl), null);
    assert.equal(auth.getStoredActiveApiKey(), null);
    assert.equal(revocations[0][0], `${bootstrap.httpUrl}/api/agent/api-keys/me`);
    assert.equal(revocations[0][1].headers.Authorization, 'Bearer token');
    off();
    auth.resumeHostAgentSignIn(agentUrl);
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, true);
    assert.equal(calls.length, 2);
});

test('logout invalidates a pending exchange even when chat is reopened before it finishes', async () => {
    const { auth, setPost, storage, bootstrap } = setup();
    let finishOld;
    setPost(() => new Promise(resolve => { finishOld = resolve; }));
    const pending = auth.signInWithHostSession(agentUrl);
    await new Promise(resolve => setImmediate(resolve));
    await auth.signOutOfAgent(agentUrl, { suspendHostSignIn: true });
    auth.resumeHostAgentSignIn(agentUrl);
    setPost(async () => ({ data: { data: { ...bootstrap, agentToken: 'new-token' } } }));
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, true);
    finishOld({ data: { data: bootstrap } });
    assert.equal((await pending).ok, false);
    assert.equal(auth.readStored(agentUrl).agentToken, 'new-token');
    assert.equal(storage.size, 1);
});

test('default-key errors keep their reason and a retry can succeed after the key is configured', async () => {
    const { auth, setPost, bootstrap, calls } = setup();
    setPost(async () => { throw { response: { status: 403, data: { message: 'Forbidden', data: { reason: 'DEFAULT_API_KEY_REQUIRED' } } } }; });
    const failure = await auth.signInWithHostSession(agentUrl);
    assert.equal(failure.reason, 'DEFAULT_API_KEY_REQUIRED');
    assert.equal(failure.status, 403);
    setPost(async () => ({ data: { data: bootstrap } }));
    assert.equal((await auth.signInWithHostSession(agentUrl)).ok, true);
    assert.equal(calls.length, 2);
});

test('permission and connection errors do not masquerade as missing-default errors', async () => {
    const { auth, setPost } = setup();
    setPost(async () => { throw { response: { status: 403, data: { message: 'Sensitive upstream detail' } } }; });
    const denied = await auth.signInWithHostSession(agentUrl);
    assert.equal(denied.reason, undefined);
    assert.equal(denied.error, 'Your account does not have access to this agent.');
    setPost(async () => { throw { response: { status: 503, data: {} } }; });
    assert.equal((await auth.signInWithHostSession(agentUrl)).reason, undefined);
});

test('external embed credentials retain their independent lifecycle', async () => {
    const { auth, bootstrap } = setup();
    const external = auth.registerExternalAgentAuth(agentUrl, async () => ({ ...bootstrap, solidUserId: null }));
    external.setAuth({ ...bootstrap, solidUserId: null });
    await auth.signOutOfAgent(agentUrl, { suspendHostSignIn: true });
    assert.equal(auth.isHostAgentSignInSuspended(agentUrl), false);
    await auth.renewExternalAgentAuth(agentUrl);
    assert.equal((await auth.loadAgentAuth(agentUrl)).agentToken, bootstrap.agentToken);
    external.dispose();
});

test('the fallback form renders actionable setup guidance and Retry only with the matching reason', () => {
    const React = require('react');
    const { renderToStaticMarkup } = require('react-dom/server');
    const file = path.resolve(__dirname, '../src/components/core/solid-agent/AgentSignIn.tsx');
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText;
    vm.runInNewContext(source, { exports, require(specifier) {
        if (specifier.endsWith('.css')) return { default: {} };
        if (specifier === 'lucide-react') return { Eye: () => null, EyeOff: () => null, KeyRound: () => null };
        if (specifier.endsWith('/SolidSpinner')) return { SolidSpinner: () => null };
        if (specifier === './client/agentAuth') return {};
        return require(specifier);
    } }, { filename: file });
    const render = reason => renderToStaticMarkup(React.createElement(exports.AgentSignIn, {
        agentUrl, bootstrapError: { ok: false, status: 403, reason, error: 'Access denied.' }, onRetry: () => {},
    }));
    const setup = render('DEFAULT_API_KEY_REQUIRED');
    assert.match(setup, /Set up your default API key/);
    assert.match(setup, /Users → your user → API Keys/);
    assert.match(setup, /Legacy/);
    assert.match(setup, /Retry connection/);
    assert.match(setup, /type="button"[^>]*>Retry connection/);
    assert.match(setup, /Paste your Solid API key/);
    assert.doesNotMatch(render(undefined), /Set up your default API key/);
});

test('agent role denials explain agent Roles setup separately from user API-key setup', async () => {
    const { auth, setPost } = setup();
    setPost(async () => { throw { response: { status: 403, data: { data: { reason: 'AGENT_ROLE_REQUIRED', message: 'untrusted detail' } } } }; });
    const failure = await auth.signInWithHostSession(agentUrl);
    assert.equal(failure.reason, 'AGENT_ROLE_REQUIRED');
    assert.match(failure.error, /Settings > Access/);
    assert.match(failure.error, /save and publish/);
    assert.doesNotMatch(failure.error, /untrusted detail/);
});
