const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load() {
    const exports = {};
    const source = fs.readFileSync(path.resolve(__dirname, '../src/components/core/solid-agent/client/modelList.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
        { exports, require(specifier) { throw new Error(specifier); } });
    return exports.nextModelList;
}

const nextModelList = load();
const opus = { id: 'opus', name: 'Opus', reasoning_efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], default_reasoning: 'high',
    speed_tiers: [{ id: 'fast', name: 'Fast' }], default_speed: 'standard' };
const sonnet = { id: 'sonnet', name: 'Sonnet' };

test('a failed or empty fetch keeps the same provider\'s list (review: the picker was emptied)', () => {
    assert.deepEqual(nextModelList([opus, sonnet], null, true), [opus, sonnet]);
    assert.deepEqual(nextModelList([opus, sonnet], [], true), [opus, sonnet]);
});

test('another provider\'s list never stays', () => {
    assert.equal(nextModelList([opus], null, false).length, 0);
    assert.deepEqual(nextModelList([opus], [sonnet], false), [sonnet]);
});

test('a partial refresh keeps the effort and Fast choices already known', () => {
    const merged = nextModelList([opus, sonnet], [{ id: 'opus', name: 'Opus 5' }, { id: 'haiku', name: 'Haiku' }], true);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].name, 'Opus 5');
    assert.deepEqual(merged[0].reasoning_efforts, opus.reasoning_efforts);
    assert.equal(merged[0].default_reasoning, 'high');
    assert.deepEqual(merged[0].speed_tiers, opus.speed_tiers);
    assert.equal(merged[1].id, 'haiku');
});

test('fresh choices from the refresh win over the known ones', () => {
    const fresh = { id: 'opus', name: 'Opus', reasoning_efforts: [{ id: 'max', name: 'Max' }], default_reasoning: 'max' };
    assert.deepEqual(nextModelList([opus], [fresh], true)[0].reasoning_efforts, fresh.reasoning_efforts);
});
