<?php
/**
 * Plugin Name:       whichplugin
 * Plugin URI:        https://github.com/z00mggwp/whichplugin
 * Description:       Finds the plugin that slows down or breaks your site. It switches plugins off one at a time, only for its own test requests. Visitors notice nothing.
 * Version:           0.1.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            z00mggwp
 * License:           MIT
 * License URI:       https://opensource.org/license/mit
 * Text Domain:       whichplugin
 */

defined( 'ABSPATH' ) || exit;

define( 'WHICHPLUGIN_FILE', __FILE__ );

require_once __DIR__ . '/includes/pass.php';
require_once __DIR__ . '/includes/texts.php';
require_once __DIR__ . '/includes/helper.php';
require_once __DIR__ . '/includes/plugins.php';
require_once __DIR__ . '/includes/request.php';
require_once __DIR__ . '/includes/page.php';

register_activation_hook( __FILE__, 'whichplugin_helper_install' );
register_deactivation_hook( __FILE__, 'whichplugin_helper_remove' );

add_action( 'admin_menu', 'whichplugin_menu' );
add_action( 'rest_api_init', 'whichplugin_routes' );
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'whichplugin_link' );
