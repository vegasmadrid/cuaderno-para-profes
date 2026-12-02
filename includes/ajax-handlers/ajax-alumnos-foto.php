<?php
// includes/ajax-handlers/ajax-alumnos-foto.php

defined('ABSPATH') or die('Acceso no permitido');

require_once plugin_dir_path(__FILE__) . '../db-queries/queries-alumnos.php';

add_action('wp_ajax_cpp_upload_alumno_foto', 'cpp_upload_alumno_foto_handler');

function cpp_upload_alumno_foto_handler() {
    check_ajax_referer('cpp_frontend_nonce', 'nonce');

    if (!isset($_POST['alumno_id']) || !isset($_FILES['foto'])) {
        wp_send_json_error(['message' => 'Faltan datos requeridos.']);
    }

    $alumno_id = intval($_POST['alumno_id']);
    $user_id = get_current_user_id();

    // Verificar que el alumno pertenece al usuario actual.
    if (!cpp_es_propietario_alumno($user_id, $alumno_id)) {
        wp_send_json_error(['message' => 'No tienes permiso para modificar este alumno.']);
    }

    $uploadedfile = $_FILES['foto'];
    if (!isset($uploadedfile['error']) || $uploadedfile['error'] !== UPLOAD_ERR_OK) {
        wp_send_json_error(['message' => 'Error durante la subida de la foto.']);
    }

    // Límite de tamaño: 5 MB
    if ($uploadedfile['size'] > 5 * MB_IN_BYTES) {
        wp_send_json_error(['message' => 'La foto es demasiado grande (máximo 5 MB).']);
    }

    // Solo imágenes: se comprueba extensión y contenido real del archivo.
    $allowed_mimes = [
        'jpg|jpeg' => 'image/jpeg',
        'png'      => 'image/png',
        'webp'     => 'image/webp',
        'gif'      => 'image/gif',
    ];
    $check = wp_check_filetype_and_ext($uploadedfile['tmp_name'], $uploadedfile['name'], $allowed_mimes);
    $image_info = @getimagesize($uploadedfile['tmp_name']);
    if (empty($check['ext']) || empty($check['type']) || $image_info === false) {
        wp_send_json_error(['message' => 'Formato no válido. Sube una imagen JPG, PNG, WebP o GIF.']);
    }

    $ext = $check['ext'] === 'jpeg' ? 'jpg' : $check['ext'];
    $dir = cpp_get_private_dir('fotos/' . $user_id);
    $filename = 'alumno-' . $alumno_id . '-' . wp_generate_password(16, false, false) . '.' . $ext;
    $dest = $dir . '/' . $filename;

    if (!move_uploaded_file($uploadedfile['tmp_name'], $dest)) {
        wp_send_json_error(['message' => 'No se pudo guardar la foto en el servidor.']);
    }

    // Reducir la imagen para ahorrar espacio y acelerar la carga.
    $editor = wp_get_image_editor($dest);
    if (!is_wp_error($editor)) {
        $size = $editor->get_size();
        if ($size['width'] > 400 || $size['height'] > 400) {
            $editor->resize(400, 400, false);
            $editor->save($dest);
        }
    }

    global $wpdb;
    $tabla_alumnos = $wpdb->prefix . 'cpp_alumnos';
    $foto_anterior = $wpdb->get_var($wpdb->prepare("SELECT foto FROM $tabla_alumnos WHERE id = %d AND user_id = %d", $alumno_id, $user_id));

    $new_foto_url = cpp_private_foto_url($filename);
    $success = $wpdb->update(
        $tabla_alumnos,
        ['foto' => $new_foto_url],
        ['id' => $alumno_id, 'user_id' => $user_id],
        ['%s'],
        ['%d', '%d']
    );

    if ($success !== false) {
        if ($foto_anterior && $foto_anterior !== $new_foto_url) {
            cpp_delete_private_foto($foto_anterior, $user_id);
        }
        wp_send_json_success(['message' => 'Foto actualizada correctamente.', 'new_foto_url' => $new_foto_url]);
    } else {
        wp_delete_file($dest);
        wp_send_json_error(['message' => 'Hubo un error al guardar la nueva foto en la base de datos.']);
    }
}

/**
 * Sirve una foto privada de alumno. Solo el profesor propietario puede verla:
 * el archivo se busca únicamente en la carpeta privada del usuario conectado.
 */
add_action('wp_ajax_cpp_alumno_foto', 'cpp_serve_alumno_foto_handler');
function cpp_serve_alumno_foto_handler() {
    if (!is_user_logged_in()) {
        status_header(403);
        exit;
    }
    $user_id = get_current_user_id();
    $f = isset($_GET['f']) ? basename(sanitize_file_name(wp_unslash($_GET['f']))) : '';
    if (!preg_match('/^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp|gif)$/', $f)) {
        status_header(404);
        exit;
    }
    $path = cpp_get_private_dir('fotos/' . $user_id) . '/' . $f;
    if (!file_exists($path)) {
        status_header(404);
        exit;
    }
    $type = wp_check_filetype($path);
    header('Cache-Control: private, max-age=86400');
    header('Content-Type: ' . ($type['type'] ? $type['type'] : 'application/octet-stream'));
    header('Content-Length: ' . filesize($path));
    header('X-Content-Type-Options: nosniff');
    readfile($path);
    exit;
}

add_action('wp_ajax_cpp_update_alumno_avatar', 'cpp_update_alumno_avatar_handler');
function cpp_update_alumno_avatar_handler() {
    check_ajax_referer('cpp_frontend_nonce', 'nonce');

    if (!isset($_POST['alumno_id']) || !isset($_POST['foto_url'])) {
        wp_send_json_error(['message' => 'Faltan datos requeridos.']);
    }

    $alumno_id = intval($_POST['alumno_id']);
    $foto_url = sanitize_url($_POST['foto_url']);
    $user_id = get_current_user_id();

    if (!cpp_es_propietario_alumno($user_id, $alumno_id)) {
        wp_send_json_error(['message' => 'No tienes permiso para modificar este alumno.']);
    }

    if (!empty($foto_url) && !preg_match('#^https://#i', $foto_url)) {
        wp_send_json_error(['message' => 'La URL del avatar no es válida.']);
    }

    global $wpdb;
    $tabla_alumnos = $wpdb->prefix . 'cpp_alumnos';
    $foto_anterior = $wpdb->get_var($wpdb->prepare("SELECT foto FROM $tabla_alumnos WHERE id = %d AND user_id = %d", $alumno_id, $user_id));
    $success = $wpdb->update(
        $tabla_alumnos,
        ['foto' => $foto_url],
        ['id' => $alumno_id, 'user_id' => $user_id],
        ['%s'],
        ['%d', '%d']
    );

    if ($success !== false) {
        if ($foto_anterior && $foto_anterior !== $foto_url) {
            cpp_delete_private_foto($foto_anterior, $user_id);
        }
        wp_send_json_success(['message' => 'Avatar actualizado.']);
    } else {
        wp_send_json_error(['message' => 'Error al guardar el nuevo avatar.']);
    }
}
