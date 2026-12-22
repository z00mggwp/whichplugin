<?php
/**
 * Plugin Name: Nightly Backup
 * Version: 1.0
 * Description: Invented, for the tests of whichplugin.
 */
if (get_option('demo_fatal')) add_action('wp', function () { throw new RuntimeException('No room for the backup in ' . __DIR__); });
