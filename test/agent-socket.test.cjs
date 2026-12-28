const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function setup({ hub = false, available = true } = {}) {
    const sockets = [], statuses = [], timers = new Set();
    let authListener, authClears = 0, url = 'wss://runtime.example/ws/agent', userId = 'user-1';
    const readAuth = () => url ? { wsUrl: url, agentToken: 'token', solidUserId: userId } : null;
    class WebSocket {
        static OPEN = 1;
        static CONNECTING = 0;
        readyState = 0;
        sent = [];
        constructor() { sockets.push(this); }
        open() { this.readyState = 1; this.onopen?.(); }
        frame(frame) { this.onmessage?.({ data: JSON.stringify(frame) }); }
        drop(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
        close() { this.readyState = 3; }
        send(data) { this.sent.push(JSON.parse(data)); }
    }
    const exports = {};
    const file = path.resolve(__dirname, '../src/components/core/solid-agent/client/agentSocket.ts');
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
    }).outputText;
    vm.runInNewContext(source, {
        exports, WebSocket, console: { info() {}, warn() {}, error() {}, debug() {} },
        setTimeout(callback) { timers.add(callback); return callback; },
        clearTimeout(callback) { timers.delete(callback); },
        require(specifier) {
            assert.equal(specifier, './agentAuth');
            return {
                readStored: readAuth,
                loadAgentAuth: async () => readAuth(),
                isAgentProcessAvailable: async () => available,
                clearAgentAuth() { authClears++; url = null; authListener(); },
                onAgentAuthChange(_url, listener) { authListener = listener; return () => {}; },
            };
        },
    });
    const client = new exports.AgentSocket('https://runtime.example', auth => auth.solidUserId === 'user-1' ? 'session-1' : null, hub);
    client.onStatus(status => statuses.push(status));
    const settle = () => new Promise(resolve => setImmediate(resolve));
    const acknowledge = socket => socket.frame({ type: 'session_started', session_id: 'session-1' });
    const ready = async () => { client.connect(); sockets.at(-1).open(); acknowledge(sockets.at(-1)); await settle(); };
    return { client, sockets, statuses, timers, ready, acknowledge, settle,
        authChanged: () => authListener(), authClears: () => authClears,
        clearAuth() { url = null; authListener(); },
        newAuth() { url = 'wss://new-worker.example/ws/agent'; authListener(); },
        switchUser(id) { userId = id; authListener(); } };
}

test('a dropped connection blocks immediately, with no automatic or send-triggered takeover', async () => {
    const env = setup();
    await env.ready();
    env.sockets[0].drop();
    assert.equal(env.statuses.at(-1), 'blocked');
    assert.equal(env.timers.size, 0);
    env.client.connect();
    env.authChanged();
    env.client.send({ action: 'message', session_id: 'session-1', content: 'blocked' });
    assert.equal(env.client.sendNow({ action: 'cancel', session_id: 'session-1' }), false);
    assert.equal(env.sockets.length, 1);
});

test('Resume reattaches the existing session and waits for acknowledgement without replaying a sent turn', async () => {
    const env = setup();
    await env.ready();
    env.client.send({ action: 'message', session_id: 'session-1', content: 'run once' });
    await env.settle();
    env.sockets[0].drop();
    env.client.reconnect();
    env.client.reconnect();
    assert.equal(env.sockets.length, 2);
    const ws = env.sockets[1];
    ws.open();
    await env.settle();
    assert.equal(env.statuses.at(-1), 'reconnecting');
    assert.deepEqual(ws.sent.map(action => action.action), ['resume_session']);
    assert.equal(ws.sent[0].session_id, 'session-1');
    env.acknowledge(ws);
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');
    assert.equal(ws.sent.length, 1);
    assert.equal(env.timers.size, 0);
});

test('explicit takeover blocks even when the old socket has not closed', async () => {
    const env = setup();
    await env.ready();
    env.sockets[0].frame({ type: 'session_replaced', session_id: 'another-session' });
    assert.equal(env.statuses.at(-1), 'open');
    env.sockets[0].frame({ type: 'session_replaced', session_id: 'session-1' });
    assert.equal(env.statuses.at(-1), 'blocked');
    assert.equal(env.sockets[0].readyState, 3);
    assert.equal(env.client.replacedByAnotherTab, true);
});

