<?php
/**
 * The page under Tools.
 */

defined( 'ABSPATH' ) || exit;

function whichplugin_menu() {
	$hook = add_management_page( 'whichplugin', 'whichplugin', 'activate_plugins', 'whichplugin', 'whichplugin_page' );
	add_action(
		'admin_enqueue_scripts',
		static function ( $now ) use ( $hook ) {
			if ( $now !== $hook ) {
				return;
			}
			$version = get_file_data( WHICHPLUGIN_FILE, array( 'v' => 'Version' ) )['v'];
			wp_enqueue_style( 'whichplugin', plugins_url( 'assets/page.css', WHICHPLUGIN_FILE ), array(), $version );
			wp_enqueue_script( 'whichplugin-search', plugins_url( 'assets/search.js', WHICHPLUGIN_FILE ), array(), $version, true );
			wp_enqueue_script( 'whichplugin', plugins_url( 'assets/page.js', WHICHPLUGIN_FILE ), array( 'whichplugin-search' ), $version, true );
			wp_add_inline_script(
				'whichplugin',
				'var whichpluginData = ' . wp_json_encode(
					array(
						'plugins'    => whichplugin_active(),
						'texts'      => whichplugin_texts(),
						'rest'       => rest_url( 'whichplugin/v1/try' ),
						'nonce'      => wp_create_nonce( 'wp_rest' ),
						'pluginList' => admin_url( 'plugins.php' ),
						'locale'     => str_replace( '_', '-', get_user_locale() ),
					),
					JSON_HEX_TAG | JSON_HEX_AMP
				) . ';',
				'before'
			);
		}
	);
}

function whichplugin_link( $links ) {
	array_unshift( $links, '<a href="' . esc_url( admin_url( 'tools.php?page=whichplugin' ) ) . '">' . esc_html( whichplugin_texts()['title'] ) . '</a>' );
	return $links;
}

function whichplugin_page() {
	$t = whichplugin_texts();
	// An update or a move can have taken the file away
	if ( ! whichplugin_helper_install() ) {
		echo '<div class="wrap"><h1>' . esc_html( $t['helper'] ) . '</h1><p style="max-width:65ch">' . sprintf( esc_html( $t['helperHint'] ), '<code>' . esc_html( WPMU_PLUGIN_DIR ) . '</code>' ) . '</p>'
			. '<textarea readonly rows="8" class="large-text code">' . esc_textarea( whichplugin_helper_code() ) . '</textarea></div>';
		return;
	}
	?>
	<div class="wrap wp-which">
		<div class="wp-which-wall">
			<h1><?php echo esc_html( $t['title'] ); ?></h1>
			<p class="wp-which-intro"><?php echo esc_html( $t['intro'] ); ?></p>
			<form id="wp-which-form">
				<div class="wp-which-kinds" role="radiogroup" aria-label="<?php echo esc_attr( $t['title'] ); ?>">
					<?php foreach ( array( 'slow', 'broken' ) as $kind ) : ?>
						<label><input type="radio" name="kind" value="<?php echo esc_attr( $kind ); ?>" <?php checked( $kind, 'slow' ); ?>><span><?php echo esc_html( $t[ $kind ] ); ?></span></label>
					<?php endforeach; ?>
				</div>
				<div class="wp-which-fields">
					<label class="wide"><?php echo esc_html( $t['page'] ); ?><input name="url" type="text" value="<?php echo esc_attr( home_url( '/' ) ); ?>" required spellcheck="false" autocomplete="off"></label>
					<label data-only="broken" hidden><?php echo esc_html( $t['sign'] ); ?><select name="rule">
						<?php foreach ( array( 'error', 'missing', 'unwanted' ) as $rule ) : ?>
							<option value="<?php echo esc_attr( $rule ); ?>"><?php echo esc_html( $t[ $rule ] ); ?></option>
						<?php endforeach; ?>
					</select></label>
					<label data-only="text" hidden><?php echo esc_html( $t['text'] ); ?><input name="find" type="text" placeholder="<?php echo esc_attr( $t['textHint'] ); ?>"></label>
					<button type="submit" id="wp-which-go"></button>
				</div>
			</form>
			<div id="wp-which-strips" aria-hidden="true"></div>
			<p id="wp-which-now" role="status"></p>
		</div>
		<div id="wp-which-out" aria-live="polite"></div>
	</div>
	<?php
}
