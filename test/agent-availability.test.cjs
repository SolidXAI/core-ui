const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

async function availability(settings, canUse = true) {
    let result;
    const exports = {};
    const source = fs.readFileSync(path.resolve(__dirname, '../src/components/core/solid-agent/useAgentAvailability.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
        exports, require(specifier) {
            if (specifier === 'react') return {
                useState: value => { result = value; return [value, next => { result = next; }]; },
                useEffect: fn => fn(),
            };
            if (specifier.endsWith('/solidHttp')) return { solidGet: async url => ({ data: url === '/iam/me' ? { user: { canUseAgent: canUse } } : settings }) };
            if (specifier.endsWith('/settingsPayload')) return { getSettingsMap: value => value };
            throw new Error(specifier);
        },
    });
    exports.useAgentAvailability();
    await new Promise(resolve => setImmediate(resolve));
    return result;
}

test('AgentHub integration and admin launcher visibility are independent settings', async () => {
    const hidden = await availability({ solidAgentEnabled: false, solidxAgentHubEnabled: true, solidxAgentHubBackendUrl: 'https://hub.example' });
    assert.equal(hidden.enabled, true);
    assert.equal(hidden.launcherEnabled, false);
    assert.equal(hidden.agentUrl, 'https://hub.example');
    const disabled = await availability({ solidAgentEnabled: true, solidxAgentHubEnabled: false });
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.launcherEnabled, true);
    assert.equal(disabled.agentUrl, null);
});

test('retired URL settings never supply a fallback and permission checks remain mandatory', async () => {
    const result = await availability({ solidAgentEnabled: 'true', solidxAgentHubEnabled: 'true', solidxAgentBackendUrl: 'http://retired.example' }, false);
    assert.equal(result.agentUrl, null);
    assert.equal(result.canUse, false);
    assert.equal(result.ready, true);
});
