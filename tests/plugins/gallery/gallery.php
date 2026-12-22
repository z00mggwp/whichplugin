<?php
/**
 * Plugin Name: Photo Gallery
 * Version: 0.9
 * Description: Invented, for the tests of whichplugin.
 */
add_action('init', function () { if (get_option('demo_clash') && function_exists('demo_slider_box')) demo_undefined_box(); }, 20);
