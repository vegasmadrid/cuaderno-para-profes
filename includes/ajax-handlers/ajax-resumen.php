<?php
// /includes/ajax-handlers/ajax-resumen.php
//
// Datos para la pestaña "Resumen".
//
// Reglas de cálculo (para que los datos no confundan):
//  - Las notas se muestran en la escala de cada clase (p. ej. sobre 10). Cuando se
//    mezclan clases con escalas distintas, las medias globales se dan sobre 10.
//  - Las evaluaciones sin ninguna nota numérica no cuentan en la media final (los
//    símbolos como ❌ o ✅ no son notas). Si un alumno concreto no tiene notas en una
//    evaluación, esa evaluación no le cuenta a él (salvo con la política "vacías = 0").
//  - Se usa exactamente el mismo cálculo que la columna "Nota final" del cuaderno.
//  - Los alumnos sin ninguna nota no cuentan como suspensos: aparecen como "sin notas".
//  - El aprobado es el configurado en cada clase.
//  - Un alumno que está en varias clases cuenta una sola vez en "Alumnos".

defined('ABSPATH') or die('Acceso no permitido');

add_action('wp_ajax_cpp_get_resumen_data', 'cpp_ajax_get_resumen_data');

/**
 * Clasifica una nota (en la escala de la clase) en los tramos habituales.
 * Insuficiente = por debajo del aprobado de la clase; el resto según su valor sobre 10.
 */
function cpp_resumen_tramo($nota_escala, $base, $aprobado) {
    if ($nota_escala < $aprobado) {
        return 'insuficiente';
    }
    $sobre_10 = $base > 0 ? ($nota_escala / $base) * 10 : 0;
    if ($sobre_10 >= 9) { return 'sobresaliente'; }
    if ($sobre_10 >= 7) { return 'notable'; }
    if ($sobre_10 >= 6) { return 'bien'; }
    return 'suficiente';
}

/** Clave para agrupar evaluaciones por nombre entre clases ("1ª  evaluación" = "1ª Evaluación"). */
function cpp_resumen_clave_nombre($nombre) {
    $n = trim(preg_replace('/\s+/u', ' ', (string) $nombre));
    $n = function_exists('mb_strtolower') ? mb_strtolower($n, 'UTF-8') : strtolower($n);
    return md5($n);
}

/** Devuelve las evaluaciones "reales" de una clase (sin la antigua evaluación llamada "Evaluación Final"). */
function cpp_resumen_evaluaciones_clase($clase_id, $user_id) {
    $evaluaciones = cpp_obtener_evaluaciones_por_clase($clase_id, $user_id);
    return array_values(array_filter((array) $evaluaciones, function ($e) {
        return $e['nombre_evaluacion'] !== 'Evaluación Final';
    }));
}

/** Nº de actividades de las evaluaciones indicadas que ya tienen al menos una nota. */
function cpp_resumen_contar_actividades_evaluadas($clase_id, $evaluaciones_ids) {
    global $wpdb;
    $evaluaciones_ids = array_values(array_filter(array_map('intval', (array) $evaluaciones_ids)));
    if (empty($evaluaciones_ids)) {
        return 0;
    }
    $placeholders = implode(',', array_fill(0, count($evaluaciones_ids), '%d'));
    $sql = $wpdb->prepare(
        "SELECT COUNT(DISTINCT act.id) FROM {$wpdb->prefix}cpp_actividades_evaluables act
         INNER JOIN {$wpdb->prefix}cpp_calificaciones_alumnos ca ON ca.actividad_id = act.id
         WHERE act.clase_id = %d AND act.evaluacion_id IN ($placeholders)
           AND ca.nota IS NOT NULL AND ca.nota <> ''",
        array_merge([intval($clase_id)], $evaluaciones_ids)
    );
    return intval($wpdb->get_var($sql));
}

/**
 * Elige la "evaluación en curso" de una clase entre las que ya tienen notas numéricas.
 *
 * No vale "la última de la lista": una evaluación como "Evaluación inicial" puede estar
 * ordenada después de la 1ª Evaluación y el Resumen acababa mostrando sus notas. Se elige
 * la evaluación cuyas actividades calificadas son más recientes (por la fecha de la
 * actividad, sin contar fechas futuras) y, a igualdad, la que se ha calificado más
 * recientemente.
 */