test('only a takeover (4009) says another tab has the chat; any other close is a lost connection', async () => {
    for (const [code, replaced] of [[4009, true], [1009, false], [1012, false], [1006, false]]) {
        const env = setup();
        await env.ready();
        assert.equal(env.client.replacedByAnotherTab, false);
        env.sockets[0].drop(code);
        assert.equal(env.statuses.at(-1), 'blocked', `close ${code} blocks`);
        assert.equal(env.client.replacedByAnotherTab, replaced, `close ${code}`);
        void env.client.reconnect(); // Resume: no longer blocked, so no longer replaced
        assert.equal(env.client.replacedByAnotherTab, false);
    }
});

test('a rejected resume stays blocked and can be retried', async () => {
    const env = setup();
    await env.ready();
    env.sockets[0].drop();
    env.client.reconnect();
    env.sockets[1].open();
    env.sockets[1].frame({ type: 'error', data: { error: 'Access denied' } });
    assert.equal(env.statuses.at(-1), 'blocked');
    env.client.reconnect();
    assert.equal(env.sockets.length, 3);
});

test('an unresponsive handshake times out into the blocker', () => {
    const env = setup();
    env.client.connect();
    env.sockets[0].open();
    for (const callback of [...env.timers]) callback();
    assert.equal(env.statuses.at(-1), 'blocked');
    assert.equal(env.timers.size, 0);
});

test('dropping the login of a healthy chat resumes the same session on the new worker', async () => {
    const env = setup();
    await env.ready();
    env.clearAuth();
    assert.equal(env.sockets[0].readyState, 3);
    env.newAuth();
    env.sockets[1].open();
    await env.settle();
    assert.equal(env.sockets[1].sent[0].action, 'resume_session');
    assert.equal(env.sockets[1].sent[0].session_id, 'session-1');
});

test('a new chat after dropping the login starts only on the new worker', async () => {
    const env = setup();
    await env.ready();
    env.clearAuth();
    env.client.newSession({ provider: 'solidx' });
    assert.equal(env.sockets.length, 1);
    env.newAuth();
    env.sockets[1].open();
    await env.settle();
    assert.deepEqual(env.sockets[0].sent.map(frame => frame.action), ['resume_session']);
    assert.deepEqual(env.sockets[1].sent.map(frame => frame.action), ['start_session']);
});

test('worker migration defers credential refresh until Resume and accepts a fresh bootstrap', async () => {
    const env = setup();
    await env.ready();
    env.sockets[0].drop(1012);
    assert.equal(env.authClears(), 0);
    env.client.reconnect();
    assert.equal(env.authClears(), 1);
    env.newAuth();
    assert.equal(env.sockets.length, 2);
    env.sockets[1].open();
    env.acknowledge(env.sockets[1]);
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');
});

test('a message awaiting auth when the socket drops cannot leak into a replacement socket', async () => {
    const env = setup();
    await env.ready();
    env.client.send({ action: 'message', session_id: 'session-1', content: 'do not replay' });
    env.sockets[0].drop();
    env.client.reconnect();
    env.sockets[1].open();
    env.acknowledge(env.sockets[1]);
    await env.settle();
    assert.deepEqual(env.sockets[1].sent.map(action => action.action), ['resume_session']);
});

test('changing accounts closes the old socket and only restores the current account session', async () => {
    const env = setup();
    await env.ready();
    env.switchUser('user-2');
    assert.equal(env.sockets[0].readyState, 3);
    env.sockets[1].open();
    await env.settle();
    assert.deepEqual(env.sockets[1].sent.map(action => action.action), ['start_session']);

    env.switchUser('user-1');
    env.sockets[2].open();
    await env.settle();
    assert.equal(env.sockets[2].sent[0].session_id, 'session-1');
});

test('Resume bootstraps again when a cached AgentHub worker is unavailable', async () => {
    const env = setup({ hub: true, available: false });
    await env.ready();
    env.sockets[0].drop();
    await env.client.reconnect();
    assert.equal(env.authClears(), 1);
    env.newAuth();
    assert.equal(env.sockets.length, 2);
    env.sockets[1].open();
    env.acknowledge(env.sockets[1]);
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');
});

