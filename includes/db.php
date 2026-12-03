<?php
// /includes/db.php

defined('ABSPATH') or die('Acceso no permitido');

function cpp_crear_tablas() {
    global $wpdb;
    $charset_collate = $wpdb->get_charset_collate();
    require_once(ABSPATH . 'wp-admin/includes/upgrade.php');

    // ====================================================================
    // --- INICIO DE LA MODIFICACIÓN ---
    // Añadimos la columna `calculo_nota` a la tabla de evaluaciones.
    // ====================================================================
    $tabla_evaluaciones_nombre = $wpdb->prefix . 'cpp_evaluaciones';
    $sql_evaluaciones = "CREATE TABLE $tabla_evaluaciones_nombre (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        clase_id mediumint(9) UNSIGNED NOT NULL,
        user_id bigint(20) UNSIGNED NOT NULL,
        nombre_evaluacion varchar(100) NOT NULL,
        start_date date DEFAULT NULL,
        start_evaluacion_id mediumint(9) UNSIGNED DEFAULT NULL,
        calculo_nota varchar(20) NOT NULL DEFAULT 'total',
        orden int NOT NULL DEFAULT 0,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        KEY clase_id (clase_id),
        KEY user_id (user_id),
        KEY start_evaluacion_id (start_evaluacion_id),
        KEY orden (orden)
    ) $charset_collate;";
    dbDelta($sql_evaluaciones);
    // ====================================================================
    // --- FIN DE LA MODIFICACIÓN ---
    // ====================================================================

    $tabla_categorias_evaluacion_nombre = $wpdb->prefix . 'cpp_categorias_evaluacion';
    $sql_categorias_evaluacion = "CREATE TABLE $tabla_categorias_evaluacion_nombre (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        evaluacion_id mediumint(9) UNSIGNED NOT NULL,
        nombre_categoria varchar(100) NOT NULL,
        porcentaje tinyint(3) unsigned NOT NULL,
        color varchar(7) DEFAULT '#FFFFFF' NOT NULL,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY evaluacion_id (evaluacion_id),
        UNIQUE KEY evaluacion_nombre (evaluacion_id, nombre_categoria)
    ) $charset_collate;";
    dbDelta($sql_categorias_evaluacion);

    $tabla_clases_nombre = $wpdb->prefix . 'cpp_clases';
    $sql_clases = "CREATE TABLE $tabla_clases_nombre (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        nombre varchar(100) NOT NULL,
        color varchar(7) DEFAULT '#FFFFFF' NOT NULL, 
        base_nota_final decimal(5,2) DEFAULT 100.00 NOT NULL,
        nota_aprobado decimal(10,2) NOT NULL DEFAULT 5.00,
        orden_alumnos_predeterminado varchar(20) DEFAULT 'apellidos',
        orden INT NOT NULL DEFAULT 0,
        archivada tinyint(1) NOT NULL DEFAULT 0,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY user_id (user_id),
        KEY orden (orden),
        KEY archivada (archivada)
    ) $charset_collate;";
    
    $tabla_alumnos = $wpdb->prefix . 'cpp_alumnos';
    $sql_alumnos = "CREATE TABLE $tabla_alumnos (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        nombre varchar(50) NOT NULL,
        apellidos varchar(100) NOT NULL,
        foto varchar(255),
        notas longtext,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY user_id (user_id)
    ) $charset_collate;";

    $tabla_actividades_evaluables_nombre = $wpdb->prefix . 'cpp_actividades_evaluables';
    $sql_actividades_evaluables = "CREATE TABLE $tabla_actividades_evaluables_nombre (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        clase_id mediumint(9) UNSIGNED NOT NULL,
        sesion_id bigint(20) UNSIGNED NULL DEFAULT NULL,
        evaluacion_id mediumint(9) UNSIGNED DEFAULT NULL,
        categoria_id mediumint(9) UNSIGNED NOT NULL, 
        criterio_id mediumint(9) UNSIGNED DEFAULT NULL,
        nombre_actividad varchar(150) NOT NULL,
        fecha_actividad date DEFAULT NULL,
        descripcion_actividad text,
        nota_maxima decimal(5,2) DEFAULT 10.00 NOT NULL, 
        user_id bigint(20) UNSIGNED NOT NULL,
        orden INT NOT NULL DEFAULT 0,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY clase_id (clase_id),
        KEY sesion_id (sesion_id),
        KEY evaluacion_id (evaluacion_id),
        KEY categoria_id (categoria_id),
        KEY criterio_id (criterio_id),
        KEY user_id (user_id)
    ) $charset_collate;";

    $tabla_calificaciones_alumnos = $wpdb->prefix . 'cpp_calificaciones_alumnos';
    $sql_calificaciones_alumnos = "CREATE TABLE $tabla_calificaciones_alumnos (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        actividad_id mediumint(9) UNSIGNED NOT NULL,
        alumno_id mediumint(9) UNSIGNED NOT NULL,
        nota varchar(255) DEFAULT NULL,
        observaciones text,
        fecha_calificacion datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY actividad_alumno (actividad_id, alumno_id), 
        KEY actividad_id (actividad_id),
        KEY alumno_id (alumno_id)
    ) $charset_collate;";

    $tabla_asistencia_nombre = $wpdb->prefix . 'cpp_asistencia';
    $sql_asistencia = "CREATE TABLE $tabla_asistencia_nombre (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        clase_id mediumint(9) UNSIGNED NOT NULL,
        alumno_id mediumint(9) UNSIGNED NOT NULL,
        user_id bigint(20) UNSIGNED NOT NULL,
        fecha_asistencia date NOT NULL,
        estado varchar(25) NOT NULL,
        observaciones text DEFAULT NULL,
        fecha_registro datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY asistencia_unique (clase_id, alumno_id, user_id, fecha_asistencia),
        KEY clase_id (clase_id),
        KEY alumno_id (alumno_id),
        KEY user_id (user_id),
        KEY fecha_asistencia (fecha_asistencia)
    ) $charset_collate;";
    
    dbDelta($sql_clases);
    dbDelta($sql_alumnos);

    $tabla_alumnos_clases = $wpdb->prefix . 'cpp_alumnos_clases';
    $sql_alumnos_clases = "CREATE TABLE $tabla_alumnos_clases (
        alumno_id mediumint(9) UNSIGNED NOT NULL,
        clase_id mediumint(9) UNSIGNED NOT NULL,
        visible tinyint(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (alumno_id, clase_id),
        KEY alumno_id (alumno_id),
        KEY clase_id (clase_id)
    ) $charset_collate;";
    dbDelta($sql_alumnos_clases);
    dbDelta($sql_actividades_evaluables); 
    dbDelta($sql_calificaciones_alumnos); 
    dbDelta($sql_asistencia);

    // --- Tablas para el Nuevo Programador ---
    $tabla_programador_config = $wpdb->prefix . 'cpp_programador_config';
    $sql_programador_config = "CREATE TABLE $tabla_programador_config (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        clave varchar(100) NOT NULL,
        valor longtext,
        PRIMARY KEY (id),
        UNIQUE KEY user_clave (user_id, clave),
        KEY user_id (user_id)
    ) $charset_collate;";
    dbDelta($sql_programador_config);

    $tabla_programador_sesiones = $wpdb->prefix . 'cpp_programador_sesiones';
    $sql_programador_sesiones = "CREATE TABLE $tabla_programador_sesiones (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        clase_id mediumint(9) UNSIGNED NOT NULL,
        evaluacion_id mediumint(9) UNSIGNED NOT NULL,
        titulo varchar(255) NOT NULL,
        descripcion text,
        objetivos text,
        recursos text,
        actividades text,
        seguimiento text,
        orden int NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY user_id (user_id),
        KEY clase_id (clase_id),
        KEY evaluacion_id (evaluacion_id)
    ) $charset_collate;";
    dbDelta($sql_programador_sesiones);

    $tabla_programador_eventos = $wpdb->prefix . 'cpp_programador_eventos';
    $sql_programador_eventos = "CREATE TABLE $tabla_programador_eventos (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        sesion_id bigint(20) UNSIGNED NOT NULL,
        fecha date NOT NULL,
        hora_inicio time NOT NULL,
        hora_fin time NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY evento_unico (user_id, fecha, hora_inicio),
        KEY sesion_id (sesion_id)
    ) $charset_collate;";
    dbDelta($sql_programador_eventos);

    $tabla_programador_actividades = $wpdb->prefix . 'cpp_programador_actividades';
    $sql_programador_actividades = "CREATE TABLE $tabla_programador_actividades (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        sesion_id bigint(20) UNSIGNED NOT NULL,
        titulo varchar(255) NOT NULL,
        es_evaluable tinyint(1) NOT NULL DEFAULT 0,
        actividad_calificable_id mediumint(9) UNSIGNED DEFAULT NULL,
        orden int NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY sesion_id (sesion_id),
        KEY actividad_calificable_id (actividad_calificable_id)
    ) $charset_collate;";
    dbDelta($sql_programador_actividades);

    // --- NUEVAS TABLAS PARA CRITERIOS CENTRALIZADOS (v2.7.0) ---
    $tabla_criterios_globales = $wpdb->prefix . 'cpp_criterios_globales';
    $sql_criterios_globales = "CREATE TABLE $tabla_criterios_globales (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        nombre varchar(100) NOT NULL,
        color varchar(7) DEFAULT '#FFFFFF' NOT NULL,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        KEY user_id (user_id)
    ) $charset_collate;";
    dbDelta($sql_criterios_globales);

    $tabla_evaluacion_criterios = $wpdb->prefix . 'cpp_evaluacion_criterios';
    $sql_evaluacion_criterios = "CREATE TABLE $tabla_evaluacion_criterios (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        evaluacion_id mediumint(9) UNSIGNED NOT NULL,
        criterio_id mediumint(9) UNSIGNED NOT NULL,
        porcentaje tinyint(3) UNSIGNED NOT NULL DEFAULT 0,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        KEY evaluacion_id (evaluacion_id),
        KEY criterio_id (criterio_id),
        UNIQUE KEY evaluacion_criterio (evaluacion_id, criterio_id)
    ) $charset_collate;";
    dbDelta($sql_evaluacion_criterios);

    $tabla_shared_weeks = $wpdb->prefix . 'cpp_shared_weeks';
    $sql_shared_weeks = "CREATE TABLE $tabla_shared_weeks (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        clase_id mediumint(9) UNSIGNED NOT NULL DEFAULT 0,
        token varchar(64) NOT NULL,
        active tinyint(1) NOT NULL DEFAULT 1,
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY token (token),
        KEY user_id (user_id),
        UNIQUE KEY user_clase (user_id, clase_id)
    ) $charset_collate;";
    dbDelta($sql_shared_weeks);

    // --- TABLAS PARA SUGERENCIAS Y FEEDBACK ---
    $tabla_sugerencias = $wpdb->prefix . 'cpp_sugerencias';
    $sql_sugerencias = "CREATE TABLE $tabla_sugerencias (
        id mediumint(9) UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id bigint(20) UNSIGNED NOT NULL,
        tipo varchar(20) NOT NULL DEFAULT 'propuesta',
        titulo varchar(200) NOT NULL,
        descripcion text NOT NULL,
        estado varchar(30) NOT NULL DEFAULT 'estudio',
        fecha_creacion datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        KEY user_id (user_id),
        KEY tipo (tipo),
        KEY estado (estado)
    ) $charset_collate;";
    dbDelta($sql_sugerencias);

    $tabla_sugerencia_votos = $wpdb->prefix . 'cpp_sugerencia_votos';
    $sql_sugerencia_votos = "CREATE TABLE $tabla_sugerencia_votos (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        sugerencia_id mediumint(9) UNSIGNED NOT NULL,
        user_id bigint(20) UNSIGNED NOT NULL,
        fecha_voto datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY sugerencia_user (sugerencia_id, user_id),
        KEY sugerencia_id (sugerencia_id),
        KEY user_id (user_id)
    ) $charset_collate;";
    dbDelta($sql_sugerencia_votos);

    $tabla_sugerencia_comentarios = $wpdb->prefix . 'cpp_sugerencia_comentarios';
    $sql_sugerencia_comentarios = "CREATE TABLE $tabla_sugerencia_comentarios (
        id bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
        sugerencia_id mediumint(9) UNSIGNED NOT NULL,
        user_id bigint(20) UNSIGNED NOT NULL,
        comentario text NOT NULL,
        fecha_comentario datetime DEFAULT CURRENT_TIMESTAMP NOT NULL,
        PRIMARY KEY (id),
        KEY sugerencia_id (sugerencia_id),
        KEY user_id (user_id)
    ) $charset_collate;";
    dbDelta($sql_sugerencia_comentarios);

    // Asegurar columna `archivada` en la tabla cpp_clases si no existe aún
    if (!$wpdb->get_var("SHOW COLUMNS FROM $tabla_clases_nombre LIKE 'archivada'")) {
        $wpdb->query("ALTER TABLE $tabla_clases_nombre ADD archivada TINYINT(1) NOT NULL DEFAULT 0 AFTER orden, ADD KEY archivada (archivada)");
    }

    // Ejecutar migración si es necesario
    cpp_migrar_categorias_a_criterios();
}

