const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

/** The real dropdown, rendered to a plain element tree (it uses no hooks); its UI-library imports are stubbed. */
function load() {
    const file = path.resolve(__dirname, '../src/components/core/solid-agent/AgentProviderDropdown.tsx');
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const jsx = (type, props, key) => ({ type, props: props ?? {}, key });
    const exports = {};
    vm.runInNewContext(source, {
        exports, console,
        require(specifier) {
            if (specifier === 'react') return { default: {} };
            if (specifier === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
            if (specifier === 'lucide-react') return { AlertCircle: () => null };
            if (specifier.endsWith('.module.css')) return { default: new Proxy({}, { get: (_t, name) => String(name) }) };
            if (specifier.endsWith('/SolidSpinner')) return { SolidSpinner: () => null };
            if (specifier.endsWith('/SolidTooltip')) return { SolidTooltip: () => null, SolidTooltipContent: () => null, SolidTooltipTrigger: () => null };
            throw new Error(`Unexpected import ${specifier}`);
        },
    });
    return exports;
}

function items(tree) {
    const found = [];
    const walk = node => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) return node.forEach(walk);
        if (node.type === 'button' && node.key) found.push(node);
        walk(node.props?.children);
    };
    walk(tree);
    return Object.fromEntries(found.map(node => [node.key, node]));
}

const providers = [
    { id: 'solidx', name: 'SolidX', authStatus: 'unauthenticated', message: 'No SolidX model is set up.' },
    { id: 'claude', name: 'Claude', authenticated: true, auth: { status: 'authenticated', label: 'Claude Team' } },
    { id: 'codex', name: 'Codex', authenticated: false, auth: { status: 'unauthenticated' }, message: 'Run codex login.' },
];

test('SolidX with no model stays listed but cannot be picked (picking it left the chat stuck on a refusal)', () => {
    const { AgentProviderDropdown, providerCannotStartChat } = load();
    const picked = [];
    const list = items(AgentProviderDropdown({ providers, selectedProvider: 'claude', loading: false, loadError: false,
        style: {}, onSelect: id => picked.push(id), onRetryProviders() {}, onRetryAuth() {} }));
    assert.deepEqual(Object.keys(list), ['solidx', 'claude', 'codex'], 'every provider is still shown');
    assert.equal(list.solidx.props['aria-disabled'], true);
    assert.match(list.solidx.props.className, /providerItemUnavailable/);
    assert.equal(list.solidx.props.disabled, undefined, 'not the native attribute: the hover tooltip with the reason must still work');
    list.solidx.props.onClick();
    assert.deepEqual(picked, [], 'clicking it does nothing');
    // A CLI that is not signed in can still be picked: its chat opens and says "Not logged in" on the first message.
    list.codex.props.onClick();
    list.claude.props.onClick();
    assert.deepEqual(picked, ['codex', 'claude']);
    assert.equal(list.codex.props['aria-disabled'], undefined);
    assert.equal(providerCannotStartChat({ id: 'solidx', authStatus: 'authenticated' }), false, 'SolidX with a model can be picked');
});
