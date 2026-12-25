const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { matchRoutes } = require('react-router');

// Execute real registration, aggregation and routing code. Only screen components
// and the unrelated extension registry are replaced at the UI boundary.
function setup() {
  const root = path.resolve(__dirname, '../src');
  const cache = new Map();
  const real = new Set(['routes/customLayouts', 'routes/SolidLayoutRegistry', 'routes/solidRoutes', 'modules/solidUiModule']);
  function load(rel) {
    if (cache.has(rel)) return cache.get(rel);
    const file = ['.ts', '.tsx'].map(ext => path.join(root, rel + ext)).find(fs.existsSync);
    const exports = {};
    cache.set(rel, exports);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const resolve = spec => {
      if (!spec.startsWith('.')) return require(spec);
      const target = path.relative(root, path.resolve(path.dirname(file), spec));
      if (real.has(target)) return load(target);
      return new Proxy({}, { get: (_, key) => key });
    };
    vm.runInThisContext(`(function(exports, require) {${code}\n})`, { filename: file })(exports, resolve);
    return exports;
  }
  return { ...load('routes/customLayouts'), ...load('routes/SolidLayoutRegistry'), ...load('modules/solidUiModule'), ...load('routes/solidRoutes') };
}
const layout = (over = {}) => ({
  id: 'merchant-app', name: 'Merchant App', description: 'Merchant payments', entryPath: '/merchant-app/home',
  route: { path: '/merchant-app', children: [
    { path: 'auth/login', element: 'login' },
    { element: 'session', children: [{ element: 'permission', children: [{ element: 'shell', children: [
      { path: 'home', element: 'home' }, { path: ':id', element: 'detail' }, { path: '*', element: 'missing' },
    ] }] }] },
  ] }, ...over,
});

test('aggregates explicit layouts without mutating modules or changing legacy state/route registration', () => {
  const api = setup();
  const definition = layout();
  const reducer = () => ({}), middleware = () => {};
  const runtime = api.createSolidUiModuleRuntime([
    { name: 'payments', layouts: [definition], reducers: { payments: reducer }, middlewares: [middleware] },
    { name: 'legacy', routes: { extraRoutes: [{ path: '/about' }], extraAuthRoutes: [{ path: '/auth/hello' }], extraAdminRoutes: [{ path: '/admin/info' }] } },
  ]);
  assert.equal(runtime.routes.layouts[0].moduleName, 'payments');
  assert.equal(definition.moduleName, undefined);
  assert.equal(runtime.reducers.payments, reducer);
  assert.equal(runtime.middlewares[0], middleware);
  assert.equal(runtime.routes.extraRoutes[0].path, '/about');
  const routes = api.getSolidRoutes(runtime.routes);
  assert.deepEqual(matchRoutes(routes, '/merchant-app/home').map(m => m.route.element), [undefined, 'session', 'permission', 'shell', 'home']);
  assert.deepEqual(matchRoutes(routes, '/merchant-app/auth/login').map(m => m.route.element), [undefined, 'login']);
  assert.equal(matchRoutes(routes, '/merchant-app/unknown/deeper').at(-1).route.element, 'missing');
  assert.equal(matchRoutes(routes, '/about').at(-1).route.path, '/about');
  for (const url of ['/auth/login', '/auth/hello', '/admin', '/admin/info', '/studio', '/landing', '/embed/admin', '/error', '/', '/unknown']) {
    const baseline = api.getSolidRoutes({ ...runtime.routes, layouts: [] });
    assert.deepEqual(matchRoutes(routes, url), matchRoutes(baseline, url), `built-in/legacy route changed: ${url}`);
  }
});

test('discovery modes preserve legacy cards, use declared entry paths, and never filter routes', () => {
  const api = setup();
  const layouts = [layout({ moduleName: 'payments' })];
  const legacy = [{ path: '/about' }];
  const mixed = api.getSolidLayoutEntries(legacy, layouts);
  assert.deepEqual(mixed.map(e => [e.title, e.to, e.source]), [
    ['Merchant App', '/merchant-app/home', 'registered'], ['About', '/about', 'legacy'],
  ]);
  assert.equal(mixed[0].id, 'merchant-app');
  assert.equal(mixed[0].moduleName, 'payments');
  assert.equal(api.getSolidLayoutEntries(legacy, layouts, 'explicit').length, 1);
  assert.equal(api.getSolidLayoutEntries(legacy, layouts, 'legacy').length, 2);
  for (const layoutDiscoveryMode of ['explicit', 'mixed', 'legacy']) {
    const routes = api.getSolidRoutes({ extraRoutes: legacy, layouts, layoutDiscoveryMode });
    assert.ok(matchRoutes(routes, '/about'));
    assert.equal(matchRoutes(routes, '/merchant-app/home').at(-1).route.element, 'home');
  }
});

