(function () {
	'use strict';
	var data = window.whichpluginData, search = window.whichpluginSearch;
	var form = document.getElementById('wp-which-form');
	if (!form || !data) return;
	var t = data.texts, plugins = data.plugins;
	var strips = document.getElementById('wp-which-strips'), now = document.getElementById('wp-which-now'), out = document.getElementById('wp-which-out'), go = document.getElementById('wp-which-go');
	var plugs = {}, running = false, stop = false, rounds = 3;

	function say(text) {
		var values = Array.prototype.slice.call(arguments, 1), i = 0;
		return text.replace(/%(?:(\d)\$)?[sd]/g, function (all, n) { return values[n ? n - 1 : i++]; });
	}
	function number(n) { return Math.round(n).toLocaleString(data.locale); }
	function el(tag, name, text) {
		var e = document.createElement(tag);
		if (name) e.className = name;
		if (text !== undefined) e.textContent = text;
		return e;
	}
	function nameOf(file) { return plugins.filter(function (p) { return p.file === file; })[0].name; }
	function names(files) {
		var list = files.map(nameOf);
		return list.length < 2 ? list[0] : list.slice(0, -1).join(', ') + t.and + list[list.length - 1];
	}

	// The strip

	function drawStrips() {
		var perRow = Math.max(3, Math.min(12, Math.floor((strips.clientWidth - 40) / 84))), row;
		strips.textContent = '';
		strips.style.setProperty('--cell', Math.min(128, Math.floor((strips.clientWidth - 40) / Math.min(perRow, plugins.length || 1))) + 'px');
		plugs = {};
		plugins.forEach(function (p, i) {
			if (i % perRow === 0) {
				row = el('div', 'wp-which-strip');
				strips.appendChild(row);
			}
			var cell = el('div', 'wp-which-cell'), plug = el('div', 'wp-which-plug');
			plug.innerHTML = '<svg viewBox="0 0 48 92" width="48" height="92"><path class="cable" d="M24 -80V34"/><path class="pins" d="M17 78v12M31 78v12"/><path class="body" d="M16 32h16v8h5a5 5 0 0 1 5 5v27a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V45a5 5 0 0 1 5-5h5z"/></svg>';
			cell.title = p.name;
			cell.appendChild(plug);
			cell.appendChild(el('i', 'wp-which-socket'));
			cell.appendChild(el('span', '', p.name));
			row.appendChild(cell);
			plugs[p.file] = cell;
		});
	}
	function pull(off, mark) {
		plugins.forEach(function (p) {
			var on = off.indexOf(p.file) >= 0;
			plugs[p.file].classList.toggle('off', on);
			plugs[p.file].classList.toggle('bad', !!mark && on);
		});
	}

	// The answers

	function result(title, hint, extra) {
		var box = el('section', 'wp-which-result');
		box.appendChild(el('h2', '', title));
		if (hint) box.appendChild(el('p', '', hint));
		(extra || []).forEach(function (e) { if (e) box.appendChild(e); });
		out.appendChild(box);
		return box;
	}
	function errorBox(answer) {
		if (!answer || !answer.error) return null;
		var box = el('div', 'wp-which-error');
		box.appendChild(el('b', '', t.message));
		// WordPress adds the path a second time, and the way there
		box.appendChild(el('code', '', answer.error.split('\nStack trace')[0]));
		if (answer.file) box.appendChild(el('small', '', answer.file + ':' + answer.line));
		return box;
	}
	function listLink() {
		var a = el('a', 'wp-which-link', t.pluginList);
		a.href = data.pluginList;
		return a;
	}
	function showSpeed(r) {
		var most = Math.max.apply(null, r.rows.map(function (x) { return x.sure ? x.ms : 0; }).concat(1));
		var list = el('ol', 'wp-which-bars');
		r.rows.forEach(function (x) {
			var li = el('li', x.sure ? 'sure' : ''), head = el('div', 'name');
			head.appendChild(el('strong', '', x.plugin.name));
			var others = x.off.filter(function (f) { return f !== x.plugin.file; });
			if (others.length) head.appendChild(el('small', '', say(t.together, names(others))));
			li.appendChild(head);
			var bar = el('div', 'bar'), fill = el('i');
			fill.style.width = (x.sure ? Math.max(1, 100 * x.ms / most) : 0) + '%';
			bar.appendChild(fill);
			li.appendChild(bar);
			var says = el('div', 'says');
			says.appendChild(el('b', '', x.error ? t.cannot : x.sure ? say(t.costs, number(x.ms)) : t.hardly));
			if (!x.error && x.queries > 1) says.appendChild(el('small', '', say(t.queries, x.queries)));
			li.appendChild(says);
			list.appendChild(li);
		});
		var slow = r.rows.some(function (x) { return x.sure; });
		result(say(t.pageTakes, number(r.page), number(r.queries)), (slow ? '' : t.nobody + ' ') + say(t.noise, number(Math.max(1, r.noise))), [list]);
	}
	function showBroken(r) {
		if (r.state === 'fine') return result(t.fine, t.fineHint);
		if (r.state === 'elsewhere') return result(t.elsewhere, t.elseHint, [errorBox(r.answer)]);
		r.groups.forEach(function (group, i) {
			var one = group.length === 1;
			result((i ? t.also : '') + say(one ? t.one : t.pair, names(group)), one ? t.oneHint : t.pairHint, i ? [] : [errorBox(r.answer), listLink()]);
		});
		pull([].concat.apply([], r.groups), true);
	}
	function showProblem(e) {
		if (e.message === 'stopped') return result(t.stopped);
		if (e.message === 'broken') {
			var button = el('button', 'wp-which-link', t.findIt);
			button.type = 'button';
			button.onclick = function () {
				form.kind.value = 'broken';
				form.rule.value = 'error';
				fields();
				form.requestSubmit();
			};
			return result(t.brokenNow, '', [errorBox(e.answer), button]);
		}
		if (e.message === 'unmeasured') return result(t.unmeasured, say(t.unmHint, e.answer.status, e.answer.location ? ' (' + e.answer.location + ')' : ''));
		if (e.code === 'whichplugin_url') return result(t.url);
		if (e.code === 'rest_cookie_invalid_nonce' || e.code === 'rest_forbidden') return result(t.session);
		return result(t.reach, say(t.reachHint, e.message));
	}

	// The work

	async function tryIt(off) {
		var response = await fetch(data.rest, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': data.nonce },
			body: JSON.stringify({ url: form.url.value, off: off, find: form.rule.value === 'error' ? '' : form.find.value })
		});
		var answer;
		try { answer = await response.json(); } catch (e) { throw new Error('HTTP ' + response.status); }
		if (!response.ok) { var problem = new Error(answer.message || 'HTTP ' + response.status); problem.code = answer.code; throw problem; }
		return answer;
	}
	function onStep(s) {
		pull(s.off);
		var what = s.plugin ? say(t.without, s.plugin.name) : !s.off.length ? t.allIn : s.off.length === 1 ? say(t.without, nameOf(s.off[0])) : say(t.withoutN, s.off.length);
		now.textContent = (s.total ? say(t.step, s.done + 1, s.total) : say(t.stepN, s.done + 1)) + ': ' + what;
	}
	function fields() {
		var broken = form.kind.value === 'broken', text = broken && form.rule.value !== 'error';
		form.querySelector('[data-only=broken]').hidden = !broken;
		form.querySelector('[data-only=text]').hidden = !text;
		form.find.required = text;
		go.textContent = running ? t.stop : broken ? t.search : t.start;
		go.disabled = !plugins.length;
		if (!running) now.textContent = !plugins.length ? t.none : broken ? t.idleBroken : say(t.idleSlow, 2 + rounds * (2 * plugins.length + 1));
	}

	form.addEventListener('change', function () { if (!running) fields(); });
	form.addEventListener('submit', async function (event) {
		event.preventDefault();
		if (running) { stop = true; go.disabled = true; return; }
		running = true;
		stop = false;
		out.textContent = '';
		fields();
		Array.prototype.forEach.call(form.elements, function (e) { if (e !== go) e.disabled = true; });
		var options = { rounds: rounds, onStep: onStep, stopped: function () { return stop; } };
		try {
			if (form.kind.value === 'broken') showBroken(await search.findBreakers(plugins, tryIt, form.rule.value, options));
			else { showSpeed(await search.measure(plugins, tryIt, options)); pull([]); }
		} catch (e) {
			pull([]);
			showProblem(e);
		}
		running = false;
		Array.prototype.forEach.call(form.elements, function (e) { e.disabled = false; });
		fields();
		now.textContent = '';
	});
	window.addEventListener('resize', function () { if (!running) drawStrips(); });
	drawStrips();
	fields();
}());
