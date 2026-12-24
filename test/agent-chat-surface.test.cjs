const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { chromium, expect } = require('@playwright/test');

// Bundle the real component and CSS with React for a browser fixture, without starting a host app.
function fixtureBundle() {
    const modules = new Map();
    const cssFile = path.resolve(__dirname, '../src/components/core/solid-agent/SolidAgent.module.css');
    const css = fs.readFileSync(cssFile, 'utf8');
    function add(file) {
        if (modules.has(file)) return file;
        modules.set(file, '');
        let source = fs.readFileSync(file, 'utf8');
        if (file.endsWith('.css')) {
            const classes = Object.fromEntries([...source.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(match => [match[1], match[1]]));
            source = `module.exports = ${JSON.stringify(classes)};`;
        } else {
            if (file.endsWith('.tsx')) source = ts.transpileModule(source, { compilerOptions: {
                module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.React,
                esModuleInterop: true,
            } }).outputText;
            source = source.replace(/require\(["']([^"']+)["']\)/g, (_match, specifier) => {
                const resolved = require.resolve(specifier, { paths: [path.dirname(file)] });
                add(resolved);
                return `require(${JSON.stringify(resolved)})`;
            });
        }
        modules.set(file, source);
        return file;
    }
    const component = add(path.resolve(__dirname, '../src/components/core/solid-agent/AgentChatSurface.tsx'));
    const react = add(require.resolve('react'));
    const dom = add(require.resolve('react-dom/client'));
    const script = `(() => {
        const process = { env: { NODE_ENV: 'production' } };
        const modules = {${[...modules].map(([file, source]) => `${JSON.stringify(file)}: function(module, exports, require) {\n${source}\n}`).join(',')}};
        const cache = {};
        function require(id) { if (cache[id]) return cache[id].exports; const module = cache[id] = { exports: {} }; modules[id](module, module.exports, require); return module.exports; }
        window.fixture = { React: require(${JSON.stringify(react)}), createRoot: require(${JSON.stringify(dom)}).createRoot,
            ...require(${JSON.stringify(component)}) };
    })();`;
    return { script, css: css.replace(/:global\(([^)]+)\)/g, '$1') };
}