test('legacy-only pathless custom trees still infer the original name and first URL', () => {
  const api = setup();
  const legacy = [{ children: [{ path: '/merchant-app/auth/login' }, { path: '/merchant-app/home' }] }];
  const runtime = api.createSolidUiModuleRuntime([{ name: 'old', routes: { extraRoutes: legacy } }]);
  api.getSolidRoutes(runtime.routes);
  assert.deepEqual(api.getSolidLayoutEntries(legacy).map(e => [e.path, e.title, e.to]), [
    ['/merchant-app', 'Merchant App', '/merchant-app/auth/login'],
  ]);
});

test('supports root applications, public leaf experiences and existing absolute descendants', () => {
  const { validateSolidLayouts } = setup();
  validateSolidLayouts([layout({ entryPath: '/workspace', route: { path: '/', children: [{ path: 'workspace' }] } })]);
  validateSolidLayouts([layout({ id: 'about', entryPath: '/about', route: { path: '/about', element: 'about' } })]);
  validateSolidLayouts([layout({ route: { path: '/merchant-app', children: [{ path: '/merchant-app/home' }] } })]);
  validateSolidLayouts([layout({ entryPath: '/v1.0/portal', route: { path: '/v1.0/portal' } })]);
});

test('rejects invalid identities, escaped routes, unsuitable entries and duplicate ownership', () => {
  const { validateSolidLayouts, createSolidUiModuleRuntime, getSolidRoutes } = setup();
  const invalid = [
    [layout({ id: '' }), /identifier/],
    [layout({ name: ' ' }), /name and description/],
    [layout({ description: '' }), /name and description/],
    [layout({ route: { path: 'relative' } }), /static absolute/],
    [layout({ route: { path: '/:tenant' } }), /static absolute/],
    [layout({ route: { path: '/admin' } }), /reserved/],
    [layout({ entryPath: '/', route: { path: '/', children: [{ path: 'admin' }] } }), /reserved/],
    [layout({ entryPath: '/elsewhere' }), /within/],
    [layout({ entryPath: '/merchant-app/:id' }), /concrete/],
    [layout({ entryPath: '/merchant-app/missing/deeper' }), /wildcard/],
    [layout({ route: { path: '/merchant-app', children: [{ path: '/outside' }] } }), /escapes/],
  ];
  for (const [definition, message] of invalid) assert.throws(() => validateSolidLayouts([definition]), message);
  assert.throws(() => createSolidUiModuleRuntime([{ name: 'one', layouts: [layout()] }, { name: 'two', layouts: [layout()] }]), /module "two".*duplicate layout id/);
  assert.throws(() => validateSolidLayouts([layout(), layout({ id: 'other' })]), /already owned/);
  assert.throws(() => getSolidRoutes({ layouts: [layout()], extraRoutes: [{ children: [{ path: '/merchant-app/home' }] }] }), /also registered in extraRoutes/);
  assert.throws(() => validateSolidLayouts([layout({ entryPath: '/merchant-app/not-real', route: { path: '/merchant-app', children: [{ path: 'home' }] } })]), /must match/);
});

test('provider overrides auto-discovery and accepts the existing routes-only API', () => {
  const api = setup();
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  function Entries() { return React.createElement('span', null, api.useSolidLayoutRegistry().map(e => e.title).join(',')); }
  api.getSolidRoutes({ layouts: [layout()] });
  assert.equal(renderToStaticMarkup(React.createElement(Entries)), '<span>Merchant App</span>');
  assert.equal(renderToStaticMarkup(React.createElement(api.SolidLayoutRegistryProvider, {
    routes: [{ path: '/old-provider' }],
  }, React.createElement(Entries))), '<span>Old Provider</span>');
  assert.equal(renderToStaticMarkup(React.createElement(api.SolidLayoutRegistryProvider, {
    routes: [{ path: '/hidden' }], layouts: [layout()], discoveryMode: 'explicit',
  }, React.createElement(Entries))), '<span>Merchant App</span>');
});
