<?php
/**
 * Pruebas automáticas del cálculo de notas y del Resumen.
 *
 * Uso (desde la carpeta del plugin):
 *
 *     php tests/test-calculos.php /ruta/a/tu/wordpress
 *
 * IMPORTANTE: ejecútalo SOLO en un WordPress de pruebas o local (por ejemplo
 * LocalWP), nunca en la web real. El script crea un usuario temporal con sus
 * clases, alumnos y notas, comprueba los resultados y lo borra todo al final.
 * El plugin debe estar activado en ese WordPress.
 */

if (php_sapi_name() !== 'cli') {
    exit("Este script solo se puede ejecutar desde la línea de comandos.\n");
}

$wp_path = isset($argv[1]) ? rtrim($argv[1], '/') : getenv('CPP_WP_PATH');
if (!$wp_path || !file_exists($wp_path . '/wp-load.php')) {
    fwrite(STDERR, "Indica la ruta de WordPress: php tests/test-calculos.php /ruta/a/wordpress\n");
    exit(2);
}

$_SERVER['HTTP_HOST'] = isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost';
require $wp_path . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/user.php';

if (!function_exists('cpp_calcular_nota_final_alumno')) {
    fwrite(STDERR, "El plugin Cuaderno de profe no está activo en ese WordPress.\n");
    exit(2);
}

// ---------------------------------------------------------------------------
// Mini sistema de aserciones
// ---------------------------------------------------------------------------
$GLOBALS['cpp_test_ok'] = 0;
$GLOBALS['cpp_test_fail'] = [];

function cpp_t_assert($condicion, $mensaje) {
    if ($condicion) {
        $GLOBALS['cpp_test_ok']++;
        echo "  \033[32m✔\033[0m $mensaje\n";
    } else {
        $GLOBALS['cpp_test_fail'][] = $mensaje;
        echo "  \033[31m✘ $mensaje\033[0m\n";
    }
}

function cpp_t_equals($esperado, $real, $mensaje, $tolerancia = 0.01) {
    $ok = (is_numeric($esperado) && is_numeric($real)) ? abs($esperado - $real) <= $tolerancia : $esperado === $real;
    cpp_t_assert($ok, $mensaje . ' (esperado ' . var_export($esperado, true) . ', obtenido ' . var_export($real, true) . ')');
}

function cpp_t_section($titulo) {
    echo "\n\033[1m$titulo\033[0m\n";
}

// ---------------------------------------------------------------------------
// Datos de prueba
// ---------------------------------------------------------------------------
global $wpdb;
$login = 'cpp_test_' . wp_generate_password(6, false, false);
$user_id = wp_insert_user(['user_login' => $login, 'user_pass' => wp_generate_password(), 'user_email' => $login . '@example.invalid', 'role' => 'subscriber']);
if (is_wp_error($user_id)) {
    fwrite(STDERR, 'No se pudo crear el usuario de prueba: ' . $user_id->get_error_message() . "\n");
    exit(2);
}
wp_set_current_user($user_id);
update_user_meta($user_id, 'cpp_eval_config', [
    'rounding_mode' => 'none', 'rounding_threshold' => 0.5, 'rounding_scope' => 'both',
    'empty_grades' => 'ignore', 'default_calc_method' => 'total', 'highlight_grades' => 1,
    'calculation_base' => 'exact', 'grace_pass_enabled' => 0, 'grace_pass_threshold' => 4.5, 'show_exact_grade' => 0,
]);

$clases_creadas = [];

function cpp_t_crear_clase($user_id, $nombre, $base = 10, $aprobado = 5) {
    global $wpdb, $clases_creadas;
    $clase_id = cpp_guardar_clase($user_id, ['nombre' => $nombre, 'color' => '#2962FF', 'base_nota_final' => $base, 'nota_aprobado' => $aprobado]);
    $clases_creadas[] = $clase_id;
    // Quitar la evaluación por defecto para controlar exactamente las del test
    $wpdb->delete($wpdb->prefix . 'cpp_evaluaciones', ['clase_id' => $clase_id]);
    return intval($clase_id);
}

function cpp_t_crear_eval($clase_id, $user_id, $nombre, $metodo = 'total') {
    global $wpdb;
    $id = cpp_crear_evaluacion($clase_id, $user_id, $nombre);
    $wpdb->update($wpdb->prefix . 'cpp_evaluaciones', ['calculo_nota' => $metodo], ['id' => $id]);
    return intval($id);
}

