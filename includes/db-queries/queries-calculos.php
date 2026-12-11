<?php
// /includes/db-queries/queries-calculos.php (v1.5.0+)

defined('ABSPATH') or die('Acceso no permitido');

// --- FUNCIONES DE CÁLCULO ---

/**
 * Caché de cálculo por petición. Solo se activa en procesos de SOLO LECTURA que
 * calculan muchas notas seguidas (p. ej. el Resumen), para no repetir las mismas
 * consultas por cada alumno. No se activa en peticiones que guardan datos.
 */
function cpp_calc_cache_enable($enabled = true) {
    $GLOBALS['cpp_calc_cache_enabled'] = (bool) $enabled;
}

function cpp_calc_cache_get($key, $callback) {
    static $cache = [];
    if (empty($GLOBALS['cpp_calc_cache_enabled'])) {
        return call_user_func($callback);
    }
    if (!array_key_exists($key, $cache)) {
        $cache[$key] = call_user_func($callback);
    }
    return $cache[$key];
}

/**
 * Devuelve los IDs (de entre los indicados) de las evaluaciones de una clase que
 * tienen al menos una calificación NUMÉRICA registrada. Las evaluaciones sin ninguna nota
 * (p. ej. la 3ª evaluación al inicio de curso) NO deben contar como un 0 en la media.
 * Los símbolos sin número (❌, ✅, NP...) no cuentan: una evaluación que solo tiene
 * faltas o "entregado" marcados todavía no se ha empezado a calificar.
 */
function cpp_get_evaluaciones_con_notas($clase_id, $evaluaciones_ids) {
    global $wpdb;
    $evaluaciones_ids = array_values(array_filter(array_map('intval', (array) $evaluaciones_ids)));
    if (empty($evaluaciones_ids)) {
        return [];
    }
    $key = 'evals_con_notas_' . intval($clase_id) . '_' . implode('-', $evaluaciones_ids);
    return cpp_calc_cache_get($key, function () use ($wpdb, $clase_id, $evaluaciones_ids) {
        $tabla_actividades = $wpdb->prefix . 'cpp_actividades_evaluables';
        $tabla_calificaciones = $wpdb->prefix . 'cpp_calificaciones_alumnos';
        $placeholders = implode(',', array_fill(0, count($evaluaciones_ids), '%d'));
        $sql = $wpdb->prepare(
            "SELECT DISTINCT act.evaluacion_id FROM $tabla_actividades act
             INNER JOIN $tabla_calificaciones ca ON ca.actividad_id = act.id
             WHERE act.clase_id = %d AND act.evaluacion_id IN ($placeholders)
               AND ca.nota IS NOT NULL AND ca.nota REGEXP '[0-9]'",
            array_merge([intval($clase_id)], $evaluaciones_ids)
        );
        $con_notas = array_map('intval', (array) $wpdb->get_col($sql));
        // Mantener el orden original
        return array_values(array_filter($evaluaciones_ids, function ($id) use ($con_notas) {
            return in_array($id, $con_notas, true);
        }));
    });
}

/**
 * Extrae la parte numérica de una calificación que puede contener texto (ej. "7.5 👍").
 * @param string $calificacion_str La calificación guardada.
 * @return float|null El número extraído o null si no se encuentra ninguno.
 */
function cpp_extraer_numero_de_calificacion($calificacion_str) {
    // Busca el primer número (entero o decimal, con punto o coma) en la cadena.
    preg_match('/[0-9]+([.,][0-9]+)?/', $calificacion_str, $matches);
    if (isset($matches[0])) {
        // Reemplaza la coma por un punto para la conversión a float.
        return floatval(str_replace(',', '.', $matches[0]));
    }
    return null;
}

