<?php
/**
 * One test: this site asks itself for one of its pages, with some plugins left out.
 */

defined( 'ABSPATH' ) || exit;

function whichplugin_routes() {
	register_rest_route(
		'whichplugin/v1',
		'/try',
		array(
			'methods'             => 'POST',
			'callback'            => 'whichplugin_try',
			'permission_callback' => static function () {
				return current_user_can( 'activate_plugins' );
			},
			'args'                => array(
				'url'  => array( 'type' => 'string', 'required' => true ),
				'off'  => array( 'type' => 'array', 'items' => array( 'type' => 'string' ), 'default' => array() ),
				'find' => array( 'type' => 'string', 'default' => '' ),
			),
		)
	);
}

/** Only pages of this site: the answer of another server is nobody's business here. */
function whichplugin_own_url( $url ) {
	$url  = trim( $url );
	$url  = '' === $url || '/' === $url[0] ? home_url( $url ) : $url;
	$home = wp_parse_url( home_url() );
	$want = wp_parse_url( $url );
	if ( ! $want || empty( $want['host'] ) || strtolower( $want['host'] ) !== strtolower( $home['host'] ) || isset( $want['user'] ) || isset( $want['pass'] ) ) {
		return null;
	}
	$port = static function ( $parts ) {
		return isset( $parts['port'] ) ? $parts['port'] : ( isset( $parts['scheme'] ) && 'https' === $parts['scheme'] ? 443 : 80 );
	};
	return $port( $want ) === $port( $home ) && in_array( isset( $want['scheme'] ) ? $want['scheme'] : '', array( 'http', 'https' ), true ) ? $url : null;
}

function whichplugin_try( WP_REST_Request $request ) {
	$url = whichplugin_own_url( $request['url'] );
	if ( null === $url ) {
		return new WP_Error( 'whichplugin_url', whichplugin_texts()['url'], array( 'status' => 400 ) );
	}
	$known  = wp_list_pluck( whichplugin_active(), 'file' );
	$off    = array_values( array_intersect( $known, $request['off'] ) );
	$answer = wp_remote_get(
		add_query_arg( 'whichplugin', wp_generate_password( 10, false ), $url ),
		array(
			'timeout'     => 45,
			'redirection' => 0,
			'sslverify'   => apply_filters( 'https_local_ssl_verify', false, $url ),
			'headers'     => array(
				'X-Whichplugin' => whichplugin_pass_make( $off, get_option( 'whichplugin_secret' ), time() ),
				'Cache-Control' => 'no-cache',
			),
		)
	);
	if ( is_wp_error( $answer ) ) {
		return new WP_Error( 'whichplugin_reach', $answer->get_error_message(), array( 'status' => 502 ) );
	}
	$html   = wp_remote_retrieve_body( $answer );
	$result = array(
		'status'   => (int) wp_remote_retrieve_response_code( $answer ),
		'location' => (string) wp_remote_retrieve_header( $answer, 'location' ),
		'measured' => false,
	);
	if ( preg_match( '/<!-- whichplugin:([A-Za-z0-9+\/=]+) -->/', $html, $found ) ) {
		$facts = json_decode( (string) base64_decode( $found[1] ), true );
		if ( is_array( $facts ) ) {
			$result             = array_merge( $facts, $result );
			$result['measured'] = true;
			$result['culprit']  = whichplugin_owner( (string) $facts['file'] );
			// The rest of the path says nothing to the reader, and is better not on a screenshot
			$result['error'] = str_replace( array( wp_normalize_path( ABSPATH ), ABSPATH ), '', (string) $facts['error'] );
			$result['file']  = str_replace( wp_normalize_path( ABSPATH ), '', wp_normalize_path( (string) $facts['file'] ) );
		}
		$html = str_replace( $found[0], '', $html );
	}
	$result['bytes'] = strlen( $html );
	$result['found'] = '' !== $request['find'] && false !== stripos( $html, $request['find'] );
	return $result;
}

/** The plugin that a file belongs to. */
function whichplugin_owner( $path ) {
	$path = wp_normalize_path( $path );
	$root = wp_normalize_path( WP_PLUGIN_DIR ) . '/';
	if ( 0 !== strpos( $path, $root ) ) {
		return '';
	}
	$folder = strtok( substr( $path, strlen( $root ) ), '/' );
	foreach ( whichplugin_active() as $plugin ) {
		if ( $plugin['file'] === $folder || 0 === strpos( $plugin['file'], $folder . '/' ) ) {
			return $plugin['file'];
		}
	}
	return '';
}