function cpp_t_crear_actividad($clase_id, $eval_id, $user_id, $nombre, $nota_maxima = 10, $criterio_id = null) {
    $datos = ['clase_id' => $clase_id, 'evaluacion_id' => $eval_id, 'user_id' => $user_id, 'nombre_actividad' => $nombre, 'nota_maxima' => $nota_maxima, 'categoria_id' => 0];
    if ($criterio_id) { $datos['criterio_id'] = $criterio_id; }
    return intval(cpp_guardar_actividad_evaluable($datos));
}

function cpp_t_nota($alumno_id, $actividad_id, $nota, $user_id) {
    cpp_guardar_o_actualizar_calificacion($alumno_id, $actividad_id, $nota, $user_id);
}

/** Llama al endpoint del Resumen y devuelve su respuesta JSON como array. */
function cpp_t_resumen($params) {
    $_POST = array_merge(['nonce' => wp_create_nonce('cpp_frontend_nonce')], $params);
    $_REQUEST = $_POST;
    add_filter('wp_doing_ajax', '__return_true');
    $handler = function () { return function () { throw new Exception('cpp_test_wp_die'); }; };
    add_filter('wp_die_ajax_handler', $handler);
    ob_start();
    try { cpp_ajax_get_resumen_data(); } catch (Exception $e) { /* fin normal de wp_send_json */ }
    $json = ob_get_clean();
    remove_filter('wp_die_ajax_handler', $handler);
    remove_filter('wp_doing_ajax', '__return_true');
    cpp_calc_cache_enable(false);
    $data = json_decode($json, true);
    return isset($data['data']) ? $data['data'] : null;
}

