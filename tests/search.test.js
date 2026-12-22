'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../assets/search.js');

const make = (n, needs = {}) => Array.from({ length: n }, (_, i) => ({ file: `p${i}/p${i}.php`, slug: `p${i}`, name: `P${i}`, needs: (needs[i] || []).map(j => `p${j}`) }));
const f = i => `p${i}/p${i}.php`;
const good = { status: 200, error: '', found: true, measured: true, ms: 100, queries: 10 };

test('plugins that need another one go with it, also in a chain', () => {
	const plugins = make(5, { 1: [0], 2: [1], 4: [3] });
	assert.deepEqual(s.withDependents([f(0)], plugins), [f(0), f(1), f(2)]);
	assert.deepEqual(s.withDependents([f(2)], plugins), [f(2)]);
	assert.deepEqual(s.withDependents([], plugins), []);
	const circle = make(2, { 0: [1], 1: [0] });
	assert.deepEqual(s.withDependents([f(0)], circle), [f(0), f(1)]);
});

test('one broken plugin is found wherever it is, without trying all', async () => {
	const plugins = make(30);
	for (let bad = 0; bad < 30; bad++) {
		const answer = await s.findBreakers(plugins, async off => (off.includes(f(bad)) ? good : { ...good, status: 500 }), 'error');
		assert.equal(answer.state, 'found');
		assert.deepEqual(answer.groups, [[f(bad)]]);
		assert.ok(answer.loads <= 14, `${answer.loads} loads`);
	}
});

test('two plugins that do not get along are found as a pair', async () => {
	const plugins = make(9);
	for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
		const answer = await s.findBreakers(plugins, async off => (off.includes(f(a)) || off.includes(f(b)) ? good : { ...good, found: false }), 'missing');
		assert.deepEqual(answer.groups, [[f(a), f(b)]]);
	}
});

test('two broken plugins are both found', async () => {
	const answer = await s.findBreakers(make(12), async off => (off.includes(f(3)) && off.includes(f(10)) ? { ...good, found: false } : good), 'unwanted');
	assert.deepEqual(answer.groups.flat().sort(), [f(10), f(3)]);
	assert.equal(answer.groups.length, 2);
});

test('a page that is fine, or broken without plugins too, blames nobody', async () => {
	assert.equal((await s.findBreakers(make(4), async () => good, 'error')).state, 'fine');
	const theme = await s.findBreakers(make(4), async () => ({ ...good, error: 'x' }), 'error');
	assert.equal(theme.state, 'elsewhere');
	assert.equal(theme.loads, 2);
	assert.equal((await s.findBreakers([], async () => good, 'error')).state, 'fine');
});

test('a broken plugin that others need is blamed, and they are not', async () => {
	const plugins = make(6, { 4: [2], 5: [2] });
	const answer = await s.findBreakers(plugins, async off => {
		for (const p of plugins) for (const n of p.needs) assert.ok(off.includes(p.file) || !off.includes(f(+n.slice(1))), 'an add-on ran without its plugin');
		return off.includes(f(2)) ? good : { ...good, status: 500 };
	}, 'error');
	assert.deepEqual(answer.groups, [[f(2)]]);
});

/** A server whose speed drifts and jumps. */
function server(costs, seed = 7) {
	let n = 0, r = seed;
	const random = () => (r = (r * 16807) % 2147483647) / 2147483647;
	return async off => {
		n++;
		const ms = 80 + n * 0.4 + random() * 8 + (random() < 0.05 ? 150 : 0) + costs.reduce((sum, c, i) => sum + (off.includes(f(i)) ? 0 : c), 0);
		return { ...good, ms, queries: 10 + costs.filter((c, i) => c > 20 && !off.includes(f(i))).length };
	};
}

test('slow plugins are put in order although the server drifts', async () => {
	let right = 0;
	for (let seed = 1; seed <= 40; seed++) {
		const out = await s.measure(make(6), server([0, 60, 0, 200, 0, 0], seed), { rounds: 5 });
		if (out.rows[0].plugin.file === f(3) && out.rows[1].plugin.file === f(1) && Math.abs(out.rows[0].ms - 200) < 15) right++;
		assert.equal(out.rows[0].queries, 1);
	}
	assert.ok(right >= 38, `${right} of 40`);
});

test('plugins that cost nothing are not called slow', async () => {
	let wrong = 0;
	for (let seed = 1; seed <= 60; seed++) wrong += (await s.measure(make(6), server([0, 0, 0, 0, 0, 0], seed), { rounds: 5 })).rows.filter(r => r.sure).length;
	assert.ok(wrong <= 5, `${wrong} of 360`);
});

test('a plugin that the page cannot do without gets no time', async () => {
	const out = await s.measure(make(3), async off => (off.includes(f(1)) ? { ...good, status: 500, error: 'gone' } : good), { rounds: 2 });
	const last = out.rows[2];
	assert.equal(last.plugin.file, f(1));
	assert.equal(last.sure, false);
	assert.equal(last.error.error, 'gone');
});

test('a page that is broken or cannot be measured says so, and stopping stops', async () => {
	await assert.rejects(s.measure(make(2), async () => ({ ...good, status: 500 })), /broken/);
	await assert.rejects(s.measure(make(2), async () => ({ ...good, measured: false })), /unmeasured/);
	let n = 0;
	await assert.rejects(s.measure(make(2), async () => { n++; return good; }, { stopped: () => n >= 3 }), /stopped/);
	assert.equal(n, 3);
});

test('the steps add up', async () => {
	let last, n = 0;
	await s.measure(make(4), async () => { n++; return good; }, { rounds: 3, onStep: x => { last = x; } });
	assert.equal(n, last.total);
	assert.equal(last.done, last.total - 1);
});
