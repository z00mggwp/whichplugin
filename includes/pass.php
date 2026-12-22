<?php
/**
 * The pass that a test request carries. It says which plugins stay off for this one request.
 * It is signed with a secret of this site and is good for two minutes, so nobody else can switch plugins off.
 *
 * This file does not use WordPress: the helper loads it before the plugins, and the tests load it alone.
 */

if ( ! function_exists( 'whichplugin_pass_make' ) ) {

	function whichplugin_pass_make( array $off, $secret, $now ) {
		$body = $now . '.' . rtrim( strtr( base64_encode( json_encode( array_values( $off ) ) ), '+/', '-_' ), '=' );
		return $body . '.' . hash_hmac( 'sha256', $body, $secret );
	}

	/**
	 * @return string[]|null The plugins to leave out, or null when the pass is not good.
	 */
	function whichplugin_pass_read( $pass, $secret, $now ) {
		// Without a secret, everybody could sign
		if ( ! is_string( $pass ) || ! is_string( $secret ) || strlen( $secret ) < 32 || strlen( $pass ) > 6000 ) {
			return null;
		}
		$parts = explode( '.', $pass );
		if ( 3 !== count( $parts ) || ! ctype_digit( $parts[0] ) ) {
			return null;
		}
		if ( ! hash_equals( hash_hmac( 'sha256', $parts[0] . '.' . $parts[1], $secret ), $parts[2] ) ) {
			return null;
		}
		if ( abs( $now - (int) $parts[0] ) > 120 ) {
			return null;
		}
		$off = json_decode( (string) base64_decode( strtr( $parts[1], '-_', '+/' ) ), true );
		return is_array( $off ) ? array_values( array_filter( $off, 'is_string' ) ) : null;
	}
}
