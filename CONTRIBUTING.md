# Contributing

- `assets/search.js` decides what to load next. It knows nothing about WordPress, so change it together with `tests/search.test.js`
- `includes/pass.php` and `includes/switch.php` run in requests of strangers. Keep them small, and let them do nothing without a good pass
- `includes/texts.php` has all texts. A new language is one more list
- No build step, no libraries

Before a pull request, run `node --test tests/search.test.js` and `php tests/pass.php`. The tests on a real WordPress run on GitHub.

When a result is wrong, tell in an issue what the page said, how many plugins are active, and which cache is in front of the site.