function cpp_calcular_nota_final_alumno($alumno_id, $clase_id, $user_id, $evaluacion_id) {
    global $wpdb;
    
    $default_return = ['nota' => 0.00, 'raw_nota_0_100' => 0.00, 'has_grades' => false, 'is_incomplete' => false, 'used_categories' => [], 'missing_categories' => [], 'criterios_detalle' => []];

    if (empty($evaluacion_id)) {
        return $default_return;
    }

    $eval_config = cpp_get_eval_config($user_id);
    $empty_grades_policy = isset($eval_config['empty_grades']) ? $eval_config['empty_grades'] : 'ignore';

    $base_nota_clase = floatval(cpp_calc_cache_get('base_' . $clase_id, function () use ($wpdb, $clase_id) {
        return $wpdb->get_var($wpdb->prepare("SELECT base_nota_final FROM {$wpdb->prefix}cpp_clases WHERE id = %d", $clase_id));
    }));
    if ($base_nota_clase <= 0) { $base_nota_clase = 100.00; }

    $tabla_evaluaciones = $wpdb->prefix . 'cpp_evaluaciones';
    $metodo_calculo = cpp_calc_cache_get('metodo_' . $evaluacion_id, function () use ($wpdb, $tabla_evaluaciones, $evaluacion_id) {
        return $wpdb->get_var($wpdb->prepare("SELECT calculo_nota FROM $tabla_evaluaciones WHERE id = %d", $evaluacion_id));
    });
    if (empty($metodo_calculo)) { $metodo_calculo = 'total'; }

    $actividades_raw = cpp_calc_cache_get('actividades_' . $clase_id . '_' . $evaluacion_id, function () use ($clase_id, $user_id, $evaluacion_id) {
        return cpp_obtener_actividades_por_clase($clase_id, $user_id, $evaluacion_id);
    });
    if (empty($actividades_raw)) { return $default_return; }

    $tabla_calificaciones = $wpdb->prefix . 'cpp_calificaciones_alumnos';
    $tabla_actividades = $wpdb->prefix . 'cpp_actividades_evaluables';
    $calificaciones_alumno_raw = $wpdb->get_results(
        $wpdb->prepare(
            "SELECT ca.actividad_id, ca.nota FROM $tabla_calificaciones ca
             INNER JOIN $tabla_actividades act ON ca.actividad_id = act.id
             WHERE ca.alumno_id = %d AND act.evaluacion_id = %d", 
            $alumno_id, $evaluacion_id
        ), ARRAY_A
    );
    
    $calificaciones_alumno = []; 
    $has_grades = false;
    foreach ($calificaciones_alumno_raw as $cal) {
        $calificaciones_alumno[$cal['actividad_id']] = $cal['nota'];
        if ($cal['nota'] !== null && $cal['nota'] !== '' && cpp_extraer_numero_de_calificacion($cal['nota']) !== null) {
            $has_grades = true;
        }
    }

    if ($metodo_calculo === 'ponderada') {
        // --- CAMBIO v2.7.0: Usar criterios globales ---
        $criterios_evaluacion = cpp_calc_cache_get('criterios_' . $evaluacion_id, function () use ($evaluacion_id, $user_id) {
            return cpp_obtener_criterios_por_evaluacion($evaluacion_id, $user_id);
        });
        if (empty($criterios_evaluacion)) { return $default_return; }

        $map_criterios = [];
        $total_porcentaje = 0;
        foreach ($criterios_evaluacion as $crit) {
            $map_criterios[$crit['criterio_id']] = ['nombre' => $crit['nombre'], 'porcentaje' => floatval($crit['porcentaje'])];
            $total_porcentaje += floatval($crit['porcentaje']);
        }

        if (empty($map_criterios)) { return $default_return; }

        $notas_por_criterio_alumno = [];
        $nota_final_alumno_0_100 = 0.0;
        $criterios_con_nota = [];
        // Solo hay nota si alguna actividad CON criterio de esta evaluación está calificada.
        // Las notas puestas en actividades sin criterio no cuentan en la ponderada, así que
        // un alumno que solo tiene esas no debe aparecer como suspenso con un 0.
        $has_grades_en_criterios = false;

        foreach ($actividades_raw as $actividad) {
            // Priorizar criterio_id sobre categoria_id
            $criterio_id_actividad = !empty($actividad['criterio_id']) ? $actividad['criterio_id'] : null;

            if (!$criterio_id_actividad || !isset($map_criterios[$criterio_id_actividad])) { continue; }
            
            $has_grade = isset($calificaciones_alumno[$actividad['id']]);
            $nota_obtenida = $has_grade ? cpp_extraer_numero_de_calificacion($calificaciones_alumno[$actividad['id']]) : null;

            if ($nota_obtenida !== null) {
                $has_grades_en_criterios = true;
            }

            if ($nota_obtenida === null && $empty_grades_policy === 'zero') {
                $nota_obtenida = 0.0;
            }

            if ($nota_obtenida !== null) {
                $nota_maxima_actividad = floatval($actividad['nota_maxima']) > 0 ? floatval($actividad['nota_maxima']) : 10.0;
                $nota_normalizada_0_1 = $nota_obtenida / $nota_maxima_actividad;

                if (!isset($notas_por_criterio_alumno[$criterio_id_actividad])) {
                    $notas_por_criterio_alumno[$criterio_id_actividad] = ['suma_normalizada' => 0.0, 'contador' => 0];
                }
                $notas_por_criterio_alumno[$criterio_id_actividad]['suma_normalizada'] += $nota_normalizada_0_1;
                $notas_por_criterio_alumno[$criterio_id_actividad]['contador']++;
                $criterios_con_nota[$criterio_id_actividad] = true;
            }
        }

        $criterios_detalle = [];
        foreach ($notas_por_criterio_alumno as $crit_id => $data_crit) {
            if ($data_crit['contador'] > 0) {
                $media_criterio_normalizada = $data_crit['suma_normalizada'] / $data_crit['contador'];
                $porcentaje_criterio = $map_criterios[$crit_id]['porcentaje'];
                $nota_final_alumno_0_100 += $media_criterio_normalizada * $porcentaje_criterio;
                $criterios_detalle[] = [
                    'nombre' => $map_criterios[$crit_id]['nombre'],
                    'porcentaje' => $porcentaje_criterio,
                    'nota_0_100' => min($media_criterio_normalizada * 100, 100),
                ];
            }
        }

        if ($total_porcentaje > 0 && $total_porcentaje < 100) {
            $nota_final_alumno_0_100 = ($nota_final_alumno_0_100 / $total_porcentaje) * 100;
        }
        
        $nota_final_alumno_0_100 = min($nota_final_alumno_0_100, 100);

        // Lógica de advertencia
        $used_categories_names = [];
        $missing_categories_names = [];
        $is_incomplete = false;
        foreach ($map_criterios as $id => $crit_data) {
            // Ignorar "Sin categoría" y "Sin criterio" en la lógica de advertencia
            if (in_array($crit_data['nombre'], ['Sin categoría', 'Sin criterio'])) {
                continue;
            }

            if (isset($criterios_con_nota[$id])) {
                $used_categories_names[] = $crit_data['nombre'];
            } else {
                $missing_categories_names[] = $crit_data['nombre'];
            }
        }
        if (!empty($missing_categories_names)) {
            $is_incomplete = true;
        }

        $nota_reescalada = ($nota_final_alumno_0_100 / 100) * $base_nota_clase;
        $nota_redondeada_reescalada = cpp_aplicar_redondeo_nota($nota_reescalada, $user_id, 'evaluacion');
        $nota_final_0_100_redondeada = ($base_nota_clase > 0) ? ($nota_redondeada_reescalada / $base_nota_clase) * 100 : $nota_final_alumno_0_100;

        return [
            'nota' => $nota_final_0_100_redondeada,
            'raw_nota_0_100' => $nota_final_alumno_0_100,
            'has_grades' => $has_grades && $has_grades_en_criterios,
            'is_incomplete' => $is_incomplete,
            'used_categories' => $used_categories_names,
            'missing_categories' => $missing_categories_names,
            'criterios_detalle' => $criterios_detalle
        ];

    } else {
        $suma_notas_normalizadas = 0.0;
        $numero_de_actividades_con_nota = 0;
        foreach ($actividades_raw as $actividad) {
            $has_grade = isset($calificaciones_alumno[$actividad['id']]);
            $nota_obtenida = $has_grade ? cpp_extraer_numero_de_calificacion($calificaciones_alumno[$actividad['id']]) : null;

            if ($nota_obtenida === null && $empty_grades_policy === 'zero') {
                $nota_obtenida = 0.0;
            }

            if ($nota_obtenida !== null) {
                $nota_maxima_actividad = floatval($actividad['nota_maxima']) > 0 ? floatval($actividad['nota_maxima']) : 10.0;
                $suma_notas_normalizadas += $nota_obtenida / $nota_maxima_actividad;
                $numero_de_actividades_con_nota++;
            }
        }
        $nota_final = 0.00;
        if ($numero_de_actividades_con_nota > 0) {
            $media_simple = $suma_notas_normalizadas / $numero_de_actividades_con_nota;
            $nota_final = $media_simple * 100;
        }
        $nota_reescalada = ($nota_final / 100) * $base_nota_clase;
        $nota_redondeada_reescalada = cpp_aplicar_redondeo_nota($nota_reescalada, $user_id, 'evaluacion');
        $nota_final_0_100_redondeada = ($base_nota_clase > 0) ? ($nota_redondeada_reescalada / $base_nota_clase) * 100 : $nota_final;

        return [
            'nota' => $nota_final_0_100_redondeada,
            'raw_nota_0_100' => $nota_final,
            'has_grades' => $has_grades,
            'is_incomplete' => false,
            'used_categories' => [],
            'missing_categories' => [],
            'criterios_detalle' => []
        ];
    }
}

