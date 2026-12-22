/**
 * How the plugin is found. No page and no WordPress in here, so that node can test it.
 */
(function (root) {
	'use strict';

	/** A plugin cannot run without the ones it needs, so they are switched off together. */
	function withDependents(off, plugins) {
		var set = {}, grew = true;
		off.forEach(function (file) { set[file] = true; });
		while (grew) {
			grew = false;
			var slugs = plugins.filter(function (p) { return set[p.file]; }).map(function (p) { return p.slug; });
			plugins.forEach(function (p) {
				if (!set[p.file] && (p.needs || []).some(function (slug) { return slugs.indexOf(slug) >= 0; })) {
					set[p.file] = grew = true;
				}
			});
		}
		return plugins.filter(function (p) { return set[p.file]; }).map(function (p) { return p.file; });
	}

	function median(list) {
		if (!list.length) return NaN;
		var s = list.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1;
		return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
	}

	function failed(answer) { return !!answer.error || answer.status >= 500; }

	function isBroken(answer, rule) {
		if (failed(answer)) return true;
		if (rule === 'missing') return !answer.found;
		if (rule === 'unwanted') return !!answer.found;
		return false;
	}

	/**
	 * Loads the page with everything on and then without each plugin, several times. Every time without a plugin is
	 * compared with the times with everything on right before and after it, because servers get slower and faster.
	 */
	async function measure(plugins, tryIt, options) {
		options = options || {};
		var rounds = options.rounds || 3, step = options.onStep || function () {}, stopped = options.stopped || function () { return false; };
		var total = 2 + rounds * (2 * plugins.length + 1), done = 0, all = [];
		var rows = plugins.map(function (p) { return { plugin: p, off: withDependents([p.file], plugins), diffs: [], queries: [], error: null }; });

		async function load(off, row) {
			if (stopped()) throw new Error('stopped');
			step({ done: done, total: total, off: off, plugin: row ? row.plugin : null });
			var answer = await tryIt(off);
			done++;
			return answer;
		}
		async function full() {
			var answer = await load([], null);
			if (failed(answer) || !answer.measured) { var e = new Error(failed(answer) ? 'broken' : 'unmeasured'); e.answer = answer; throw e; }
			return answer;
		}

		// The first ones fill caches of the server and do not count
		await full(); await full();
		for (var r = 0; r < rounds; r++) {
			var before = await full();
			all.push(before);
			for (var i = 0; i < rows.length; i++) {
				var row = rows[i], without = await load(row.off, row), after = await full();
				all.push(after);
				if (failed(without) || !without.measured) row.error = without;
				else {
					row.diffs.push((before.ms + after.ms) / 2 - without.ms);
					row.queries.push(after.queries - without.queries);
				}
				before = after;
			}
		}
		var times = all.map(function (a) { return a.ms; }), page = median(times);
		var noise = median(times.map(function (t) { return Math.abs(t - page); }));
		return {
			page: page,
			noise: noise,
			queries: median(all.map(function (a) { return a.queries; })),
			rows: rows.map(function (row) {
				var ms = median(row.diffs);
				return {
					plugin: row.plugin, off: row.off, ms: ms, queries: median(row.queries), error: row.error,
					// Slower every single time, and by more than the page changes by itself
					sure: !row.error && row.diffs.length > 1 && ms > Math.max(2, noise) && row.diffs.every(function (d) { return d > 0; })
				};
			}).sort(function (a, b) { return (a.error ? 1 : 0) - (b.error ? 1 : 0) || b.ms - a.ms; })
		};
	}

	/**
	 * The smallest group of plugins that is enough to break the page. One plugin, or two that do not get along.
	 * Halves first, so 30 plugins take about 10 loads and not 30. (Zeller's delta debugging.)
	 */
	async function smallest(files, breaks) {
		var parts = 2;
		while (files.length > 1) {
			var size = Math.ceil(files.length / parts), groups = [], next = null;
			for (var i = 0; i < files.length; i += size) groups.push(files.slice(i, i + size));
			for (i = 0; i < groups.length && !next; i++) if (await breaks(groups[i])) next = { files: groups[i], parts: 2 };
			for (i = 0; i < groups.length && !next && groups.length > 2; i++) {
				var rest = files.filter(function (f) { return groups[i].indexOf(f) < 0; });
				if (await breaks(rest)) next = { files: rest, parts: Math.max(groups.length - 1, 2) };
			}
			if (next) { files = next.files; parts = next.parts; }
			else if (size === 1) break;
			else parts = Math.min(parts * 2, files.length);
		}
		return files;
	}

	async function findBreakers(plugins, tryIt, rule, options) {
		options = options || {};
		var step = options.onStep || function () {}, stopped = options.stopped || function () { return false; };
		var all = plugins.map(function (p) { return p.file; }), done = 0, seen = {};

		/** Loads the page with only these on. */
		async function breaks(on) {
			var off = withDependents(all.filter(function (f) { return on.indexOf(f) < 0; }), plugins), key = off.join('|');
			if (!(key in seen)) {
				if (stopped()) throw new Error('stopped');
				step({ done: done, off: off });
				seen[key] = await tryIt(off);
				done++;
			}
			return isBroken(seen[key], rule);
		}

		if (!await breaks(all)) return { state: 'fine', groups: [], loads: done };
		var first = seen[''];
		if (await breaks([])) return { state: 'elsewhere', groups: [], loads: done, answer: first };
		var left = all, groups = [];
		while (groups.length < 5 && left.length && await breaks(left)) {
			var group = await smallest(left, breaks);
			groups.push(group);
			// A second problem can hide behind the first
			var gone = withDependents(group, plugins);
			left = left.filter(function (f) { return gone.indexOf(f) < 0; });
		}
		return { state: 'found', groups: groups, loads: done, answer: first };
	}

	var api = { withDependents: withDependents, median: median, isBroken: isBroken, measure: measure, smallest: smallest, findBreakers: findBreakers };
	if (typeof module === 'object' && module.exports) module.exports = api;
	else root.whichpluginSearch = api;
}(this));
