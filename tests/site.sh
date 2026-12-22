#!/usr/bin/env bash
# A WordPress with invented plugins on 127.0.0.1, for tests/site.test.js. Needs PHP, MySQL and wp-cli. Made for CI.
set -euo pipefail
cd "$(dirname "$0")/.."
export WP_DIR=${WP_DIR:-/tmp/whichplugin-site} SITE=http://127.0.0.1:8090 WP_PASS=$(openssl rand -hex 12)
w() { wp --path="$WP_DIR" "$@"; }
wp core download --path="$WP_DIR" --version="${WP_VERSION:-latest}" --quiet
w config create --dbname=wp_test --dbuser=root --dbpass=root --dbhost=127.0.0.1 --quiet
# An old WordPress would update itself in the middle of the tests
w config set AUTOMATIC_UPDATER_DISABLED true --raw --quiet
w db create --quiet
w core install --url="$SITE" --title="Corner Shop" --admin_user=admin --admin_password="$WP_PASS" --admin_email=admin@example.com --skip-email --quiet
mkdir "$WP_DIR/wp-content/plugins/whichplugin"
cp -r whichplugin.php includes assets "$WP_DIR/wp-content/plugins/whichplugin/"
cp -r tests/plugins/* "$WP_DIR/wp-content/plugins/"
w plugin activate shop shop-coupons share-buttons contact seo gallery slider backup cookie whichplugin
w core version
# nginx and PHP-FPM as on a real server: the site has to answer itself while it answers the browser
run=$(mktemp -d)
cat > "$run/fpm.conf" <<EOF
[global]
error_log = $run/fpm.log
daemonize = no
[www]
listen = 127.0.0.1:9095
pm = static
pm.max_children = 6
catch_workers_output = yes
php_admin_value[error_log] = $run/php.log
php_admin_flag[log_errors] = on
EOF
cat > "$run/nginx.conf" <<EOF
daemon off;
pid $run/nginx.pid;
error_log $run/nginx.log;
events {}
http {
  include /etc/nginx/mime.types;
  access_log off;
  client_body_temp_path $run/b; proxy_temp_path $run/p; fastcgi_temp_path $run/f; uwsgi_temp_path $run/u; scgi_temp_path $run/s;
  server {
    listen 127.0.0.1:8090;
    root $WP_DIR;
    index index.php;
    location / { try_files \$uri \$uri/ /index.php?\$args; }
    location ~ \.php\$ { include /etc/nginx/fastcgi_params; fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name; fastcgi_pass 127.0.0.1:9095; }
  }
}
EOF
"$(command -v "php-fpm$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')" || command -v php-fpm)" -y "$run/fpm.conf" &
fpm=$!
nginx -e "$run/nginx.log" -c "$run/nginx.conf" &
nginx=$!
trap 'kill $fpm $nginx' EXIT
for i in $(seq 30); do curl -sf -o /dev/null "$SITE" && break; sleep 0.5; done
node --test tests/site.test.js || { tail -n 25 "$run"/*.log; exit 1; }