function cpp_calcular_nota_media_final_alumno($alumno_id, $clase_id, $user_id) {
    global $wpdb;
    $eval_config = cpp_get_eval_config($user_id);
    $calc_base = isset($eval_config['calculation_base']) ? $eval_config['calculation_base'] : 'exact';

    $clase_info_db = cpp_calc_cache_get('clase_info_' . $clase_id, function () use ($wpdb, $clase_id) {
        return $wpdb->get_row($wpdb->prepare("SELECT base_nota_final, nota_aprobado FROM {$wpdb->prefix}cpp_clases WHERE id = %d", $clase_id));
    });
    $base_nota_clase = floatval($clase_info_db ? $clase_info_db->base_nota_final : 100.00);
    if ($base_nota_clase <= 0) { $base_nota_clase = 100.00; }
    $nota_aprobado_clase = floatval($clase_info_db ? $clase_info_db->nota_aprobado : 50.00);

    $vacio = ['nota' => 0.00, 'raw_nota_0_100' => 0.00, 'has_grades' => false, 'evaluaciones_detalle' => []];

    // 1. Obtener las evaluaciones seleccionadas para la media
    $evaluaciones_ids = cpp_calc_cache_get('para_media_' . $clase_id, function () use ($clase_id, $user_id) {
        return cpp_get_evaluaciones_para_media($clase_id, $user_id);
    });

    // Solo cuentan las evaluaciones que ya tienen alguna nota en la clase:
    // una evaluación vacía (aún no empezada) no debe bajar la media con un 0.
    $evaluaciones_ids = cpp_get_evaluaciones_con_notas($clase_id, $evaluaciones_ids);

    if (empty($evaluaciones_ids)) {
        return $vacio;
    }

    $empty_grades_policy = isset($eval_config['empty_grades']) ? $eval_config['empty_grades'] : 'ignore';

    $suma_notas_evaluaciones = 0.0;
    $numero_evaluaciones = 0;
    $alumno_has_grades = false;
    $evaluaciones_detalle = [];

    // 2. Iterar sobre cada ID de evaluación y calcular la nota final del alumno
    foreach ($evaluaciones_ids as $evaluacion_id) {
        $resultado_nota = cpp_calcular_nota_final_alumno($alumno_id, $clase_id, $user_id, $evaluacion_id);
        $tiene_notas = !empty($resultado_nota['has_grades']);
        if ($tiene_notas) {
            $alumno_has_grades = true;
        }
        // Si el alumno no tiene ninguna nota en esta evaluación (p. ej. aún no se le ha
        // corregido o se incorporó tarde), con la política "ignorar vacías" la evaluación
        // no cuenta para él: no se le pone un 0 que le hunda la media. Con la política
        // "vacías = 0" sí cuenta, como decide el profesor.
        $cuenta = $tiene_notas || $empty_grades_policy === 'zero';
        $evaluaciones_detalle[] = [
            'evaluacion_id' => intval($evaluacion_id),
            'nota_0_100' => $resultado_nota['nota'],
            'has_grades' => $tiene_notas,
            'cuenta' => $cuenta,
        ];
        if (!$cuenta) {
            continue;
        }
        $numero_evaluaciones++;
        if ($calc_base === 'rounded') {
            // Promediar usando las notas redondeadas de cada evaluación
            $suma_notas_evaluaciones += $resultado_nota['nota'];
        } else {
            // Promediar usando las notas exactas con decimales
            $suma_notas_evaluaciones += isset($resultado_nota['raw_nota_0_100']) ? $resultado_nota['raw_nota_0_100'] : $resultado_nota['nota'];
        }
    }

    // 3. Calcular la media de las evaluaciones seleccionadas
    if ($numero_evaluaciones > 0) {
        $media_0_100 = $suma_notas_evaluaciones / $numero_evaluaciones;
        $media_reescalada = ($media_0_100 / 100) * $base_nota_clase;

        // Lógica de gracia en el aprobado
        $grace_enabled = isset($eval_config['grace_pass_enabled']) && intval($eval_config['grace_pass_enabled']) === 1;
        $grace_threshold_user = isset($eval_config['grace_pass_threshold']) ? floatval($eval_config['grace_pass_threshold']) : 4.50;
        $grace_threshold_scaled = ($base_nota_clase == 100 && $grace_threshold_user <= 10) ? ($grace_threshold_user / 10) * 100 : $grace_threshold_user;

        if ($grace_enabled && $media_reescalada >= $grace_threshold_scaled && $media_reescalada < $nota_aprobado_clase) {
            $media_reescalada = $nota_aprobado_clase;
        }

        $media_redondeada_reescalada = cpp_aplicar_redondeo_nota($media_reescalada, $user_id, 'media');
        $media_0_100_redondeada = ($base_nota_clase > 0) ? ($media_redondeada_reescalada / $base_nota_clase) * 100 : $media_0_100;
        return [
            'nota' => $media_0_100_redondeada,
            'raw_nota_0_100' => $media_0_100,
            'has_grades' => $alumno_has_grades,
            'evaluaciones_detalle' => $evaluaciones_detalle
        ];
    }

    return $vacio;
}