try {
    // -----------------------------------------------------------------------
    cpp_t_section('1. Lectura de calificaciones');
    cpp_t_equals(7.5, cpp_extraer_numero_de_calificacion('7,5 👍'), 'Admite coma decimal y emojis');
    cpp_t_equals(10.0, cpp_extraer_numero_de_calificacion('10'), 'Número entero');
    cpp_t_assert(cpp_extraer_numero_de_calificacion('NP') === null, 'Texto sin número => sin nota');

    // -----------------------------------------------------------------------
    cpp_t_section('2. Nota de una evaluación (media simple)');
    $clase = cpp_t_crear_clase($user_id, 'Test Matemáticas');
    $ev1 = cpp_t_crear_eval($clase, $user_id, '1ª Evaluación');
    $ev2 = cpp_t_crear_eval($clase, $user_id, '2ª Evaluación');
    $ev3 = cpp_t_crear_eval($clase, $user_id, '3ª Evaluación');
    $a1 = cpp_crear_alumno($user_id, ['nombre' => 'Ana', 'apellidos' => 'Prueba Uno'], [$clase]);
    $a2 = cpp_crear_alumno($user_id, ['nombre' => 'Beto', 'apellidos' => 'Prueba Dos'], [$clase]);
    $a3 = cpp_crear_alumno($user_id, ['nombre' => 'Carla', 'apellidos' => 'Sin Notas'], [$clase]);

    $act1 = cpp_t_crear_actividad($clase, $ev1, $user_id, 'Examen 1');
    $act2 = cpp_t_crear_actividad($clase, $ev1, $user_id, 'Trabajo 1');
    $act3 = cpp_t_crear_actividad($clase, $ev2, $user_id, 'Examen 2 (sobre 5)', 5);
    cpp_t_crear_actividad($clase, $ev3, $user_id, 'Examen 3 (aún sin notas)');

    cpp_t_nota($a1, $act1, '6', $user_id);
    cpp_t_nota($a1, $act2, '8', $user_id);
    cpp_t_nota($a1, $act3, '4', $user_id);   // 4/5 = 80
    cpp_t_nota($a2, $act1, '3', $user_id);
    cpp_t_nota($a2, $act2, '4', $user_id);
    cpp_t_nota($a2, $act3, '2', $user_id);   // 2/5 = 40

    $r = cpp_calcular_nota_final_alumno($a1, $clase, $user_id, $ev1);
    cpp_t_equals(70.0, $r['nota'], 'Ana, 1ª evaluación: (6+8)/2 = 7 → 70/100');
    cpp_t_assert(!empty($r['has_grades']), 'Ana tiene notas en la 1ª evaluación');
    $r = cpp_calcular_nota_final_alumno($a1, $clase, $user_id, $ev2);
    cpp_t_equals(80.0, $r['nota'], 'Ana, 2ª evaluación: 4 sobre 5 → 80/100');
    $r = cpp_calcular_nota_final_alumno($a1, $clase, $user_id, $ev3);
    cpp_t_assert(empty($r['has_grades']), 'La 3ª evaluación sin notas se marca como vacía');

    // -----------------------------------------------------------------------
    cpp_t_section('3. Nota final: las evaluaciones sin notas NO cuentan');
    $r = cpp_calcular_nota_media_final_alumno($a1, $clase, $user_id);
    cpp_t_equals(75.0, $r['nota'], 'Ana: media de 70 y 80 = 75 (no (70+80+0)/3 = 50)');
    cpp_t_equals(2, count($r['evaluaciones_detalle']), 'Solo se promedian las 2 evaluaciones con notas');
    $r = cpp_calcular_nota_media_final_alumno($a3, $clase, $user_id);
    cpp_t_assert(empty($r['has_grades']), 'Carla (sin ninguna nota) se marca como "sin notas"');

    // Cuando la 3ª evaluación recibe su primera nota, pasa a contar
    $act4 = $wpdb->get_var($wpdb->prepare("SELECT id FROM {$wpdb->prefix}cpp_actividades_evaluables WHERE evaluacion_id = %d", $ev3));
    cpp_t_nota($a1, $act4, '9', $user_id);
    $r = cpp_calcular_nota_media_final_alumno($a1, $clase, $user_id);
    cpp_t_equals(80.0, $r['nota'], 'Con nota en la 3ª evaluación: (70+80+90)/3 = 80');
    $r = cpp_calcular_nota_media_final_alumno($a2, $clase, $user_id);
    cpp_t_equals(37.5, $r['nota'], 'Beto (aún sin notas en la 3ª): (35+40)/2 = 37,5, no se le pone un 0 en la 3ª');
    $config_tmp = get_user_meta($user_id, 'cpp_eval_config', true);
    update_user_meta($user_id, 'cpp_eval_config', array_merge($config_tmp, ['empty_grades' => 'zero']));
    $r = cpp_calcular_nota_media_final_alumno($a2, $clase, $user_id);
    cpp_t_equals(25.0, $r['nota'], 'Con "vacías = 0" sí cuenta la 3ª: (35+40+0)/3 = 25');
    update_user_meta($user_id, 'cpp_eval_config', $config_tmp);
    $wpdb->delete($wpdb->prefix . 'cpp_calificaciones_alumnos', ['actividad_id' => $act4]);

    // Una evaluación que solo tiene símbolos (❌, ✅...) aún no se está calificando
    cpp_t_nota($a1, $act4, '❌', $user_id);
    cpp_t_nota($a2, $act4, '✅', $user_id);
    cpp_t_equals([$ev1, $ev2], cpp_get_evaluaciones_con_notas($clase, [$ev1, $ev2, $ev3]), 'Una evaluación con solo símbolos no cuenta como "con notas"');
    $r = cpp_calcular_nota_media_final_alumno($a1, $clase, $user_id);
    cpp_t_equals(75.0, $r['nota'], 'Ana sigue con 75: los ❌ de la 3ª no meten un 0 en la media');
    $wpdb->delete($wpdb->prefix . 'cpp_calificaciones_alumnos', ['actividad_id' => $act4]);

    // -----------------------------------------------------------------------
    cpp_t_section('4. Política de notas vacías y aprobado por gracia');
    $config = get_user_meta($user_id, 'cpp_eval_config', true);
    update_user_meta($user_id, 'cpp_eval_config', array_merge($config, ['empty_grades' => 'zero']));
    cpp_t_nota($a3, $act1, '10', $user_id);
    $r = cpp_calcular_nota_final_alumno($a3, $clase, $user_id, $ev1);
    cpp_t_equals(50.0, $r['nota'], 'Con "vacías = 0": (10 + 0)/2 = 5 → 50/100');
    update_user_meta($user_id, 'cpp_eval_config', $config);
    $wpdb->delete($wpdb->prefix . 'cpp_calificaciones_alumnos', ['alumno_id' => $a3]);

    update_user_meta($user_id, 'cpp_eval_config', array_merge($config, ['grace_pass_enabled' => 1, 'grace_pass_threshold' => 3.5]));
    $r = cpp_calcular_nota_media_final_alumno($a2, $clase, $user_id);
    cpp_t_equals(50.0, $r['nota'], 'Aprobado por gracia: 3,75 ≥ 3,5 → sube a 5');
    update_user_meta($user_id, 'cpp_eval_config', $config);

    // -----------------------------------------------------------------------
    cpp_t_section('5. Evaluación ponderada por criterios');
    $crit_ex = cpp_guardar_criterio_global($user_id, 'Exámenes test', '#ff0000');
    $crit_tr = cpp_guardar_criterio_global($user_id, 'Trabajos test', '#00ff00');
    if ($crit_ex && $crit_tr) {
        $evp = cpp_t_crear_eval($clase, $user_id, 'Ponderada', 'ponderada');
        cpp_asignar_criterio_a_evaluacion($evp, $crit_ex, 60, $user_id);
        cpp_asignar_criterio_a_evaluacion($evp, $crit_tr, 40, $user_id);
        $p1 = cpp_t_crear_actividad($clase, $evp, $user_id, 'Examen P', 10, $crit_ex);
        $p2 = cpp_t_crear_actividad($clase, $evp, $user_id, 'Trabajo P', 10, $crit_tr);
        cpp_t_nota($a1, $p1, '5', $user_id);
        cpp_t_nota($a1, $p2, '10', $user_id);
        $r = cpp_calcular_nota_final_alumno($a1, $clase, $user_id, $evp);
        cpp_t_equals(70.0, $r['nota'], '5×60% + 10×40% = 7 → 70/100');
        cpp_t_equals(2, count($r['criterios_detalle']), 'Se devuelve el detalle por criterio');

        // Nota solo en una actividad SIN criterio: no hay nota ponderada, no es un suspenso
        $p3 = cpp_t_crear_actividad($clase, $evp, $user_id, 'Sin criterio P');
        cpp_t_nota($a2, $p3, '9', $user_id);
        $r = cpp_calcular_nota_final_alumno($a2, $clase, $user_id, $evp);
        cpp_t_assert(empty($r['has_grades']), 'Con nota solo en una actividad sin criterio, el alumno queda "sin notas" (no un 0)');

        // Falta un criterio: la nota sale marcada como incompleta
        cpp_t_nota($a3, $p1, '5', $user_id);   // 5×60% = 3 → suspensa, y falta Trabajos
        $r = cpp_calcular_nota_final_alumno($a3, $clase, $user_id, $evp);
        cpp_t_assert(!empty($r['is_incomplete']) && in_array('Trabajos test', $r['missing_categories'], true), 'Sin notas en Trabajos, la nota se marca incompleta');
        $res = cpp_t_resumen(['clase_id' => (string) $clase, 'evaluacion' => 'id-' . $evp]);
        $riesgo_carla = null;
        foreach ((array) ($res ? $res['riesgo'] : []) as $rr) { if (intval($rr['alumnoId']) === intval($a3)) { $riesgo_carla = $rr; } }
        cpp_t_assert($riesgo_carla && $riesgo_carla['incompleta'] && in_array('Trabajos test', $riesgo_carla['faltan'], true), 'El Resumen avisa de que la nota de Carla está incompleta');
        $wpdb->delete($wpdb->prefix . 'cpp_calificaciones_alumnos', ['alumno_id' => $a3]);
        $wpdb->delete($wpdb->prefix . 'cpp_calificaciones_alumnos', ['actividad_id' => $p3]);
    } else {
        echo "  (omitido: no se pudieron crear criterios globales en esta base de datos)\n";
    }

    // -----------------------------------------------------------------------
    cpp_t_section('6. Resumen');
    cpp_t_equals('insuficiente', cpp_resumen_tramo(4.9, 10, 5), 'Tramo: 4,9/10 → Insuficiente');
    cpp_t_equals('suficiente', cpp_resumen_tramo(5, 10, 5), 'Tramo: 5/10 → Suficiente');
    cpp_t_equals('notable', cpp_resumen_tramo(75, 100, 50), 'Tramo: 75/100 → Notable');
    cpp_t_equals('sobresaliente', cpp_resumen_tramo(9, 10, 5), 'Tramo: 9/10 → Sobresaliente');

    $res = cpp_t_resumen(['clase_id' => (string) $clase, 'evaluacion' => 'final']);
    cpp_t_assert(is_array($res), 'El Resumen responde correctamente');
    if (is_array($res)) {
        $fila = $res['clases'][0];
        cpp_t_equals(3, $res['kpis']['alumnos'], 'Alumnos: 3');
        cpp_t_equals(1, $res['kpis']['sinNotas'], 'Carla aparece como "sin notas", no como suspensa');
        cpp_t_equals(1, $fila['aprobados'], 'Aprobados: Ana');
        cpp_t_equals(1, $fila['suspensos'], 'Suspensos: Beto');
        cpp_t_equals(1, count($res['riesgo']), 'Un alumno necesita refuerzo');
        cpp_t_equals('Beto', $res['riesgo'][0]['nombre'], 'El alumno en riesgo es Beto');
        cpp_t_equals(10.0, floatval($fila['base']), 'Las notas se dan en la escala de la clase (sobre 10)');
    }
    $res = cpp_t_resumen(['clase_id' => 'all', 'evaluacion' => 'actual']);
    cpp_t_assert(is_array($res) && $res['filtros']['evaluacion'] === 'actual', 'Filtro "Evaluación en curso" disponible para todas las clases');

    // -----------------------------------------------------------------------
    cpp_t_section('6b. "Evaluación en curso" no depende del orden de la lista');
    $ci = cpp_t_crear_clase($user_id, 'Test En Curso');
    $ev_1 = cpp_t_crear_eval($ci, $user_id, '1ª Evaluación');
    $ev_ini = cpp_t_crear_eval($ci, $user_id, 'Evaluación inicial');   // creada después: va detrás en la lista
    $al = cpp_crear_alumno($user_id, ['nombre' => 'Lucía', 'apellidos' => 'Prueba'], [$ci]);
    $act_ini = cpp_t_crear_actividad($ci, $ev_ini, $user_id, 'Prueba inicial');
    $act_1 = cpp_t_crear_actividad($ci, $ev_1, $user_id, 'Examen noviembre');
    $hoy_t = cpp_pendientes_hoy();
    $wpdb->update($wpdb->prefix . 'cpp_actividades_evaluables', ['fecha_actividad' => date('Y-m-d', strtotime($hoy_t . ' -80 days'))], ['id' => $act_ini]);
    $wpdb->update($wpdb->prefix . 'cpp_actividades_evaluables', ['fecha_actividad' => date('Y-m-d', strtotime($hoy_t . ' -10 days'))], ['id' => $act_1]);
    cpp_t_nota($al, $act_ini, '4', $user_id);
    cpp_t_nota($al, $act_1, '6', $user_id);
    $res = cpp_t_resumen(['clase_id' => (string) $ci, 'evaluacion' => 'actual']);
    cpp_t_equals('1ª Evaluación', $res ? $res['clases'][0]['evaluacion'] : null, 'Se usa la 1ª Evaluación (actividades más recientes), no la inicial');
    cpp_t_equals(0, $res ? count($res['riesgo']) : -1, 'Lucía (6 en la 1ª) no aparece en refuerzo');

    // Con todas las clases, el desplegable agrupa por nombre, no por posición
    $res = cpp_t_resumen(['clase_id' => 'all', 'evaluacion' => 'actual']);
    $labels = $res ? wp_list_pluck($res['filtros']['evaluaciones'], 'label') : [];
    $tiene_inicial = (bool) preg_grep('/^Evaluación inicial/', $labels);
    cpp_t_assert($tiene_inicial && !in_array('1ª evaluación', $labels, true), 'El desplegable muestra "Evaluación inicial" con su nombre, no como "1ª evaluación"');
    $opt_ini = null;
    foreach ($res['filtros']['evaluaciones'] as $o) { if (strpos($o['label'], 'Evaluación inicial') === 0) { $opt_ini = $o['value']; } }
    $res = cpp_t_resumen(['clase_id' => 'all', 'evaluacion' => $opt_ini]);
    $fila_ci = null;
    foreach ((array) ($res ? $res['clases'] : []) as $f) { if (intval($f['id']) === $ci) { $fila_ci = $f; } }
    cpp_t_equals('Evaluación inicial', $fila_ci ? $fila_ci['evaluacion'] : null, 'Al elegir "Evaluación inicial" se usa esa evaluación en la clase');

    // -----------------------------------------------------------------------
    cpp_t_section('7. Notas pendientes (huecos)');
    $cp = cpp_t_crear_clase($user_id, 'Test Pendientes');
    $evp1 = cpp_t_crear_eval($cp, $user_id, 'P1');
    $evp2 = cpp_t_crear_eval($cp, $user_id, 'P2');
    $pa = cpp_crear_alumno($user_id, ['nombre' => 'Pía', 'apellidos' => 'Completa'], [$cp]);
    $pb = cpp_crear_alumno($user_id, ['nombre' => 'Pedro', 'apellidos' => 'Huecos'], [$cp]);
    $hoy = cpp_pendientes_hoy();
    $ayer = date('Y-m-d', strtotime($hoy . ' -1 day'));
    $manana = date('Y-m-d', strtotime($hoy . ' +1 day'));
    $act_pasada = cpp_t_crear_actividad($cp, $evp1, $user_id, 'Pasada');
    $act_sin_fecha = cpp_t_crear_actividad($cp, $evp1, $user_id, 'Sin fecha');
    $act_hoy = cpp_t_crear_actividad($cp, $evp1, $user_id, 'Hoy');
    $act_futura = cpp_t_crear_actividad($cp, $evp1, $user_id, 'Futura');
    $act_p2 = cpp_t_crear_actividad($cp, $evp2, $user_id, 'Otra evaluación');
    $tabla_act = $wpdb->prefix . 'cpp_actividades_evaluables';
    $wpdb->update($tabla_act, ['fecha_actividad' => $ayer], ['id' => $act_pasada]);
    $wpdb->update($tabla_act, ['fecha_actividad' => $hoy], ['id' => $act_hoy]);
    $wpdb->update($tabla_act, ['fecha_actividad' => $manana], ['id' => $act_futura]);
    $wpdb->update($tabla_act, ['fecha_actividad' => $ayer], ['id' => $act_p2]);

    cpp_t_nota($pa, $act_pasada, '7', $user_id);
    cpp_t_nota($pa, $act_sin_fecha, '❌', $user_id);   // un símbolo cuenta como nota puesta
    cpp_t_nota($pa, $act_hoy, 'NP', $user_id);         // cualquier texto cuenta como nota puesta
    cpp_t_nota($pa, $act_p2, '5', $user_id);

    cpp_t_assert(cpp_pendientes_es_futura($manana) && !cpp_pendientes_es_futura($hoy) && !cpp_pendientes_es_futura(null), 'Solo es futura una fecha posterior a hoy');
    cpp_t_assert(cpp_pendientes_nota_vacia(null) && cpp_pendientes_nota_vacia('  ') && !cpp_pendientes_nota_vacia('❌') && !cpp_pendientes_nota_vacia('0'), 'Vacía = nada escrito; ❌ y 0 son notas');

    $d = cpp_obtener_notas_pendientes($cp, $user_id, [$evp1]);
    $por_id = [];
    foreach ($d['alumnos'] as $al) { $por_id[$al['id']] = $al; }
    cpp_t_equals(0, count($por_id[$pa]['pendientes']), 'Pía no tiene pendientes (❌ y NP cuentan como nota)');
    cpp_t_equals(1, count($por_id[$pa]['proximas']), 'Pía tiene 1 actividad próxima (fecha futura)');
    cpp_t_equals(3, count($por_id[$pb]['pendientes']), 'Pedro tiene 3 pendientes (pasada, sin fecha y hoy)');
    cpp_t_assert(!in_array($act_futura, $por_id[$pb]['pendientes'], true), 'La actividad futura no cuenta como pendiente');
    cpp_t_equals(3, $d['total_pendientes'], 'Total pendientes de P1: 3');
    cpp_t_equals(2, $d['total_proximas'], 'Total próximas de P1: 2');
    cpp_t_equals(4, cpp_contar_notas_pendientes($cp, $user_id), 'Todas las evaluaciones: 4 pendientes (3 + 1 de P2)');

    $res = cpp_t_resumen(['clase_id' => (string) $cp, 'evaluacion' => 'id-' . $evp1]);
    cpp_t_assert(is_array($res) && intval($res['clases'][0]['pendientes']) === 3, 'El Resumen muestra 3 notas pendientes en P1');
} finally {
    // -----------------------------------------------------------------------
    // Limpieza
    foreach ($clases_creadas as $c) {
        cpp_eliminar_clase_y_alumnos($c, $user_id);
    }
    $wpdb->delete($wpdb->prefix . 'cpp_alumnos', ['user_id' => $user_id]);
    $wpdb->delete($wpdb->prefix . 'cpp_criterios_globales', ['user_id' => $user_id]);
    wp_delete_user($user_id);
}

$fallos = count($GLOBALS['cpp_test_fail']);
echo "\n" . $GLOBALS['cpp_test_ok'] . " pruebas correctas, $fallos fallidas.\n";
exit($fallos > 0 ? 1 : 0);