function cpp_resumen_evaluacion_en_curso($clase_id, $user_id, $con_notas_ids) {
    global $wpdb;
    $con_notas_ids = array_values(array_map('intval', (array) $con_notas_ids));
    if (count($con_notas_ids) <= 1) {
        return empty($con_notas_ids) ? null : $con_notas_ids[0];
    }
    $placeholders = implode(',', array_fill(0, count($con_notas_ids), '%d'));
    $filas = $wpdb->get_results($wpdb->prepare(
        "SELECT act.evaluacion_id, act.id AS actividad_id, MAX(ca.fecha_calificacion) AS ultima_calificacion
         FROM {$wpdb->prefix}cpp_actividades_evaluables act
         INNER JOIN {$wpdb->prefix}cpp_calificaciones_alumnos ca ON ca.actividad_id = act.id
         WHERE act.clase_id = %d AND act.evaluacion_id IN ($placeholders)
           AND ca.nota IS NOT NULL AND ca.nota REGEXP '[0-9]'
         GROUP BY act.evaluacion_id, act.id",
        array_merge([intval($clase_id)], $con_notas_ids)
    ), ARRAY_A);

    $hoy = function_exists('cpp_pendientes_hoy') ? cpp_pendientes_hoy() : current_time('Y-m-d');
    $puntos = [];
    foreach ($con_notas_ids as $ev_id) {
        $puntos[$ev_id] = ['fecha' => '', 'calificacion' => ''];
    }
    $por_eval = [];
    foreach ((array) $filas as $f) {
        $ev_id = intval($f['evaluacion_id']);
        $por_eval[$ev_id][intval($f['actividad_id'])] = (string) $f['ultima_calificacion'];
    }
    foreach ($por_eval as $ev_id => $actividades_calificadas) {
        // Fechas reales de las actividades (las programadas toman la fecha de su sesión)
        $actividades = cpp_calc_cache_get('actividades_' . $clase_id . '_' . $ev_id, function () use ($clase_id, $user_id, $ev_id) {
            return cpp_obtener_actividades_por_clase($clase_id, $user_id, $ev_id);
        });
        foreach ((array) $actividades as $act) {
            $act_id = intval($act['id']);
            if (!isset($actividades_calificadas[$act_id])) { continue; }
            $fecha = !empty($act['fecha_actividad']) ? substr($act['fecha_actividad'], 0, 10) : '';
            if ($fecha !== '' && $fecha <= $hoy && $fecha > $puntos[$ev_id]['fecha']) {
                $puntos[$ev_id]['fecha'] = $fecha;
            }
            if ($actividades_calificadas[$act_id] > $puntos[$ev_id]['calificacion']) {
                $puntos[$ev_id]['calificacion'] = $actividades_calificadas[$act_id];
            }
        }
    }

    $elegida = $con_notas_ids[0];
    foreach ($con_notas_ids as $ev_id) {
        $a = $puntos[$ev_id];
        $b = $puntos[$elegida];
        if ([$a['fecha'], $a['calificacion']] > [$b['fecha'], $b['calificacion']]) {
            $elegida = $ev_id;
        }
    }
    return $elegida;
}

