> **Note:** This project is no longer actively developed. The code and releases stay available.

# whichplugin

**Your WordPress site is slow or broken, and you suspect a plugin. Which one?**

The usual advice is to switch all plugins off, then on again one by one, while your visitors watch the site fall apart. whichplugin does the same for you, but only inside test requests that the site sends to itself. Everybody else sees the site as it always is.

![Nine plugins in a power strip, one of them unplugged](docs/running.png)

## The site is slow

It loads the page with all plugins and without each of them in turn, several times, and shows what each one costs. Servers get faster and slower by themselves, so every time is compared with the loads right before and after, and a difference that is not certain is not shown as one.

![How many milliseconds each plugin costs](docs/slow.png)

## The site is broken

Tell it what is wrong: the page shows an error, a text is missing, or a text is there that should not be. It switches off half of the plugins, then half of the rest, so 30 plugins take about ten loads. It also finds **two plugins that do not get along**, and says so when the reason is not a plugin at all.

![Photo Gallery and Slider do not get along](docs/pair.png)

## Install

1. Download [whichplugin.zip](https://github.com/z00mggwp/whichplugin/releases/latest/download/whichplugin.zip)
2. In WordPress: Plugins → Add New → Upload Plugin
3. Tools → whichplugin

WordPress 6.2 or newer, PHP 7.4 or newer. English and Turkish.

If the admin pages do not open at all, use WordPress' own recovery mode first: whichplugin needs its page to work.

## Is that safe?

- The list of active plugins is never changed. A plugin is left out while one request is running, and nothing is saved
- Only a request with a signed pass can leave plugins out. The pass is made with a secret of your site and is good for two minutes, so a stranger cannot switch your security plugin off
- Only people who may activate plugins can start a test, and only for pages of the same site
- Nothing is sent to anybody else

To leave a plugin out of one request, a small file has to be in `mu-plugins`. It is made when you activate whichplugin and removed when you deactivate it.

## What it cannot do

- It sees pages as a visitor who is not signed in. Admin pages and carts of signed-in customers are [not possible yet](https://github.com/z00mggwp/whichplugin/issues)
- It measures the time on the server, not pictures and scripts in the browser
- A plugin that works only once an hour in the background does not show up

## Develop

`node --test tests/search.test.js` and `php tests/pass.php` need nothing else. `tests/site.sh` sets up a real WordPress with nine invented plugins and drives it with a browser. See [CONTRIBUTING](CONTRIBUTING.md).

MIT License
