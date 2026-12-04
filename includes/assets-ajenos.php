<?php
// /includes/assets-ajenos.php
//
// En la página del cuaderno ([cuaderno]) solo hacen falta los archivos del plugin,
// jQuery y los de WordPress. Elementor, Elementor Pro, Ultimate Member y el tema
// cargan decenas de CSS/JS que no se usan ahí, hacen la página más lenta y sus
// estilos globales (botones, tipografía, formularios) se pelean con los del cuaderno.
//
// Este archivo los quita SOLO en esa página; el resto de la web (landing, login,
// perfil...) no cambia.
//
// Para desactivarlo:   add_filter('cpp_quitar_assets_ajenos', '__return_false');
// Para conservar uno:  add_filter('cpp_assets_ajenos_conservar', function ($h) { $h[] = 'handle'; return $h; });

defined('ABSPATH') or die('Acceso no permitido');

/** true si la página actual es la del cuaderno (no la de la semana compartida). */
function cpp_es_pagina_cuaderno() {
    if (!is_singular()) {
        return false;
    }
    $post = get_post();
    return $post instanceof WP_Post && has_shortcode($post->post_content, 'cuaderno');
}

/** Rutas cuyos archivos no hacen falta en el cuaderno. */
function cpp_assets_ajenos_rutas() {
    $rutas = [
        '/plugins/elementor/',
        '/plugins/elementor-pro/',
        '/plugins/pro-elements/',
        '/plugins/ultimate-member/',
        '/uploads/elementor/css/',
        '/uploads/ultimatemember/',
        wp_make_link_relative(get_template_directory_uri()) . '/',
        wp_make_link_relative(get_stylesheet_directory_uri()) . '/',
    ];
    return apply_filters('cpp_assets_ajenos_rutas', array_unique($rutas));
}

/** true si el archivo (handle) es de Elementor, Ultimate Member o del tema. */
function cpp_es_asset_ajeno($handle, $src, $conservar) {
    if (in_array($handle, $conservar, true) || strpos($handle, 'admin-bar') !== false) {
        return false;
    }
    // Tipografía Roboto que sirve Elementor: la usa el cuaderno.
    if (preg_match('/^elementor-gf-/', $handle)) {
        return !preg_match('/^elementor-gf-(local-)?roboto$/', $handle);
    }
    if (!is_string($src) || $src === '') {
        return false;
    }
    $ruta = wp_make_link_relative($src);
    foreach (cpp_assets_ajenos_rutas() as $prefijo) {
        if ($prefijo !== '/' && strpos($ruta, $prefijo) !== false) {
            return true;
        }
    }
    return false;
}

/** Quita de la cola los CSS/JS ajenos (se llama justo antes de imprimirlos). */
function cpp_quitar_assets_ajenos() {
    static $es_cuaderno = null;
    if ($es_cuaderno === null) {
        $es_cuaderno = cpp_es_pagina_cuaderno() && apply_filters('cpp_quitar_assets_ajenos', true);
    }
    if (!$es_cuaderno) {
        return;
    }
    $conservar = (array) apply_filters('cpp_assets_ajenos_conservar', []);

    foreach ([wp_styles(), wp_scripts()] as $deps) {
        foreach ((array) $deps->queue as $handle) {
            $registrado = isset($deps->registered[$handle]) ? $deps->registered[$handle] : null;
            if ($registrado && cpp_es_asset_ajeno($handle, $registrado->src, $conservar)) {
                $deps->dequeue($handle);
            }
        }
    }
}
// Antes de imprimir los estilos/scripts de la cabecera y los del pie (que algunos
// plugins añaden tarde, mientras se pinta la página).
add_action('wp_print_styles', 'cpp_quitar_assets_ajenos', 0);
add_action('wp_print_scripts', 'cpp_quitar_assets_ajenos', 0);
add_action('wp_print_footer_scripts', 'cpp_quitar_assets_ajenos', 0);