test('a new chat on a turned-off provider starts on SolidX with a notice instead of blocking', async () => {
    const env = setup();
    await env.ready();
    const ws = env.sockets[0];
    const events = [];
    env.client.onEvent(frame => events.push(frame));
    env.client.newSession({ provider: 'codex', model: 'gpt-6-sol', reasoning: 'high' });
    await env.settle();
    ws.sent.length = 0;

    ws.frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'Codex is turned off on the Providers page' } });
    await env.settle();
    assert.notEqual(env.statuses.at(-1), 'blocked');
    assert.equal(env.sockets.length, 1);
    assert.equal(ws.readyState, 1);
    assert.equal(events.length, 0, 'nothing is announced before SolidX has started');
    assert.deepEqual(ws.sent.map(action => [action.action, action.provider, action.model, action.reasoning]),
        [['start_session', 'solidx', undefined, undefined]]);
    assert.equal(env.client.currentProvider, 'solidx');

    ws.frame({ type: 'session_started', session_id: 'native-1', provider: 'solidx' });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');
    // A neutral note, not an error frame: the chat did start. It stays out of the collapsed "Worked for" group.
    assert.deepEqual(events.map(event => event.type), ['session_started', 'Notice']);
    assert.equal(events[1].data.message, 'Codex is turned off on the Providers page. Started a SolidX chat instead.');
    assert.equal(events[1].data.standalone, true);
});

test('when SolidX cannot start either, the chat says why and a retry asks for the original provider again', async () => {
    const env = setup();
    env.client.setProvider('solidx');
    env.switchUser('user-2'); // no saved session: the chat opens on its own, and the agent puts it on its CLI
    const ws = env.sockets[0];
    const events = [];
    env.client.onEvent(frame => events.push(frame));
    ws.open();
    await env.settle();
    ws.frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'Claude is turned off on the Providers page' } });
    await env.settle();
    ws.frame({ type: 'error', data: { error: 'No SolidX model is set up' } });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'blocked');
    assert.equal(events.some(event => event.type === 'Notice'), false, 'it must not claim that a SolidX chat started');
    assert.equal(env.client.refusalMessage,
        'Claude is turned off on the Providers page. A SolidX chat could not start instead. No SolidX model is set up.');

    await env.client.reconnect();
    await env.settle();
    const retry = env.sockets.at(-1);
    assert.notEqual(retry, ws);
    retry.open();
    await env.settle();
    assert.equal(retry.sent[0].action, 'start_session');
    assert.equal(retry.sent[0].provider_chosen, undefined, 'the agent may pick its CLI again');
    retry.frame({ type: 'session_started', session_id: 'claude-1', provider: 'claude' });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');
    assert.equal(env.client.refusalMessage, null);
    assert.equal(events.some(event => event.type === 'Notice'), false);
});

test('a new chat on another provider starts after a refusal, but a lost connection still waits for Resume', async () => {
    const env = setup();
    await env.ready();
    env.client.newSession({ provider: 'solidx' });
    await env.settle();
    env.sockets[0].frame({ type: 'error', data: { error: 'No SolidX model is set up' } });
    await env.settle();
    assert.equal(env.client.accepting, false);

    env.client.newSession({ provider: 'claude' });
    await env.settle();
    assert.equal(env.client.accepting, true);
    assert.equal(env.client.refusalMessage, null);
    assert.equal(env.sockets.length, 2);
    env.sockets[1].open();
    await env.settle();
    assert.deepEqual([env.sockets[1].sent[0].action, env.sockets[1].sent[0].provider], ['start_session', 'claude']);
    env.sockets[1].frame({ type: 'session_started', session_id: 'claude-1', provider: 'claude' });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');

    env.client.block('connection_lost');
    env.client.newSession({ provider: 'codex' });
    await env.settle();
    assert.equal(env.client.accepting, false);
    assert.equal(env.sockets.length, 2);
});

test('a lost connection is not reported as a refusal', async () => {
    const env = setup();
    await env.ready();
    env.client.block('connection_lost');
    assert.equal(env.client.refusalMessage, null);
});