function cpp_ajax_get_resumen_data() {
    check_ajax_referer('cpp_frontend_nonce', 'nonce');
    if (!is_user_logged_in()) {
        wp_send_json_error(['message' => 'Acceso no autorizado.'], 403);
    }
    $user_id = get_current_user_id();

    // Proceso de solo lectura: activar la caché de cálculo para no repetir consultas.
    cpp_calc_cache_enable(true);

    $filtro_clase = isset($_POST['clase_id']) ? sanitize_text_field(wp_unslash($_POST['clase_id'])) : 'all';
    $filtro_eval  = isset($_POST['evaluacion']) ? sanitize_text_field(wp_unslash($_POST['evaluacion'])) : 'actual';

    $todas_las_clases = cpp_obtener_clases_usuario($user_id);

    // --- Opciones de filtros ---
    $opciones_clases = array_map(function ($c) {
        return ['id' => intval($c['id']), 'nombre' => $c['nombre'], 'color' => !empty($c['color']) ? $c['color'] : '#2962FF'];
    }, (array) $todas_las_clases);

    $clases = $todas_las_clases;
    if ($filtro_clase !== 'all') {
        $clases = array_values(array_filter((array) $todas_las_clases, function ($c) use ($filtro_clase) {
            return intval($c['id']) === intval($filtro_clase);
        }));
        if (empty($clases)) {
            $filtro_clase = 'all';
            $clases = $todas_las_clases;
        }
    }

    $evaluaciones_por_clase = [];
    foreach ((array) $clases as $clase) {
        $evaluaciones_por_clase[$clase['id']] = cpp_resumen_evaluaciones_clase($clase['id'], $user_id);
    }

    $opciones_evaluacion = [
        ['value' => 'actual', 'label' => 'Evaluación en curso'],
        ['value' => 'final', 'label' => 'Nota final (media de evaluaciones)'],
    ];
    if ($filtro_clase !== 'all') {
        foreach ($evaluaciones_por_clase[$clases[0]['id']] as $ev) {
            $opciones_evaluacion[] = ['value' => 'id-' . $ev['id'], 'label' => $ev['nombre_evaluacion']];
        }
    } else {
        // Con todas las clases, las evaluaciones se agrupan por NOMBRE (no por su posición en
        // la lista): "Evaluación inicial" y "1ª Evaluación" son opciones distintas aunque en
        // unas clases la inicial vaya la primera y en otras no.
        $grupos_nombre = [];
        foreach ($evaluaciones_por_clase as $evs) {
            foreach ($evs as $pos => $ev) {
                $clave = cpp_resumen_clave_nombre($ev['nombre_evaluacion']);
                if (!isset($grupos_nombre[$clave])) {
                    $grupos_nombre[$clave] = ['label' => $ev['nombre_evaluacion'], 'pos' => $pos, 'n' => 0];
                }
                $grupos_nombre[$clave]['pos'] = min($grupos_nombre[$clave]['pos'], $pos);
                $grupos_nombre[$clave]['n']++;
            }
        }
        uasort($grupos_nombre, function ($a, $b) { return $a['pos'] <=> $b['pos']; });
        $total_clases = count($evaluaciones_por_clase);
        foreach ($grupos_nombre as $clave => $g) {
            $label = $g['label'];
            if ($g['n'] < $total_clases) {
                $label .= ' (' . $g['n'] . ' de ' . $total_clases . ' clases)';
            }
            $opciones_evaluacion[] = ['value' => 'nombre-' . $clave, 'label' => $label];
        }
    }
    $valores_validos = wp_list_pluck($opciones_evaluacion, 'value');
    if (!in_array($filtro_eval, $valores_validos, true)) {
        $filtro_eval = 'actual';
    }

    // --- Cálculo ---
    $tramos_vacios = ['insuficiente' => 0, 'suficiente' => 0, 'bien' => 0, 'notable' => 0, 'sobresaliente' => 0];
    $resumen_clases = [];
    $alumnos_en_riesgo = [];
    $alumnos_unicos = [];
    $alumnos_unicos_con_notas = [];
    $distribucion_total = $tramos_vacios;
    $suma_sobre_10 = 0.0;
    $n_notas = 0;
    $n_aprobados = 0;
    $bases = [];

    foreach ((array) $clases as $clase) {
        $clase_id = intval($clase['id']);
        $base = floatval($clase['base_nota_final']) > 0 ? floatval($clase['base_nota_final']) : 100.0;
        $aprobado = isset($clase['nota_aprobado']) ? floatval($clase['nota_aprobado']) : $base / 2;
        $bases[(string) $base] = true;
        $evaluaciones = $evaluaciones_por_clase[$clase_id];
        $nombres_eval = [];
        foreach ($evaluaciones as $ev) { $nombres_eval[intval($ev['id'])] = $ev['nombre_evaluacion']; }

        // Determinar qué se calcula en esta clase
        $modo = 'final';
        $evaluacion_objetivo = null;
        $aviso = '';
        if ($filtro_eval === 'final') {
            $modo = 'final';
        } elseif ($filtro_eval === 'actual') {
            $con_notas = cpp_get_evaluaciones_con_notas($clase_id, array_keys($nombres_eval));
            if (!empty($con_notas)) {
                $evaluacion_objetivo = cpp_resumen_evaluacion_en_curso($clase_id, $user_id, $con_notas);
                $modo = 'evaluacion';
            } else {
                $modo = 'ninguna';
                $aviso = 'Aún no hay notas en esta clase.';
            }
        } elseif (strpos($filtro_eval, 'id-') === 0) {
            $id = intval(substr($filtro_eval, 3));
            if (isset($nombres_eval[$id])) { $evaluacion_objetivo = $id; $modo = 'evaluacion'; }
        } elseif (strpos($filtro_eval, 'nombre-') === 0) {
            $clave_buscada = substr($filtro_eval, 7);
            $modo = 'ninguna';
            $aviso = 'Esta clase no tiene esa evaluación.';
            foreach ($evaluaciones as $ev) {
                if (cpp_resumen_clave_nombre($ev['nombre_evaluacion']) === $clave_buscada) {
                    $evaluacion_objetivo = intval($ev['id']);
                    $modo = 'evaluacion';
                    $aviso = '';
                    break;
                }
            }
        }

        if ($modo === 'final') {
            $evals_media = cpp_get_evaluaciones_con_notas($clase_id, cpp_get_evaluaciones_para_media($clase_id, $user_id));
            $etiqueta_eval = empty($evals_media)
                ? 'Sin evaluaciones con notas'
                : 'Media de: ' . implode(', ', array_map(function ($id) use ($nombres_eval) {
                    return isset($nombres_eval[$id]) ? $nombres_eval[$id] : 'Evaluación';
                }, $evals_media));
            $actividades_evaluadas = cpp_resumen_contar_actividades_evaluadas($clase_id, $evals_media);
        } elseif ($modo === 'evaluacion') {
            $etiqueta_eval = isset($nombres_eval[$evaluacion_objetivo]) ? $nombres_eval[$evaluacion_objetivo] : '';
            $actividades_evaluadas = cpp_resumen_contar_actividades_evaluadas($clase_id, [$evaluacion_objetivo]);
        } else {
            $etiqueta_eval = '';
            $actividades_evaluadas = 0;
        }

        $alumnos = cpp_obtener_alumnos_clase($clase_id, $user_id, '', 'apellidos', true);

        // Notas pendientes (huecos sin contar actividades con fecha futura) de lo que se está viendo
        if ($modo === 'evaluacion') {
            $evals_pendientes = [$evaluacion_objetivo];
        } elseif ($modo === 'final') {
            $evals_pendientes = cpp_get_evaluaciones_para_media($clase_id, $user_id);
        } else {
            $evals_pendientes = array_keys($nombres_eval);
        }
        $pendientes_clase = empty($evals_pendientes) ? 0 : cpp_contar_notas_pendientes($clase_id, $user_id, $evals_pendientes, $alumnos);

        $fila = [
            'id' => $clase_id,
            'nombre' => $clase['nombre'],
            'color' => !empty($clase['color']) ? $clase['color'] : '#2962FF',
            'base' => $base,
            'aprobado' => $aprobado,
            'evaluacion' => $etiqueta_eval,
            'aviso' => $aviso,
            'alumnos' => count($alumnos),
            'conNotas' => 0,
            'sinNotas' => 0,
            'aprobados' => 0,
            'suspensos' => 0,
            'media' => null,
            'tasaAprobados' => null,
            'actividadesEvaluadas' => $actividades_evaluadas,
            'pendientes' => $pendientes_clase,
            'evaluacionId' => $modo === 'evaluacion' ? intval($evaluacion_objetivo) : null,
            'distribucion' => $tramos_vacios,
        ];
        $suma_clase = 0.0;

        foreach ($alumnos as $alumno) {
            $alumnos_unicos[$alumno['id']] = true;

            if ($modo === 'ninguna') {
                $fila['sinNotas']++;
                continue;
            }

            if ($modo === 'final') {
                $res = cpp_calcular_nota_media_final_alumno($alumno['id'], $clase_id, $user_id);
            } else {
                $res = cpp_calcular_nota_final_alumno($alumno['id'], $clase_id, $user_id, $evaluacion_objetivo);
            }

            if (empty($res['has_grades'])) {
                $fila['sinNotas']++;
                continue;
            }

            $alumnos_unicos_con_notas[$alumno['id']] = true;
            $nota_escala = round((floatval($res['nota']) / 100) * $base, 2);
            $fila['conNotas']++;
            $suma_clase += $nota_escala;
            $suma_sobre_10 += ($nota_escala / $base) * 10;
            $n_notas++;

            $tramo = cpp_resumen_tramo($nota_escala, $base, $aprobado);
            $fila['distribucion'][$tramo]++;
            $distribucion_total[$tramo]++;

            if ($nota_escala >= $aprobado) {
                $fila['aprobados']++;
                $n_aprobados++;
            } else {
                $fila['suspensos']++;
                // Detalle del alumno en riesgo
                // Detalle: de dónde sale la nota, para que coincida con lo que se ve en el cuaderno.
                $detalle = [];
                $faltan = [];
                if ($modo === 'final' && !empty($res['evaluaciones_detalle'])) {
                    foreach ($res['evaluaciones_detalle'] as $ed) {
                        $label_ev = isset($nombres_eval[$ed['evaluacion_id']]) ? $nombres_eval[$ed['evaluacion_id']] : 'Evaluación';
                        if (empty($ed['cuenta'])) {
                            $detalle[] = ['label' => $label_ev, 'nota' => null, 'suspenso' => false, 'sinNotas' => true];
                            continue;
                        }
                        $nota_ev = round(($ed['nota_0_100'] / 100) * $base, 2);
                        $detalle[] = [
                            'label' => $label_ev,
                            'nota' => $nota_ev,
                            'suspenso' => $nota_ev < $aprobado,
                        ];
                    }
                } elseif ($modo === 'evaluacion') {
                    foreach ((array) (isset($res['criterios_detalle']) ? $res['criterios_detalle'] : []) as $cd) {
                        $nota_cd = round(($cd['nota_0_100'] / 100) * $base, 2);
                        if ($nota_cd < $aprobado) {
                            $detalle[] = ['label' => $cd['nombre'], 'nota' => $nota_cd, 'suspenso' => true];
                        }
                    }
                    if (!empty($res['is_incomplete']) && !empty($res['missing_categories'])) {
                        $faltan = array_values($res['missing_categories']);
                    }
                }
                $distancia = round($aprobado - $nota_escala, 2);
                $alumnos_en_riesgo[] = [
                    'alumnoId' => intval($alumno['id']),
                    'nombre' => $alumno['nombre'],
                    'apellidos' => $alumno['apellidos'],
                    'claseId' => $clase_id,
                    'clase' => $clase['nombre'],
                    'color' => $fila['color'],
                    'nota' => $nota_escala,
                    'base' => $base,
                    'aprobado' => $aprobado,
                    'distancia' => $distancia,
                    // "A punto de aprobar": le falta como mucho medio punto sobre 10.
                    'cerca' => $base > 0 && ($distancia / $base) * 10 <= 0.5,
                    'evaluacion' => $etiqueta_eval,
                    // Ponderada con criterios aún sin ninguna nota: la nota puede estar
                    // baja solo porque falta calificar algo (en el cuaderno sale con ⚠️).
                    'incompleta' => !empty($faltan),
                    'faltan' => $faltan,
                    'detalle' => $detalle,
                ];
            }
        }

        if ($fila['conNotas'] > 0) {
            $fila['media'] = round($suma_clase / $fila['conNotas'], 2);
            $fila['tasaAprobados'] = round(($fila['aprobados'] / $fila['conNotas']) * 100, 1);
        }
        $resumen_clases[] = $fila;
    }

    // Alumnos en riesgo: los más alejados del aprobado primero (por clase en el front).
    usort($alumnos_en_riesgo, function ($a, $b) {
        $da = $a['base'] > 0 ? $a['distancia'] / $a['base'] : 0;
        $db = $b['base'] > 0 ? $b['distancia'] / $b['base'] : 0;
        return $db <=> $da;
    });

    $escala_comun = count($bases) === 1 ? floatval(array_keys($bases)[0]) : null;
    $media_global = null;
    if ($n_notas > 0) {
        $media_sobre_10 = $suma_sobre_10 / $n_notas;
        $media_global = $escala_comun !== null ? round($media_sobre_10 / 10 * $escala_comun, 2) : round($media_sobre_10, 2);
    }

    wp_send_json_success([
        'filtros' => [
            'clases' => $opciones_clases,
            'evaluaciones' => $opciones_evaluacion,
            'claseId' => $filtro_clase,
            'evaluacion' => $filtro_eval,
        ],
        'kpis' => [
            'alumnos' => count($alumnos_unicos),
            'alumnosConNotas' => count($alumnos_unicos_con_notas),
            'notasComputadas' => $n_notas,
            'sinNotas' => array_sum(wp_list_pluck($resumen_clases, 'sinNotas')),
            'media' => $media_global,
            'escala' => $escala_comun !== null ? $escala_comun : 10,
            'tasaAprobados' => $n_notas > 0 ? round(($n_aprobados / $n_notas) * 100, 1) : null,
            'suspensos' => $n_notas - $n_aprobados,
        ],
        'clases' => $resumen_clases,
        'riesgo' => $alumnos_en_riesgo,
        'distribucion' => $distribucion_total,
    ]);
}
