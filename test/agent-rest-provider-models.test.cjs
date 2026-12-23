const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const clientDir = path.resolve(__dirname, '../src/components/core/solid-agent/client');

function transpile(file, context) {
    const source = fs.readFileSync(path.join(clientDir, file), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
}

/** agentRest.ts with the real URL helpers, a stubbed sign-in and a recording fetch. */
function load(auth) {
    const urls = {};
    transpile('agentUrls.ts', { exports: urls, require(specifier) { throw new Error(specifier); } });
    const calls = [];
    const exports = {};
    transpile('agentRest.ts', {
        exports, console, setTimeout, clearTimeout, AbortController, URLSearchParams, encodeURIComponent,
        sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ models: [] }) }; },
        require(specifier) {
            if (specifier === './agentUrls') return urls;
            if (specifier === './agentAuth') return { loadAgentAuth: async () => auth, clearAgentAuth() {}, isExternalAgentAuth: () => false, renewExternalAgentAuth: async () => null };
            throw new Error(specifier);
        },
    });
    return { fetchProviderModels: exports.fetchProviderModels, calls };
}

test('before sign-in, the models call goes to the backend root, not after the ?agentId= part (404 on the manager)', async () => {
    const { fetchProviderModels, calls } = load(null);
    await fetchProviderModels('http://localhost:9001?agentId=3', 'codex');
    assert.equal(calls[0].url, 'http://localhost:9001/api/agent/providers/codex/models');
});

test('once signed in, the models call goes to the agent\'s own worker', async () => {
    const { fetchProviderModels, calls } = load({ httpUrl: 'http://127.0.0.1:9101/', agentToken: 'tok' });
    await fetchProviderModels('http://localhost:9001?agentId=3', 'codex');
    assert.equal(calls[0].url, 'http://127.0.0.1:9101/api/agent/providers/codex/models');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer tok');
});