test('an expired chat whose provider was turned off restarts on SolidX and does not send the message there', async () => {
    const env = setup();
    await env.ready();
    const ws = env.sockets[0];
    const events = [];
    env.client.onEvent(frame => events.push(frame));
    env.client.resume('old-codex-chat', { provider: 'codex', model: 'gpt-6-sol' });
    env.client.send({ action: 'message', session_id: 'old-codex-chat', content: 'for codex only' });
    ws.frame({ type: 'error', data: { code: 'SESSION_EXPIRED', error: 'Session expired' } });
    await env.settle();
    assert.equal(ws.sent.at(-1).provider, 'codex');

    ws.frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'Codex is turned off on the Providers page.' } });
    await env.settle();
    assert.notEqual(env.statuses.at(-1), 'blocked');
    assert.equal(ws.sent.at(-1).action, 'start_session');
    assert.equal(ws.sent.at(-1).provider, 'solidx');

    const sentBefore = ws.sent.length;
    ws.frame({ type: 'session_started', session_id: 'native-2', provider: 'solidx' });
    await env.settle();
    assert.equal(ws.sent.length, sentBefore, 'the queued Codex message must not be sent to SolidX');
    assert.equal(events.at(-1).type, 'Notice');
    assert.match(events.at(-1).data.message, /Started a SolidX chat instead; your message was not sent\.$/);
});

test('a chat that opens on its own on a turned-off CLI agent insists on SolidX, so the agent does not put it back on the CLI', async () => {
  for (const stored of ['solidx', 'codex']) { // the provider the user last used
    const env = setup();
    env.client.setProvider(stored);
    env.switchUser('user-2'); // no saved session: the chat opens with start_session
    const ws = env.sockets[0];
    ws.open();
    await env.settle();
    assert.equal(ws.sent[0].action, 'start_session');
    assert.equal(ws.sent[0].provider_chosen, undefined, 'opened on its own: the agent may pick its CLI');

    ws.frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'Codex is turned off on the Providers page' } });
    await env.settle();
    assert.equal(ws.sent.length, 2);
    assert.equal(ws.sent[1].provider, 'solidx');
    assert.equal(ws.sent[1].provider_chosen, true);
    assert.notEqual(env.statuses.at(-1), 'blocked');
    ws.frame({ type: 'session_started', session_id: 'native-1', provider: 'solidx' });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'open');

    // Expired later: it restarts on SolidX, still insisting; refused again, it blocks and does not loop.
    ws.frame({ type: 'error', data: { code: 'SESSION_EXPIRED', error: 'Session expired' } });
    await env.settle();
    assert.equal(ws.sent.at(-1).provider_chosen, true);
    const sent = ws.sent.length;
    ws.frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'refused again' } });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'blocked');
    assert.equal(ws.sent.length, sent);
  }
});

test('a refused start without the provider code still blocks, and SolidX itself never loops', async () => {
    const env = setup();
    await env.ready();
    env.client.newSession({ provider: 'codex' });
    await env.settle();
    env.sockets[0].frame({ type: 'error', data: { error: 'Unknown model' } });
    await env.settle();
    assert.equal(env.statuses.at(-1), 'blocked');

    const other = setup();
    await other.ready();
    other.client.newSession({ provider: 'solidx' });
    await other.settle();
    other.sockets[0].frame({ type: 'error', data: { code: 'PROVIDER_UNAVAILABLE', error: 'unexpected' } });
    await other.settle();
    assert.equal(other.statuses.at(-1), 'blocked');
});

test('reopening an expired session restarts with its saved reasoning and speed, and clears restart options afterwards', async () => {
    const env = setup();
    await env.ready();
    const ws = env.sockets[0];
    ws.sent.length = 0;

    env.client.resume('expired-session', { provider: 'codex', model: 'gpt-6-sol', reasoning: 'high', speed: 'fast' });
    await env.settle();
    assert.equal(ws.sent[0].action, 'resume_session');
    assert.equal(ws.sent[0].reasoning, undefined);
    assert.equal(ws.sent[0].speed, undefined);

    ws.frame({ type: 'error', data: { code: 'SESSION_EXPIRED', error: 'Session expired' } });
    await env.settle();
    assert.equal(ws.sent[1].action, 'start_session');
    assert.equal(ws.sent[1].provider, 'codex');
    assert.equal(ws.sent[1].model, 'gpt-6-sol');
    assert.equal(ws.sent[1].reasoning, 'high');
    assert.equal(ws.sent[1].speed, 'fast');

    // A successful session_started (even without reasoning/speed fields) clears restartOptions.
    ws.frame({ type: 'session_started', session_id: 'fresh-1', provider: 'codex', model: 'gpt-6-sol' });
    await env.settle();
    assert.equal(env.client.currentSessionOptions.reasoning, undefined);
    assert.equal(env.client.currentSessionOptions.speed, undefined);

    // newSession() also clears any stale restartOptions from an unfinished resume.
    env.client.resume('another-expired', { provider: 'codex', model: 'gpt-6-sol', reasoning: 'high', speed: 'fast' });
    env.client.newSession({ provider: 'solidx' });
    await env.settle();
    const startFrame = ws.sent.at(-1);
    assert.equal(startFrame.action, 'start_session');
    assert.equal(startFrame.reasoning, undefined);
    assert.equal(startFrame.speed, undefined);
});

