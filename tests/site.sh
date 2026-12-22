#!/usr/bin/env bash
# A WordPress with invented plugins on 127.0.0.1, for tests/site.test.js. Needs PHP, MySQL and wp-cli. Made for CI.
set -euo pipefail
cd "$(dirname "$0")/.."
export WP_DIR=${WP_DIR:-/tmp/whichplugin-site} SITE=http://127.0.0.1:8090 WP_PASS=$(openssl rand -hex 12)
w() { wp --path="$WP_DIR" "$@"; }
wp core download --path="$WP_DIR" --version="${WP_VERSION:-latest}" --quiet
w config create --dbname=wp_test --dbuser=root --dbpass=root --dbhost=127.0.0.1 --quiet
w db create --quiet
w core install --url="$SITE" --title="Corner Shop" --admin_user=admin --admin_password="$WP_PASS" --admin_email=admin@example.com --skip-email --quiet
mkdir "$WP_DIR/wp-content/plugins/whichplugin"
cp -r whichplugin.php includes assets "$WP_DIR/wp-content/plugins/whichplugin/"
cp -r tests/plugins/* "$WP_DIR/wp-content/plugins/"
w plugin activate shop shop-coupons share-buttons contact seo gallery slider backup cookie whichplugin
w core version
# The site has to answer itself while it answers the browser
PHP_CLI_SERVER_WORKERS=6 php -S 127.0.0.1:8090 -t "$WP_DIR" > /tmp/site.log 2>&1 &
server=$!
trap 'kill $server' EXIT
for i in $(seq 30); do curl -sf -o /dev/null "$SITE" && break; sleep 0.5; done
node --test tests/site.test.js || { grep -v "Accepted\|Closing\|\[200\]" /tmp/site.log | tail -30; exit 1; }
