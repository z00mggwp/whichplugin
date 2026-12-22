<?php
/**
 * Plugin Name: Corner Shop Coupons
 * Version: 1.1
 * Requires Plugins: shop
 * Description: Invented, for the tests of whichplugin.
 */
add_action('init', function () { if (!defined('SHOP')) trigger_error('no shop', E_USER_ERROR); });
