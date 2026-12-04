<?php
// /includes/cuaderno-toolbar.php
//
// Barra de herramientas compacta de la celda A1 del cuaderno.
// Dos filas finas: acciones principales con texto y herramientas con icono
// (cada icono muestra su nombre al pasar el ratón y aparece con texto en el menú "Más").

defined('ABSPATH') or die('Acceso no permitido');

/** Iconos SVG (Material) usados en la barra. */
function cpp_toolbar_icono($nombre) {
    $paths = [
        'mas'        => 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
        'lista'      => 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
        'asistencia' => 'M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H4V5h16v14zM18 7H6v2h12V7zm-4.03 7.47l-1.41-1.41-4.03 4.03-1.48-1.48L6 17.02l2.88 2.88L13.97 14.5l-1.41-1.41-2.59 2.58z',
        'ausencia'   => 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z',
        'simbolo'    => 'M18 4H6v2l6.5 6L6 18v2h12v-3h-7l5-5-5-5h7z',
        'huecos'     => 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
        'ordenar'    => 'M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z',
        'menu'       => 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
        'fijar'      => 'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z',
        'excel'      => 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
        'media'      => 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
    ];
    $d = isset($paths[$nombre]) ? $paths[$nombre] : '';
    return '<svg class="cpp-a1-svg" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="' . $d . '"/></svg>';
}

/** Botón de icono con nombre visible al pasar el ratón (data-tip) y para lectores de pantalla. */
function cpp_toolbar_boton($id, $icono, $etiqueta, $extra_class = '', $extra_attrs = '') {
    return sprintf(
        '<button type="button" class="cpp-a1-tool%s" id="%s" data-tip="%s" aria-label="%s"%s>%s</button>',
        $extra_class ? ' ' . esc_attr($extra_class) : '',
        esc_attr($id),
        esc_attr($etiqueta),
        esc_attr($etiqueta),
        $extra_attrs,
        cpp_toolbar_icono($icono)
    );
}

/** Entrada del menú "Más" que repite una herramienta con su nombre y una breve explicación. */
function cpp_toolbar_item_menu($destino, $icono, $titulo, $ayuda) {
    return sprintf(
        '<button type="button" class="cpp-a1-menu-item" role="menuitem" data-accion="%s">%s<span><strong>%s</strong><small>%s</small></span></button>',
        esc_attr($destino),
        cpp_toolbar_icono($icono),
        esc_html($titulo),
        esc_html($ayuda)
    );
}

/** Botón "Pendientes" con contador. */
function cpp_toolbar_pendientes($total, $title) {
    $total = intval($total);
    return sprintf(
        '<button type="button" class="cpp-btn-pendientes%s" id="cpp-a1-pending-grades-btn" data-total="%d" data-tip="%s">%s<span class="cpp-btn-pendientes-texto">Pendientes</span><span class="cpp-btn-pendientes-badge" aria-label="%s">%s</span></button>',
        $total === 0 ? ' is-completo' : '',
        $total,
        esc_attr($title),
        cpp_toolbar_icono('lista'),
        esc_attr($total . ' notas pendientes'),
        $total === 0 ? '✓' : esc_html($total)
    );
}

/**
 * Pinta la barra de la celda A1.
 * @param array $args {modo: 'evaluacion'|'final', sort_order, total_pendientes, tiene_actividades, clase_id}
 */
