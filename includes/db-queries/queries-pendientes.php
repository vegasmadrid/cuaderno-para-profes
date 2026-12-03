<?php
// /includes/db-queries/queries-pendientes.php
//
// Cálculo de "notas pendientes": huecos vacíos del cuaderno.
// Reglas:
//   - Un hueco es una actividad sin nada escrito para un alumno.
//   - Cualquier contenido cuenta como nota puesta (números, símbolos como ❌, texto).
//   - Las actividades con fecha posterior a hoy no son pendientes, sino "próximas".

defined('ABSPATH') or die('Acceso no permitido');

/** Fecha de hoy (Y-m-d) en la zona horaria de WordPress. */
function cpp_pendientes_hoy() {
    return current_time('Y-m-d');
}

/** true si la fecha de la actividad es posterior a hoy. Sin fecha => no es futura. */
function cpp_pendientes_es_futura($fecha, $hoy = null) {
    if (empty($fecha)) {
        return false;
    }
    $hoy = $hoy ?: cpp_pendientes_hoy();
    return substr((string) $fecha, 0, 10) > $hoy;
}

/** true si la nota está vacía (no hay nada escrito). */
function cpp_pendientes_nota_vacia($nota) {
    return $nota === null || trim((string) $nota) === '';
}

/**
 * Huecos de una clase en las evaluaciones indicadas.
 *
 * @param int        $clase_id
 * @param int        $user_id
 * @param int[]|null $evaluacion_ids Evaluaciones a revisar (null = todas las de la clase).
 * @param array|null $alumnos        Alumnos ya cargados (opcional, evita otra consulta).
 * @return array {
 *   evaluaciones: [{id, nombre}],
 *   actividades:  [{id, nombre, nota_maxima, fecha, fecha_display, evaluacion_id, futura, faltan: int[]}],
 *   alumnos:      [{id, nombre, apellidos, pendientes: int[], proximas: int[]}],
 *   total_pendientes: int, total_proximas: int, hoy: string
 * }
 */
function cpp_obtener_notas_pendientes($clase_id, $user_id, $evaluacion_ids = null, $alumnos = null) {
    $hoy = cpp_pendientes_hoy();
    $resultado = [
        'evaluaciones' => [],
        'actividades' => [],
        'alumnos' => [],
        'total_pendientes' => 0,
        'total_proximas' => 0,
        'hoy' => $hoy,
    ];

    $evaluaciones = (array) cpp_obtener_evaluaciones_por_clase($clase_id, $user_id);
    if ($evaluacion_ids !== null) {
        $evaluacion_ids = array_map('intval', (array) $evaluacion_ids);
        $evaluaciones = array_values(array_filter($evaluaciones, function ($e) use ($evaluacion_ids) {
            return in_array(intval($e['id']), $evaluacion_ids, true);
        }));
    }
    if (empty($evaluaciones)) {
        return $resultado;
    }

    if ($alumnos === null) {
        $alumnos = cpp_obtener_alumnos_clase($clase_id, $user_id, '', 'apellidos', true);
    }
    if (empty($alumnos)) {
        return $resultado;
    }

    $por_alumno = [];
    foreach ($alumnos as $alumno) {
        $por_alumno[intval($alumno['id'])] = ['pendientes' => [], 'proximas' => []];
    }

    foreach ($evaluaciones as $evaluacion) {
        $evaluacion_id = intval($evaluacion['id']);
        $resultado['evaluaciones'][] = ['id' => $evaluacion_id, 'nombre' => $evaluacion['nombre_evaluacion']];

        $actividades = cpp_obtener_actividades_por_clase($clase_id, $user_id, $evaluacion_id);
        if (empty($actividades)) {
            continue;
        }
        $calificaciones = cpp_obtener_calificaciones_cuaderno($clase_id, $user_id, $evaluacion_id);

        foreach ($actividades as $actividad) {
            $actividad_id = intval($actividad['id']);
            $futura = cpp_pendientes_es_futura($actividad['fecha_actividad'], $hoy);
            $faltan = [];

            foreach ($por_alumno as $alumno_id => $_) {
                $nota = isset($calificaciones[$alumno_id][$actividad_id]) ? $calificaciones[$alumno_id][$actividad_id] : null;
                if (!cpp_pendientes_nota_vacia($nota)) {
                    continue;
                }
                $faltan[] = $alumno_id;
                if ($futura) {
                    $por_alumno[$alumno_id]['proximas'][] = $actividad_id;
                    $resultado['total_proximas']++;
                } else {
                    $por_alumno[$alumno_id]['pendientes'][] = $actividad_id;
                    $resultado['total_pendientes']++;
                }
            }

            $fecha = !empty($actividad['fecha_actividad']) ? substr($actividad['fecha_actividad'], 0, 10) : '';
            $resultado['actividades'][] = [
                'id' => $actividad_id,
                'nombre' => $actividad['nombre_actividad'],
                'nota_maxima' => floatval($actividad['nota_maxima']),
                'fecha' => $fecha,
                'fecha_display' => $fecha ? date('d/m/Y', strtotime($fecha)) : '',
                'evaluacion_id' => $evaluacion_id,
                'futura' => $futura,
                'faltan' => $faltan,
            ];
        }
    }

    foreach ($alumnos as $alumno) {
        $id = intval($alumno['id']);
        $resultado['alumnos'][] = [
            'id' => $id,
            'nombre' => $alumno['nombre'],
            'apellidos' => $alumno['apellidos'],
            'avatar' => function_exists('cpp_get_avatar_url') ? cpp_get_avatar_url($alumno) : '',
            'pendientes' => $por_alumno[$id]['pendientes'],
            'proximas' => $por_alumno[$id]['proximas'],
        ];
    }

    return $resultado;
}

/** Número de huecos pendientes (sin contar actividades futuras). */
function cpp_contar_notas_pendientes($clase_id, $user_id, $evaluacion_ids = null, $alumnos = null) {
    $datos = cpp_obtener_notas_pendientes($clase_id, $user_id, $evaluacion_ids, $alumnos);
    return $datos['total_pendientes'];
}