function cpp_get_desglose_academico_por_evaluacion($alumno_id, $clase_id, $user_id, $evaluacion_id, $base_nota_clase) {
    global $wpdb;

    $resultado = [
        'nota_final' => 0.00,
        'nota_final_formateada' => cpp_formatear_nota_display(0, 0),
        'desglose_categorias' => []
    ];

    if (empty($evaluacion_id)) {
        return $resultado;
    }

    $tabla_evaluaciones = $wpdb->prefix . 'cpp_evaluaciones';
    $metodo_calculo = $wpdb->get_var($wpdb->prepare("SELECT calculo_nota FROM $tabla_evaluaciones WHERE id = %d", $evaluacion_id));
    if (empty($metodo_calculo)) {
        $metodo_calculo = 'total';
    }

    $actividades_raw = cpp_obtener_actividades_por_clase($clase_id, $user_id, $evaluacion_id);
    if (empty($actividades_raw)) {
        return $resultado;
    }

    $tabla_calificaciones = $wpdb->prefix . 'cpp_calificaciones_alumnos';
    $tabla_actividades = $wpdb->prefix . 'cpp_actividades_evaluables';
    $calificaciones_alumno_raw = $wpdb->get_results(
        $wpdb->prepare(
            "SELECT ca.actividad_id, ca.nota FROM $tabla_calificaciones ca
             INNER JOIN $tabla_actividades act ON ca.actividad_id = act.id
             WHERE ca.alumno_id = %d AND act.evaluacion_id = %d",
            $alumno_id, $evaluacion_id
        ), ARRAY_A
    );

    $calificaciones_alumno = [];
    foreach ($calificaciones_alumno_raw as $cal) {
        $calificaciones_alumno[$cal['actividad_id']] = $cal['nota'];
    }

    $nota_final_alumno_0_100 = 0.0;

    if ($metodo_calculo === 'ponderada') {
        // --- CAMBIO v2.7.0: Usar criterios globales ---
        $criterios_evaluacion = cpp_obtener_criterios_por_evaluacion($evaluacion_id, $user_id);
        if (empty($criterios_evaluacion)) {
             $metodo_calculo = 'total';
        } else {
            $map_criterios = [];
            $total_porcentaje = 0;
            foreach ($criterios_evaluacion as $crit) {
                $map_criterios[$crit['criterio_id']] = [
                    'nombre' => $crit['nombre'],
                    'porcentaje' => floatval($crit['porcentaje'])
                ];
                $total_porcentaje += floatval($crit['porcentaje']);
            }

            $notas_por_criterio_alumno = [];
            foreach ($actividades_raw as $actividad) {
                $criterio_id_actividad = !empty($actividad['criterio_id']) ? $actividad['criterio_id'] : null;
                if (!$criterio_id_actividad || !isset($map_criterios[$criterio_id_actividad])) { continue; }

                if (isset($calificaciones_alumno[$actividad['id']])) {
                    $nota_obtenida = cpp_extraer_numero_de_calificacion($calificaciones_alumno[$actividad['id']]);
                    if ($nota_obtenida !== null) {
                        $nota_maxima_actividad = floatval($actividad['nota_maxima']) > 0 ? floatval($actividad['nota_maxima']) : 10.0;
                        $nota_normalizada_0_1 = $nota_obtenida / $nota_maxima_actividad;

                        if (!isset($notas_por_criterio_alumno[$criterio_id_actividad])) {
                            $notas_por_criterio_alumno[$criterio_id_actividad] = ['suma_normalizada' => 0.0, 'contador' => 0];
                        }
                        $notas_por_criterio_alumno[$criterio_id_actividad]['suma_normalizada'] += $nota_normalizada_0_1;
                        $notas_por_criterio_alumno[$criterio_id_actividad]['contador']++;
                    }
                }
            }

            foreach ($notas_por_criterio_alumno as $crit_id => $data_crit) {
                if ($data_crit['contador'] > 0) {
                    $media_criterio_normalizada = $data_crit['suma_normalizada'] / $data_crit['contador'];
                    $porcentaje_criterio = $map_criterios[$crit_id]['porcentaje'];
                    $nota_final_alumno_0_100 += $media_criterio_normalizada * $porcentaje_criterio;

                    $nota_criterio_reescalada = ($media_criterio_normalizada * 100 / 100) * $base_nota_clase;
                    $decimales_crit = ($base_nota_clase == floor($base_nota_clase) && $nota_criterio_reescalada == floor($nota_criterio_reescalada)) ? 0 : 2;

                    $resultado['desglose_categorias'][] = [
                        'nombre_categoria' => $map_criterios[$crit_id]['nombre'],
                        'porcentaje' => $porcentaje_criterio,
                        'nota_categoria_formateada' => cpp_formatear_nota_display($nota_criterio_reescalada, $decimales_crit)
                    ];
                }
            }

            if ($total_porcentaje > 0 && $total_porcentaje < 100) {
                $nota_final_alumno_0_100 = ($nota_final_alumno_0_100 / $total_porcentaje) * 100;
            }
            $nota_final_alumno_0_100 = min($nota_final_alumno_0_100, 100);
        }
    }

    if ($metodo_calculo === 'total') {
        $suma_notas_normalizadas = 0.0;
        $numero_de_actividades_con_nota = 0;
        foreach ($actividades_raw as $actividad) {
            if (isset($calificaciones_alumno[$actividad['id']])) {
                $nota_obtenida = cpp_extraer_numero_de_calificacion($calificaciones_alumno[$actividad['id']]);
                if ($nota_obtenida !== null) {
                    $nota_maxima_actividad = floatval($actividad['nota_maxima']) > 0 ? floatval($actividad['nota_maxima']) : 10.0;
                    $suma_notas_normalizadas += $nota_obtenida / $nota_maxima_actividad;
                    $numero_de_actividades_con_nota++;
                }
            }
        }
        if ($numero_de_actividades_con_nota > 0) {
            $nota_final_alumno_0_100 = ($suma_notas_normalizadas / $numero_de_actividades_con_nota) * 100;
        }
    }

    $nota_final_reescalada = ($nota_final_alumno_0_100 / 100) * $base_nota_clase;
    $decimales = ($base_nota_clase == floor($base_nota_clase) && $nota_final_reescalada == floor($nota_final_reescalada)) ? 0 : 2;

    $resultado['nota_final'] = round($nota_final_reescalada, 2);
    $resultado['nota_final_formateada'] = cpp_formatear_nota_display($nota_final_reescalada, $decimales);

    return $resultado;
}

