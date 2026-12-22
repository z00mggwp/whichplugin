<?php
// Run with: php tests/pass.php
require __DIR__ . '/../includes/pass.php';
$secret = str_repeat( 'ab', 32 );
$failed = 0;
$is     = function ( $what, $ok ) use ( &$failed ) {
	echo ( $ok ? 'ok      ' : 'FAILED  ' ) . $what . "\n";
	$failed += $ok ? 0 : 1;
};
$off  = array( 'shop/shop.php', 'ünï/ü+/=.php' );
$pass = whichplugin_pass_make( $off, $secret, 1000 );
$is( 'a good pass gives the list', whichplugin_pass_read( $pass, $secret, 1000 ) === $off );
$is( 'an empty list is a list', whichplugin_pass_read( whichplugin_pass_make( array(), $secret, 1000 ), $secret, 1000 ) === array() );
$is( 'it fits into a header', 1 === preg_match( '/^[A-Za-z0-9._-]+$/', $pass ) );
$is( 'good for two minutes', whichplugin_pass_read( $pass, $secret, 1120 ) === $off );
$is( 'too old', null === whichplugin_pass_read( $pass, $secret, 1121 ) );
$is( 'from the future', null === whichplugin_pass_read( $pass, $secret, 800 ) );
$is( 'another secret', null === whichplugin_pass_read( $pass, str_repeat( 'cd', 32 ), 1000 ) );
$parts = explode( '.', $pass );
$other = explode( '.', whichplugin_pass_make( array( 'security/security.php' ), $secret, 1000 ) );
$is( 'another list with the same signature', null === whichplugin_pass_read( "$parts[0].$other[1].$parts[2]", $secret, 1000 ) );
$is( 'another time with the same signature', null === whichplugin_pass_read( "1001.$parts[1].$parts[2]", $secret, 1000 ) );
foreach ( array( false, '', null, 'short' ) as $none ) {
	$is( 'a site without a secret lets nobody in: ' . var_export( $none, true ), null === whichplugin_pass_read( whichplugin_pass_make( $off, (string) $none, 1000 ), $none, 1000 ) );
}
foreach ( array( '', 'x', '...', '1.2.3', array( 'a' ), null, str_repeat( 'a', 9000 ) ) as $bad ) {
	$is( 'nonsense', null === whichplugin_pass_read( $bad, $secret, 1000 ) );
}
exit( $failed ? 1 : 0 );
