<?php
/**
 * The helper: one small file in mu-plugins. WordPress loads that folder before the plugins, and only there it is
 * possible to leave a plugin out of a single request.
 */

defined( 'ABSPATH' ) || exit;

function whichplugin_helper_path() {
	return WPMU_PLUGIN_DIR . '/whichplugin-helper.php';
}

function whichplugin_helper_code() {
	// The path is looked up when it runs, so the site can move. When the plugin is gone, the file does nothing
	return "<?php\n"
		. "// Made by the plugin whichplugin, which removes it when you deactivate it. It is safe to delete.\n"
		. "defined( 'ABSPATH' ) || exit;\n"
		. "if ( ! empty( \$_SERVER['HTTP_X_WHICHPLUGIN'] ) && is_file( WP_PLUGIN_DIR . '/" . basename( dirname( WHICHPLUGIN_FILE ) ) . "/includes/switch.php' ) ) {\n"
		. "\trequire WP_PLUGIN_DIR . '/" . basename( dirname( WHICHPLUGIN_FILE ) ) . "/includes/switch.php';\n"
		. "}\n";
}

function whichplugin_helper_ready() {
	$path = whichplugin_helper_path();
	return is_file( $path ) && file_get_contents( $path ) === whichplugin_helper_code();
}

function whichplugin_helper_install() {
	if ( strlen( (string) get_option( 'whichplugin_secret' ) ) < 32 ) {
		update_option( 'whichplugin_secret', bin2hex( random_bytes( 32 ) ), false );
	}
	if ( whichplugin_helper_ready() ) {
		return true;
	}
	if ( ! wp_mkdir_p( WPMU_PLUGIN_DIR ) || ! wp_is_writable( WPMU_PLUGIN_DIR ) ) {
		return false;
	}
	// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
	return false !== file_put_contents( whichplugin_helper_path(), whichplugin_helper_code() );
}

function whichplugin_helper_remove() {
	$path = whichplugin_helper_path();
	// Only the file that this plugin has made
	if ( is_file( $path ) && false !== strpos( (string) file_get_contents( $path ), 'Made by the plugin whichplugin' ) ) {
		wp_delete_file( $path );
	}
	delete_option( 'whichplugin_secret' );
}