function cpp_calcular_ranking_alumno_en_clase($alumno_id, $clase_id, $user_id) {
    // Se pasa un string vacío para el término de búsqueda para obtener todos los alumnos de la clase
    $alumnos_de_clase = cpp_obtener_alumnos_clase($clase_id, $user_id, '', 'apellidos', true);

    if (empty($alumnos_de_clase)) {
        return null;
    }

    $notas_alumnos = [];
    foreach ($alumnos_de_clase as $alumno) {
        $nota_media = cpp_calcular_nota_media_final_alumno($alumno['id'], $clase_id, $user_id);
        $notas_alumnos[] = [
            'alumno_id' => $alumno['id'],
            'nota' => isset($nota_media['nota']) ? floatval($nota_media['nota']) : 0.0,
        ];
    }

    // Ordenar alumnos por nota descendente
    usort($notas_alumnos, function ($a, $b) {
        return $b['nota'] <=> $a['nota'];
    });

    // Encontrar el ranking del alumno
    $ranking = 0;
    foreach ($notas_alumnos as $index => $data) {
        if ($data['alumno_id'] == $alumno_id) {
            $ranking = $index + 1;
            break;
        }
    }

    return [
        'ranking' => $ranking,
        'total_alumnos' => count($alumnos_de_clase),
    ];
}