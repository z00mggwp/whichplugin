<?php
/**
 * Plugin Name: Corner Shop
 * Version: 1.4
 * Description: Invented, for the tests of whichplugin.
 */
define('SHOP', true);
add_action('init', function () { global $wpdb; usleep(140000); for ($i = 0; $i < 24; $i++) $wpdb->get_var('SELECT ' . $i); });