function cpp_render_cuaderno_toolbar($args) {
    $modo = isset($args['modo']) && $args['modo'] === 'final' ? 'final' : 'evaluacion';
    $sort = isset($args['sort_order']) ? $args['sort_order'] : 'apellidos';
    $total = isset($args['total_pendientes']) ? intval($args['total_pendientes']) : 0;
    $tiene_actividades = !empty($args['tiene_actividades']);
    $clase_id = isset($args['clase_id']) ? intval($args['clase_id']) : 0;
    $sort_attr = ' data-sort="' . esc_attr($sort) . '"';

    ob_start();
    ?>
    <div class="cpp-a1-controls-container cpp-a1-toolbar">
        <?php if ($modo === 'evaluacion'): ?>
            <div class="cpp-a1-row cpp-a1-row-principal">
                <button type="button" class="cpp-a1-btn-primary" id="cpp-a1-add-activity-btn" data-tip="Crear una actividad nueva en esta evaluación"><?php echo cpp_toolbar_icono('mas'); ?><span>Actividad</span></button>
                <?php echo cpp_toolbar_pendientes($total, 'Ver las notas que faltan en esta evaluación'); ?>
            </div>
            <div class="cpp-a1-row cpp-a1-row-tools" role="toolbar" aria-label="Herramientas del cuaderno">
                <?php
                echo cpp_toolbar_boton('cpp-a1-take-attendance-btn', 'asistencia', 'Pasar lista');
                echo cpp_toolbar_boton('cpp-a1-direct-absence-btn', 'ausencia', 'Ausencia: pone ❌ en las notas seleccionadas', 'is-danger');
                echo cpp_toolbar_boton('cpp-a1-symbol-palette-btn', 'simbolo', 'Insertar un símbolo en la nota');
                if ($tiene_actividades) {
                    echo cpp_toolbar_boton('cpp-a1-huecos-btn', 'huecos', 'Huecos: resaltar las notas vacías', 'cpp-btn-huecos', ' aria-pressed="false"');
                }
                echo cpp_toolbar_boton('cpp-a1-sort-students-btn', 'ordenar', $sort === 'nombre' ? 'Ordenado por nombre (cambiar a apellidos)' : 'Ordenado por apellidos (cambiar a nombre)', '', $sort_attr);
                ?>
                <div class="cpp-a1-menu-wrap">
                    <button type="button" class="cpp-a1-tool" id="cpp-a1-menu-mas" data-tip="Más opciones" aria-label="Más opciones" aria-haspopup="menu" aria-expanded="false"><?php echo cpp_toolbar_icono('menu'); ?></button>
                    <div class="cpp-a1-menu" role="menu" aria-label="Herramientas del cuaderno" hidden>
                        <?php
                        echo cpp_toolbar_item_menu('#cpp-a1-take-attendance-btn', 'asistencia', 'Pasar lista', 'Marca asistencia, retrasos y faltas de hoy');
                        echo cpp_toolbar_item_menu('#cpp-a1-direct-absence-btn', 'ausencia', 'Ausencia', 'Pone ❌ en las notas seleccionadas y registra la falta');
                        echo cpp_toolbar_item_menu('#cpp-a1-symbol-palette-btn', 'simbolo', 'Insertar símbolo', 'Añade un símbolo a la nota seleccionada');
                        if ($tiene_actividades) {
                            echo cpp_toolbar_item_menu('#cpp-a1-huecos-btn', 'huecos', 'Huecos', 'Resalta las notas vacías y salta de una a otra');
                        }
                        echo cpp_toolbar_item_menu('#cpp-a1-sort-students-btn', 'ordenar', 'Ordenar alumnos', 'Alterna entre nombre y apellidos');
                        ?>
                        <div class="cpp-a1-menu-sep" role="separator"></div>
                        <button type="button" class="cpp-a1-menu-item cpp-a1-menu-check active" role="menuitemcheckbox" id="cpp-a1-pin-alumno-btn"><?php echo cpp_toolbar_icono('fijar'); ?><span><strong>Fijar columna de alumnos</strong><small>Los nombres no se mueven al desplazarte</small></span></button>
                        <button type="button" class="cpp-a1-menu-item" role="menuitem" id="cpp-a1-download-excel-btn"><?php echo cpp_toolbar_icono('excel'); ?><span><strong>Descargar Excel</strong><small>Exporta las notas de la clase</small></span></button>
                    </div>
                </div>
            </div>
        <?php else: ?>
            <div class="cpp-a1-row cpp-a1-row-principal">
                <?php echo cpp_toolbar_pendientes($total, 'Ver las notas que faltan en todas las evaluaciones'); ?>
            </div>
            <div class="cpp-a1-row cpp-a1-row-tools" role="toolbar" aria-label="Herramientas del cuaderno">
                <?php
                echo cpp_toolbar_boton('cpp-a1-take-attendance-btn', 'asistencia', 'Pasar lista');
                echo cpp_toolbar_boton('cpp-a1-sort-students-btn', 'ordenar', $sort === 'nombre' ? 'Ordenado por nombre (cambiar a apellidos)' : 'Ordenado por apellidos (cambiar a nombre)', '', $sort_attr);
                echo cpp_toolbar_boton('cpp-manage-final-grade-evals-btn', 'media', 'Elegir las evaluaciones que hacen media', '', ' data-clase-id="' . esc_attr($clase_id) . '"');
                echo cpp_toolbar_boton('cpp-a1-download-excel-btn', 'excel', 'Descargar Excel');
                ?>
            </div>
        <?php endif; ?>
    </div>
    <?php
    return ob_get_clean();
}
