// Drives a real WordPress with a real browser. tests/site.sh sets it up.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');

const site = process.env.SITE, dir = process.env.WP_DIR;
const wp = (...args) => execFileSync('wp', ['--path=' + dir, ...args], { encoding: 'utf8' }).trim();
mkdirSync('pictures', { recursive: true });

test('whichplugin on a real site', { timeout: 400000 }, async t => {
	const browser = await chromium.launch();
	const page = await browser.newPage({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 2 });
	const errors = [];
	page.on('pageerror', e => errors.push(e.message));
	const shot = name => page.locator('.wp-which').screenshot({ path: `pictures/${name}.png` });
	const open = async () => { await page.goto(site + '/wp-admin/tools.php?page=whichplugin'); await page.waitForSelector('.wp-which-cell'); };
	const search = async (rule, find) => {
		await page.getByText(/^(The site is broken|Site bozuk)$/).click();
		await page.selectOption('[name=rule]', rule);
		if (find) await page.fill('[name=find]', find);
		await page.click('#wp-which-go');
		await page.waitForSelector('.wp-which-result', { timeout: 90000 });
		return page.locator('#wp-which-out').innerText();
	};
	const active = wp('plugin', 'list', '--status=active', '--field=name');
	const before = wp('option', 'get', 'active_plugins', '--format=json');

	await page.goto(site + '/wp-login.php');
	await page.fill('#user_login', 'admin');
	await page.fill('#user_pass', process.env.WP_PASS);
	await page.click('#wp-submit');
	await page.waitForURL(/wp-admin/);

	await t.test('the slow plugins are on top, in order', async () => {
		await open();
		assert.equal(await page.locator('.wp-which-cell').count(), 9);
		await shot('start');
		await page.click('#wp-which-go');
		const started = Date.now();
		try {
			await page.waitForSelector('.wp-which-cell.off', { timeout: 30000 });
			// Slowly, for the picture
			const slowly = async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); };
			await page.route(/whichplugin(%2F|\/)v1/, slowly);
			await page.waitForTimeout(1700);
			if (!await page.locator('.wp-which-cell.off').count()) await page.waitForSelector('.wp-which-cell.off');
			await page.waitForTimeout(300);
			await shot('running');
			await page.unroute(/whichplugin(%2F|\/)v1/, slowly);
			await page.waitForSelector('.wp-which-bars', { timeout: 90000 });
		} catch (e) {
			console.log(`after ${Date.now() - started} ms: ${await page.locator('#wp-which-now').innerText()} / ${await page.locator('#wp-which-out').innerText()}`);
			await shot('stuck');
			throw e;
		}
		await shot('slow');
		const rows = await page.locator('.wp-which-bars li').allInnerTexts();
		console.log(rows.map(r => r.replace(/\s*\n\s*/g, ' | ')).join('\n'));
		assert.match(rows[0], /Corner Shop\n/);
		assert.match(rows[0], /Corner Shop Coupons, which needs it/);
		assert.match(rows[0], /24 queries/);
		assert.match(rows[1], /Share Buttons/);
		const ms = rows.slice(0, 2).map(r => +r.match(/(\d+) ms/)[1]);
		assert.ok(ms[0] > 115 && ms[0] < 200 && ms[1] > 45 && ms[1] < 95, ms.join());
		assert.ok(rows.slice(2).filter(r => !/no measurable/.test(r)).length <= 1);
	});
	await t.test('a page that is fine', async () => {
		await open();
		assert.match(await search('error'), /not broken/);
	});
	await t.test('a plugin with a fatal error', async () => {
		wp('option', 'set', 'demo_fatal', '1');
		await open();
		await page.click('#wp-which-go');
		await page.waitForSelector('.wp-which-result');
		assert.match(await page.locator('#wp-which-out').innerText(), /shows an error/);
		await page.getByText('Find out what breaks it').click();
		await page.getByRole('heading', { name: 'Nightly Backup breaks this page' }).waitFor({ timeout: 60000 });
		const text = await page.locator('#wp-which-out').innerText();
		assert.match(text, /No room for the backup/);
		await shot('broken');
		wp('option', 'delete', 'demo_fatal');
	});
	await t.test('two plugins that do not get along', async () => {
		wp('option', 'set', 'demo_clash', '1');
		await open();
		const text = await search('error');
		assert.match(text, /Photo Gallery and Slider do not get along|Slider and Photo Gallery do not get along/);
		await shot('pair');
		wp('option', 'delete', 'demo_clash');
	});
	await t.test('a text that is missing, and one that should not be there', async () => {
		await open();
		const text = await search('missing', 'a text that is nowhere');
		assert.match(text, /not a plugin/);
		await open();
		assert.match(await search('unwanted', 'Share this page'), /Share Buttons Deluxe breaks this page/);
	});
	await t.test('a page of somebody else is refused', async () => {
		for (const url of ['https://example.com/', 'http://127.0.0.1:3306/', site.replace('://', '://a@'), 'file:///etc/passwd']) {
			await open();
			await page.fill('[name=url]', url);
			await page.click('#wp-which-go');
			await page.waitForSelector('.wp-which-result');
			assert.match(await page.locator('#wp-which-out').innerText(), /not a page of this site/, url);
		}
	});
	await t.test('strangers cannot use it', async () => {
		const answer = await fetch(site + '/?rest_route=/whichplugin/v1/try', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"url":"/"}' });
		assert.equal(answer.status, 401);
		const time = Math.floor(Date.now() / 1000), list = Buffer.from('["share-buttons/share-buttons.php"]').toString('base64url');
		for (const pass of ['x', `${time}.${list}.`, `${time}.${list}.${'0'.repeat(64)}`]) {
			const html = await (await fetch(site, { headers: { 'X-Whichplugin': pass } })).text();
			assert.match(html, /Share this page/);
			assert.doesNotMatch(html, /whichplugin:/);
		}
	});
	await t.test('Turkish, and on a phone', async () => {
		wp('user', 'meta', 'update', '1', 'locale', 'tr_TR');
		wp('option', 'set', 'demo_fatal', '1');
		await open();
		assert.match(await page.locator('.wp-which h1').innerText(), /Hangi eklenti/);
		assert.match(await search('error'), /Bu sayfayı bozan: Nightly Backup/);
		await shot('tr');
		await page.setViewportSize({ width: 390, height: 844 });
		await open();
		await page.waitForTimeout(300);
		assert.ok(await page.evaluate(() => document.querySelector('.wp-which').scrollWidth <= window.innerWidth));
		await shot('phone');
		wp('option', 'delete', 'demo_fatal');
	});
	await t.test('nothing was changed, and the helper goes away', async () => {
		assert.equal(wp('plugin', 'list', '--status=active', '--field=name'), active);
		assert.equal(wp('option', 'get', 'active_plugins', '--format=json'), before);
		assert.match(wp('eval', 'echo is_file(WPMU_PLUGIN_DIR . "/whichplugin-helper.php") ? "there" : "gone";'), /there/);
		wp('plugin', 'deactivate', 'whichplugin');
		assert.match(wp('eval', 'echo is_file(WPMU_PLUGIN_DIR . "/whichplugin-helper.php") || get_option("whichplugin_secret") ? "there" : "gone";'), /gone/);
	});
	assert.deepEqual(errors, []);
	await browser.close();
});
