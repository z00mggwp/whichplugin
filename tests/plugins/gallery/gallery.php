<?php
/**
 * Plugin Name: Photo Gallery
 * Version: 0.9
 * Description: Invented, for the tests of whichplugin.
 */
add_action('init', function () { if (PHP_SAPI !== 'cli' && !is_admin() && !defined('REST_REQUEST') && strpos($_SERVER['REQUEST_URI'], 'rest_route') === false && strpos($_SERVER['REQUEST_URI'], 'wp-json') === false && get_option('demo_clash') && function_exists('demo_slider_box')) demo_undefined_box(); }, 20);
