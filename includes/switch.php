<?php
/**
 * Runs in every request before the plugins are loaded, and does nothing unless the request carries a good pass.
 * The small file in mu-plugins loads this one.
 */

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.Security.ValidatedSanitizedInput -- the signature of the pass is checked
if ( empty( $_SERVER['HTTP_X_WHICHPLUGIN'] ) ) {
	return;
}

require_once __DIR__ . '/pass.php';

$whichplugin_off = whichplugin_pass_read( $_SERVER['HTTP_X_WHICHPLUGIN'], get_option( 'whichplugin_secret' ), time() );
if ( null === $whichplugin_off ) {
	return;
}

// What a cache would keep must not come from a test
foreach ( array( 'DONOTCACHEPAGE', 'DONOTCACHEOBJECT', 'DONOTCACHEDB' ) as $whichplugin_name ) {
	defined( $whichplugin_name ) || define( $whichplugin_name, true );
}

add_filter(
	'option_active_plugins',
	static function ( $active ) use ( $whichplugin_off ) {
		return is_array( $active ) ? array_values( array_diff( $active, $whichplugin_off ) ) : $active;
	},
	PHP_INT_MAX
);
add_filter(
	'site_option_active_sitewide_plugins',
	static function ( $active ) use ( $whichplugin_off ) {
		return is_array( $active ) ? array_diff_key( $active, array_flip( $whichplugin_off ) ) : $active;
	},
	PHP_INT_MAX
);
// A plugin that saves the list during a test would save the shortened one
foreach ( array( 'pre_update_option_active_plugins', 'pre_update_site_option_active_sitewide_plugins' ) as $whichplugin_name ) {
	add_filter(
		$whichplugin_name,
		static function ( $new, $old ) {
			unset( $new );
			return $old;
		},
		PHP_INT_MAX,
		2
	);
}
// Without some plugins, WordPress would send a mail about an error to the owner, and pause a plugin for everybody
add_filter( 'wp_fatal_error_handler_enabled', '__return_false' );
// Scheduled work belongs to real visits
defined( 'DISABLE_WP_CRON' ) || define( 'DISABLE_WP_CRON', true );

register_shutdown_function(
	static function () {
		global $wpdb;
		$error = error_get_last();
		$fatal = $error && ( $error['type'] & ( E_ERROR | E_PARSE | E_CORE_ERROR | E_COMPILE_ERROR | E_USER_ERROR | E_RECOVERABLE_ERROR ) );
		$start = isset( $_SERVER['REQUEST_TIME_FLOAT'] ) ? (float) $_SERVER['REQUEST_TIME_FLOAT'] : microtime( true );
		$facts = array(
			'ms'      => round( ( microtime( true ) - $start ) * 1000, 1 ),
			'queries' => isset( $wpdb->num_queries ) ? (int) $wpdb->num_queries : 0,
			'memory'  => memory_get_peak_usage(),
			'error'   => $fatal ? substr( $error['message'], 0, 600 ) : '',
			'file'    => $fatal ? $error['file'] : '',
			'line'    => $fatal ? (int) $error['line'] : 0,
		);
		// Encoded, so that nothing in an error text can end the comment
		echo "\n<!-- whichplugin:" . base64_encode( (string) json_encode( $facts, JSON_INVALID_UTF8_SUBSTITUTE ) ) . ' -->';
	}
);