/**
 * Función de migración para pasar de categorías locales a criterios globales.
 */
function cpp_migrar_categorias_a_criterios() {
    global $wpdb;
    $tabla_categorias = $wpdb->prefix . 'cpp_categorias_evaluacion';
    $tabla_evaluaciones = $wpdb->prefix . 'cpp_evaluaciones';
    $tabla_criterios_globales = $wpdb->prefix . 'cpp_criterios_globales';
    $tabla_evaluacion_criterios = $wpdb->prefix . 'cpp_evaluacion_criterios';
    $tabla_actividades = $wpdb->prefix . 'cpp_actividades_evaluables';

    // 1. Asegurar que las columnas existen antes de consultar
    if (!$wpdb->get_var("SHOW COLUMNS FROM $tabla_actividades LIKE 'criterio_id'")) {
        $wpdb->query("ALTER TABLE $tabla_actividades ADD criterio_id MEDIUMINT(9) UNSIGNED DEFAULT NULL AFTER categoria_id, ADD KEY criterio_id (criterio_id)");
    }

    // 2. Verificar si hay actividades pendientes de migrar
    $pendientes = $wpdb->get_var("SELECT COUNT(*) FROM $tabla_actividades WHERE criterio_id IS NULL AND (categoria_id IS NOT NULL AND categoria_id > 0)");

    if (intval($pendientes) === 0) {
        return; // Ya migrado o no hay nada que migrar
    }

    // 2. Obtener todas las categorías únicas por usuario
    $categorias = $wpdb->get_results("
        SELECT cat.*, ev.user_id
        FROM $tabla_categorias cat
        INNER JOIN $tabla_evaluaciones ev ON cat.evaluacion_id = ev.id
    ");

    $map_criterios = []; // [user_id][nombre_categoria] => criterio_id

    foreach ($categorias as $cat) {
        $user_id = $cat->user_id;
        $nombre = $cat->nombre_categoria;
        $color = $cat->color;

        if (!isset($map_criterios[$user_id][$nombre])) {
            // Crear criterio global si no existe para este usuario
            $criterio_id = $wpdb->get_var($wpdb->prepare(
                "SELECT id FROM $tabla_criterios_globales WHERE user_id = %d AND nombre = %s",
                $user_id, $nombre
            ));

            if (!$criterio_id) {
                $wpdb->insert($tabla_criterios_globales, [
                    'user_id' => $user_id,
                    'nombre' => $nombre,
                    'color' => $color
                ]);
                $criterio_id = $wpdb->insert_id;
            }
            $map_criterios[$user_id][$nombre] = $criterio_id;
        }

        $criterio_id_global = $map_criterios[$user_id][$nombre];

        // Crear relación evaluación-criterio (el peso)
        $rel_id = $wpdb->get_var($wpdb->prepare(
            "SELECT id FROM $tabla_evaluacion_criterios WHERE evaluacion_id = %d AND criterio_id = %d",
            $cat->evaluacion_id, $criterio_id_global
        ));

        if (!$rel_id) {
            $wpdb->insert($tabla_evaluacion_criterios, [
                'evaluacion_id' => $cat->evaluacion_id,
                'criterio_id' => $criterio_id_global,
                'porcentaje' => $cat->porcentaje
            ]);
        }

        // Actualizar actividades que apuntaban a esta categoría
        $wpdb->update($tabla_actividades,
            ['criterio_id' => $criterio_id_global],
            ['categoria_id' => $cat->id, 'evaluacion_id' => $cat->evaluacion_id]
        );
    }
}

// --- CARGADOR DE ARCHIVOS DE CONSULTAS A LA BBDD ---
$db_queries_dir = CPP_PLUGIN_DIR . 'includes/db-queries/';

require_once $db_queries_dir . 'queries-categorias.php';
require_once $db_queries_dir . 'queries-criterios.php';
require_once $db_queries_dir . 'queries-evaluaciones.php';
require_once $db_queries_dir . 'queries-asistencia.php';
require_once $db_queries_dir . 'queries-clases.php';
require_once $db_queries_dir . 'queries-alumnos.php';
require_once $db_queries_dir . 'queries-actividades-calificaciones.php';
require_once $db_queries_dir . 'queries-calculos.php';
require_once $db_queries_dir . 'queries-pendientes.php';
require_once $db_queries_dir . 'queries-sugerencias.php';