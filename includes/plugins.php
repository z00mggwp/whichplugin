<?php
/**
 * The active plugins, and which of them need another one.
 */

defined( 'ABSPATH' ) || exit;

function whichplugin_active() {
	require_once ABSPATH . 'wp-admin/includes/plugin.php';
	$files = (array) get_option( 'active_plugins', array() );
	if ( is_multisite() ) {
		$files = array_merge( array_keys( (array) get_site_option( 'active_sitewide_plugins', array() ) ), $files );
	}
	$own  = plugin_basename( WHICHPLUGIN_FILE );
	$list = array();
	foreach ( array_unique( $files ) as $file ) {
		if ( $file === $own || ! is_file( WP_PLUGIN_DIR . '/' . $file ) ) {
			continue;
		}
		$data   = get_plugin_data( WP_PLUGIN_DIR . '/' . $file, false, false );
		$needs  = isset( $data['RequiresPlugins'] ) ? $data['RequiresPlugins'] : '';
		$list[] = array(
			'file'    => $file,
			'slug'    => '.' === dirname( $file ) ? basename( $file, '.php' ) : dirname( $file ),
			'name'    => html_entity_decode( $data['Name'] ? $data['Name'] : $file, ENT_QUOTES ),
			'version' => $data['Version'],
			'needs'   => array_values( array_filter( array_map( 'trim', explode( ',', $needs ) ) ) ),
		);
	}
	return $list;
}