test('a late handshake reply for a discarded session cannot ready the new session or take its queued message', async () => {
    const env = setup();
    env.client.connect();
    const ws = env.sockets[0];
    ws.open(); // restores session-1 and sends resume_session; its session_started has not arrived yet
    await env.settle();
    env.client.newSession(); // e.g. a prefilled prompt that asks for a new chat
    env.client.send({ action: 'message', session_id: '', content: 'plan this', source: 'prefill' });
    await env.settle();
    env.acknowledge(ws); // the late reply to the resume of session-1
    await env.settle();
    assert.equal(ws.sent.some(frame => frame.action === 'message'), false, 'the message must not go to the discarded session');
    ws.frame({ type: 'session_started', session_id: 'session-2' });
    await env.settle();
    const messages = ws.sent.filter(frame => frame.action === 'message');
    assert.equal(messages.length, 1);
    assert.equal(messages[0].session_id, 'session-2');
    assert.equal(env.client.currentSessionId, 'session-2');
});

test('newSession reports the messages it discards, and send reports whether it accepted a message', async () => {
    const env = setup();
    await env.ready();
    const discarded = [];
    env.client.onDiscarded(actions => discarded.push(...actions));
    env.sockets[0].readyState = 0; // not writable: the message is queued
    env.client.send({ action: 'message', session_id: 'session-1', content: 'queued' });
    env.client.newSession();
    assert.deepEqual(discarded.map(action => action.content), ['queued']);
    env.client.close();
    assert.equal(env.client.send({ action: 'message', session_id: 'x', content: 'late' }), false);
});

test('cancelling another session addresses it and leaves the current one alone', async () => {
    const env = setup();
    await env.ready();
    assert.equal(env.client.cancelSession('authoring-session'), true);
    await env.settle();
    const sent = env.sockets[0].sent.at(-1);
    assert.equal(sent.action, 'cancel');
    assert.equal(sent.session_id, 'authoring-session');
    // It may be gone by now: that error is not about the session on screen.
    env.sockets[0].frame({ type: 'error', data: { error: 'Session not found or expired: authoring-session' } });
    await env.settle();
    assert.equal(env.client.currentSessionId, 'session-1');
    assert.equal(env.sockets[0].sent.filter(a => a.action === 'start_session' && a.session_id === undefined).length, 0);
});

test('a cancel for another session is never queued, so it cannot be re-addressed to the current one', async () => {
    const env = setup();
    assert.equal(env.client.cancelSession('authoring-session'), false);
    await env.ready();
    assert.equal(env.sockets[0].sent.filter(a => a.action === 'cancel').length, 0);
});

test('a cancel by session id on a dropped connection says it was not sent, and is not sent after Resume', async () => {
    const env = setup();
    await env.ready();
    env.sockets[0].drop();
    assert.equal(env.client.cancelSession('session-1'), false);
    assert.equal(env.client.cancelSession('authoring-session'), false);
    env.client.reconnect();
    await env.settle();
    env.sockets.at(-1).open();
    env.acknowledge(env.sockets.at(-1));
    await env.settle();
    assert.equal(env.sockets.length, 2);
    assert.equal(env.sockets.flatMap(s => s.sent).filter(a => a.action === 'cancel').length, 0);
    assert.equal(env.client.cancelSession('session-1'), true);
    await env.settle();
    assert.equal(env.sockets[1].sent.at(-1).session_id, 'session-1');
});