test('the blocker stays inside its chat and leaves the host usable by pointer and keyboard', { timeout: 30000 }, async () => {
    const installedChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browser = await chromium.launch({ headless: true,
        ...(fs.existsSync(installedChrome) ? { executablePath: installedChrome } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
        const { script, css } = fixtureBundle();
        await page.setContent('<div id="fixture"></div>');
        await page.addStyleTag({ content: css + `
            body { margin: 0; font-family: Arial, sans-serif; }
            #shell { display: flex; height: 700px; }
            #host { flex: 1; padding: 24px; }
            #chat { width: 420px; display: flex; flex-direction: column; border: 1px solid #ddd; border-radius: 12px; }
            #chat input, #chat .chatSurfaceContent > button { margin: 20px; }
        ` });
        await page.addScriptTag({ content: script });
        await page.evaluate(() => {
            const { React, createRoot, AgentChatSurface } = window.fixture;
            const h = React.createElement;
            function Fixture() {
                const [blocked, setBlocked] = React.useState(false);
                const [resuming, setResuming] = React.useState(false);
                const [refusal, setRefusal] = React.useState(null);
                const [replaced, setReplaced] = React.useState(false);
                const [clicks, setClicks] = React.useState(0);
                return h('div', { id: 'shell' },
                    h('main', { id: 'host' },
                        h('button', { onClick: () => setClicks(n => n + 1) }, `Host action ${clicks}`),
                        h('button', { onClick: () => setBlocked(true) }, 'Disconnect'),
                        h('button', { onClick: () => { setReplaced(true); setBlocked(true); } }, 'Take over'),
                        h('button', { onClick: () => { setResuming(false); setRefusal('No SolidX model is set up.'); } }, 'Refuse'),
                        h('button', { onClick: () => { setBlocked(false); setResuming(false); setReplaced(false); } }, 'Complete resume')),
                    h('aside', { id: 'chat', className: 'root' }, h(AgentChatSurface, {
                        blocked, refusal, replaced, resuming, onResume: () => setResuming(true),
                    }, h('input', { placeholder: 'Chat composer' }), h('button', {}, 'Send message'))));
            }
            createRoot(document.getElementById('fixture')).render(h(Fixture));
        });
        await page.getByPlaceholder('Chat composer').fill('Keep this draft');
        // Trigger connection loss without moving focus out of the chat.
        await page.getByRole('button', { name: 'Disconnect', exact: true }).evaluate(button => button.click());
        const dialog = page.getByRole('dialog', { name: 'Chat connection lost' });
        await expect(dialog).toBeVisible();
        // A lost connection does not blame another tab: only a takeover says so.
        await expect(dialog).toContainText('lost its connection to the agent runtime');
        await expect(dialog).not.toContainText('another browser tab');
        if (process.env.AGENT_CHAT_SCREENSHOT) await page.screenshot({ path: process.env.AGENT_CHAT_SCREENSHOT });
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeFocused();
        assert.equal(await dialog.getAttribute('aria-modal'), null, 'the host must not be marked as modal background');
        assert.equal(await page.locator('.chatSurfaceContent').evaluate(node => node.inert), true);
        const chat = await page.locator('#chat').boundingBox();
        const overlay = await page.locator('.connectionBlockerOverlay').boundingBox();
        const card = await dialog.boundingBox();
        assert.ok(overlay.x >= chat.x && overlay.x + overlay.width <= chat.x + chat.width);
        assert.ok(overlay.y >= chat.y && overlay.y + overlay.height <= chat.y + chat.height);
        assert.ok(card.x > overlay.x && card.x + card.width < overlay.x + overlay.width, 'card has side spacing');
        assert.equal(await dialog.evaluate(node => getComputedStyle(node).padding), '24px');
        await page.getByRole('button', { name: 'Host action 0' }).click();
        await expect(page.getByRole('button', { name: 'Host action 1' })).toBeVisible();
        await page.getByRole('button', { name: 'Resume', exact: true }).focus();
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#chat').evaluate(node => node.contains(document.activeElement)), false,
            'Tab can leave the chat instead of trapping focus across the host');
        await page.getByRole('button', { name: 'Resume', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Resuming…', exact: true })).toBeDisabled();
        await page.getByRole('button', { name: 'Complete resume', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Complete resume', exact: true })).toBeFocused();
        await expect(page.getByPlaceholder('Chat composer')).toHaveValue('Keep this draft');
        assert.equal(await page.locator('.chatSurfaceContent').evaluate(node => node.inert), false);
        // A takeover by another tab says so.
        await page.getByRole('button', { name: 'Take over', exact: true }).click();
        await expect(dialog).toContainText('opened in another browser tab');
        await page.getByRole('button', { name: 'Complete resume', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        // A narrow and short chat must scroll its blocker, with no spill into the host.
        await page.locator('#chat').evaluate(node => { node.style.width = '280px'; node.style.height = '250px'; });
        await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
        await expect(dialog).toBeVisible();
        await page.getByRole('button', { name: 'Resume', exact: true }).scrollIntoViewIfNeeded();
        assert.equal(await page.locator('.connectionBlockerOverlay').evaluate(node => node.scrollWidth <= node.clientWidth), true);
        await page.getByRole('button', { name: 'Resume', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Resuming…', exact: true })).toBeDisabled();
        // A refused chat shows the agent's reason, not the lost-connection text.
        await page.getByRole('button', { name: 'Refuse', exact: true }).click();
        const refused = page.getByRole('dialog', { name: 'This chat couldn’t be opened' });
        await expect(refused).toContainText('No SolidX model is set up.');
        await expect(refused).not.toContainText('another browser tab');
        await refused.getByRole('button', { name: 'Try again', exact: true }).click();
        await expect(refused.getByRole('button', { name: 'Trying again…', exact: true })).toBeDisabled();
    } finally { await browser.close(); }
});

test('a refused chat can be left by picking another provider, and the dialog returns when none is picked', { timeout: 30000 }, async () => {
    const installedChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browser = await chromium.launch({ headless: true,
        ...(fs.existsSync(installedChrome) ? { executablePath: installedChrome } : {}) });
    try {
        const page = await browser.newPage();
        const { script, css } = fixtureBundle();
        await page.setContent('<div id="fixture"></div>');
        await page.addStyleTag({ content: css + '#fixture { height: 600px; display: flex; flex-direction: column; }' });
        await page.addScriptTag({ content: script });
        await page.evaluate(() => {
            const { React, createRoot, AgentChatSurface, useChooseAnotherProvider } = window.fixture;
            const h = React.createElement;
            // Like the real socket: it changes at once, and the store hears of it a little later.
            const socket = { accepting: false, refusal: 'Codex is turned off.' };
            const isAccepting = () => socket.accepting;
            window.dialogs = [];
            new MutationObserver(() => {
                const title = document.querySelector('[role=dialog] h2')?.textContent ?? null;
                if (window.dialogs.at(-1) !== title) window.dialogs.push(title);
            }).observe(document.getElementById('fixture'), { subtree: true, childList: true, characterData: true });
            function Fixture() {
                const [connection, setConnection] = React.useState('blocked');
                const [recovering, setRecovering] = React.useState(true);
                const [menuOpen, setMenuOpen] = React.useState(false);
                const [switching, setSwitching] = React.useState(false);
                const { choosing, startChoosing } = useChooseAnotherProvider({ menuOpen, switching, connection, recovering, isAccepting });
                React.useEffect(() => {
                    if (connection === 'blocked') setRecovering(true);
                    // The real chat first loads the new chat's history.
                    if (connection === 'open') setTimeout(() => setRecovering(false), 50);
                }, [connection]);
                window.connection = (value, refusal = null) => {
                    socket.accepting = value !== 'blocked';
                    socket.refusal = refusal;
                    queueMicrotask(() => setConnection(value));
                };
                const pick = async (wait) => {
                    setMenuOpen(false);
                    if (wait) { setSwitching(true); await new Promise(resolve => setTimeout(resolve, 50)); }
                    window.connection('connecting');
                    setSwitching(false);
                };
                return h(AgentChatSurface, {
                    blocked: (connection === 'blocked' || recovering) && !choosing, refusal: socket.refusal, resuming: false,
                    onResume() {}, onChooseProvider: () => { startChoosing(); setMenuOpen(true); },
                }, menuOpen && h('div', { role: 'menu' },
                    h('button', { onClick: () => pick(true) }, 'Claude'), h('button', { onClick: () => pick(false) }, 'Same provider'),
                    h('button', { onClick: () => setMenuOpen(false) }, 'Close')));
            }
            createRoot(document.getElementById('fixture')).render(h(Fixture));
        });
        const dialog = page.getByRole('dialog');
        const choose = page.getByRole('button', { name: 'Choose another provider' });
        await choose.click();
        await expect(dialog).toHaveCount(0);
        await page.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toContainText('Codex is turned off.');

        for (const provider of ['Claude', 'Same provider']) {
            await choose.click();
            await page.evaluate(() => { window.dialogs = []; });
            await page.getByRole('button', { name: provider }).click();
            await page.waitForTimeout(200);
            assert.deepEqual(await page.evaluate(() => window.dialogs.filter(Boolean)), [], `${provider}: no dialog while the new chat starts`);
            // Refused too: the dialog is back with the new reason.
            await page.evaluate(() => window.connection('blocked', 'No model.'));
            await expect(dialog).toContainText('No model.');
        }
        await choose.click();
        await page.getByRole('button', { name: 'Claude' }).click();
        await page.waitForTimeout(100);
        await page.evaluate(() => { window.dialogs = []; window.connection('open'); });
        await page.waitForTimeout(200);
        assert.deepEqual(await page.evaluate(() => window.dialogs.filter(Boolean)), [], 'no dialog while the new chat loads its history');
        await expect(dialog).toHaveCount(0);
        // Leaving a refusal does not hide a connection lost later.
        await page.evaluate(() => window.connection('blocked'));
        await expect(dialog).toContainText('Chat connection lost');
        await expect(choose).toHaveCount(0);
    } finally { await browser.close(); }
});
