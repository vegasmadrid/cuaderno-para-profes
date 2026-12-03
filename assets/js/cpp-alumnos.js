
// assets/js/cpp-alumnos.js
// --- REFACTORIZADO PARA GESTIÓN GLOBAL DE ALUMNOS ---

(function($) {
    'use strict';

    if (typeof cpp === 'undefined') {
        console.error("Error: 'cpp' no está definido.");
        return;
    }

    cpp.alumnos = {
        init: function() {
            this.activeTab = 'alumnos';
            this.bindEvents();
        },

        enter: function() {
            if (cpp.utils && typeof cpp.utils.showLoader === 'function') {
                cpp.utils.showLoader();
            }
            this.loadInitialAlumnosList();
            this.populateClassFilter();
        },

        exit: function() {
            $('#cpp-alumnos-search-results').empty();
            $('#cpp-alumnos-view-main').html(this.getInitialMainContentHtml());
            // Opcional: resetear el filtro al salir
            $('#cpp-alumnos-class-filter').empty().append('<option value="all">Todas mis clases</option>');
        },

        debounce: function(func, delay) {
            let timeout;
            return function(...args) {
                clearTimeout(timeout);
                timeout = setTimeout(() => func.apply(this, args), delay);
            };
        },

        bindEvents: function() {
            const $document = $(document);
            const debouncedSearch = this.debounce(this.handleSearch.bind(this), 300);

            $document.on('keyup', '#cpp-alumnos-search-input', debouncedSearch);
            $document.on('click', '.cpp-alumno-list-item', this.handleAlumnoClick.bind(this));
            $document.on('click', '#cpp-crear-nuevo-alumno-global-btn, #cpp-crear-nuevo-alumno-global-btn-top', this.handleNewAlumnoClick.bind(this));
            $document.on('submit', '#cpp-ficha-alumno-form', this.handleSaveAlumnoDetails.bind(this)); // Para nuevos alumnos
            $document.on('click', '#cpp-update-clases-btn', this.handleUpdateAlumnoClases.bind(this));
            $document.on('click', '#cpp-eliminar-alumno-global-btn', this.handleDeleteAlumno.bind(this));
            $document.on('change', '#cpp-alumnos-class-filter', this.handleSearch.bind(this));
            $document.on('click', '.cpp-toggle-visibility-btn', this.handleToggleVisibility.bind(this));

            // --- LISTENERS PARA EL EDITOR DE NOTAS ---
            $document.on('click', '.cpp-toolbar-btn', function(e) {
                e.preventDefault();
                const command = $(this).data('command');
                document.execCommand(command, false, null);
                $('#cpp-alumno-notas-editor').focus();
            });

            $document.on('change', '.cpp-toolbar-color-picker', function() {
                const command = $(this).data('command');
                const value = $(this).val();
                document.execCommand(command, false, value);
                $('#cpp-alumno-notas-editor').focus();
            });

            $document.on('change', '.cpp-toolbar-select', function() {
                const command = $(this).data('command');
                const value = $(this).val();
                document.execCommand(command, false, value);
                $('#cpp-alumno-notas-editor').focus();
            });

            $document.on('click', '#cpp-save-notas-btn', this.handleSaveNotas.bind(this));

            // Listeners para edición en el sitio
            $document.on('click', '#cpp-edit-alumno-btn', this.toggleEditMode.bind(this, true));
            $document.on('click', '#cpp-cancel-edit-btn', this.toggleEditMode.bind(this, false));
            $document.on('click', '#cpp-save-alumno-btn', this.handleSaveInline.bind(this));
            $document.on('click', '#cpp-alumno-foto-editable', this.handleChangeFoto.bind(this));
            $document.on('change', '#cpp-alumno-foto-input', this.handleUploadFoto.bind(this));
            $document.on('click', '#cpp-regenerate-avatar-btn', this.handleRegenerateAvatar.bind(this));

            // Handlers para el formulario de nuevo alumno
            $document.on('click', '#cpp-new-alumno-foto-preview', function() {
                $('#cpp-new-alumno-foto-input').click();
            });
            $document.on('change', '#cpp-new-alumno-foto-input', function(e) {
                if (e.target.files && e.target.files[0]) {
                    const reader = new FileReader();
                    reader.onload = function(event) {
                        $('#cpp-new-alumno-foto-preview').attr('src', event.target.result);
                    };
                    reader.readAsDataURL(e.target.files[0]);
                }
            });

            // Listeners para el acordeón y edición de notas
            $document.on('click', '.cpp-accordion-header', function(e) {
                e.preventDefault();
                const $header = $(this);
                const $content = $header.next('.cpp-accordion-content');

                $content.stop(true, true).slideToggle('fast');
                $header.toggleClass('active');
            });
            $document.on('click', '.cpp-ficha-pendiente-btn', function() {
                const $btn = $(this);
                const $claseItem = $(`.cpp-calificaciones-accordion > .cpp-accordion-item[data-clase-id="${$btn.data('clase-id')}"]`);
                const $evalContent = $claseItem.find(`.cpp-accordion-content[data-evaluacion-id="${$btn.data('evaluacion-id')}"]`);
                const $td = $evalContent.find(`.cpp-calificacion-editable[data-actividad-id="${$btn.data('actividad-id')}"]`);
                if (!$td.length) return;
                [$claseItem.children('.cpp-accordion-content'), $evalContent].forEach(($c) => {
                    if (!$c.is(':visible')) { $c.show(); $c.prev('.cpp-accordion-header').addClass('active'); }
                });
                const $tr = $td.closest('tr');
                $('.cpp-calificaciones-table tr.is-pendiente-resaltado').removeClass('is-pendiente-resaltado');
                $tr.addClass('is-pendiente-resaltado');
                $tr[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
                $td.find('span').trigger('click');
            });
            $document.on('click', '.cpp-calificacion-editable span', function() {
                const $span = $(this);
                const $td = $span.parent();
                if ($td.find('input').length > 0) return; // Ya está en modo edición

                const currentValue = $span.text().trim() === '-' ? '' : $span.text().trim();
                const $input = $('<input type="text">').val(currentValue).data('original-value', currentValue);
                $span.hide();
                $td.append($input);
                $input.focus().select();
            });

            $document.on('blur', '.cpp-calificacion-editable input', function() {
                const $input = $(this);
                const $td = $input.parent();
                const $span = $td.find('span');
                const newValue = $input.val().trim();
                const originalValue = $input.data('original-value') || '';
                const actividadId = $td.data('actividad-id');
                const alumnoId = $td.data('alumno-id');
                const evaluacionId = $td.closest('.cpp-accordion-content').data('evaluacion-id');

                $span.text(newValue === '' ? '-' : newValue).show();
                $input.remove();
                if (newValue === originalValue) {
                    return; // Sin cambios: no guardar (evita guardar "-" en una nota vacía)
                }

                // Guardar la nota
                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    data: {
                        action: 'cpp_guardar_calificacion_alumno',
                        nonce: cppFrontendData.nonce,
                        alumno_id: alumnoId,
                        actividad_id: actividadId,
                        nota: newValue,
                        evaluacion_id: evaluacionId
                    },
                    success: function(response) {
                        if (response.success) {
                            cpp.utils.showToast('Nota guardada');
                            if (newValue !== '') {
                                $td.removeClass('is-pendiente').find('span').removeAttr('title');
                                const $item = $(`.cpp-ficha-pendiente-btn[data-actividad-id="${actividadId}"]`).closest('li');
                                if ($item.length) {
                                    const $lista = $item.closest('.cpp-ficha-pendientes-lista');
                                    $item.remove();
                                    if (!$lista.children().length) { $lista.prev('.cpp-ficha-pendientes-grupo').remove(); $lista.remove(); }
                                    const quedan = $('.cpp-ficha-pendiente-btn').length;
                                    $('.cpp-ficha-pendientes-total').text(quedan).prop('hidden', quedan === 0);
                                    if (!quedan) {
                                        $('#cpp-ficha-pendientes').find('.cpp-pending-subtitle').replaceWith('<p class="cpp-ficha-pendientes-ok">No le falta ninguna nota.</p>');
                                    }
                                }
                            }
                        } else {
                            cpp.utils.showToast('Error al guardar', 'error');
                            $span.text(originalValue === '' ? '-' : originalValue); // Revertir
                        }
                    },
                    error: function() {
                        cpp.utils.showToast('Error de conexión', 'error');
                        $span.text(originalValue === '' ? '-' : originalValue); // Revertir
                    }
                });
            });

            $document.on('click', '#cpp-importar-alumnos-global-btn, #cpp-importar-alumnos-global-btn-top', function() {
                if (cpp.modals && cpp.modals.excel) {
                    cpp.modals.excel.openForGlobalImport();
                } else {
                    console.error("Error: Módulo de importación de Excel no encontrado.");
                }
            });
        },

        populateClassFilter: function() {
            const $select = $('#cpp-alumnos-class-filter');
            // Evitar recargar si ya tiene opciones
            if ($select.children().length > 1) {
                return;
            }

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_clases_for_filter',
                    nonce: cppFrontendData.nonce,
                },
                success: (response) => {
                    if (response.success && response.data.clases) {
                        response.data.clases.forEach(clase => {
                            $select.append($('<option>', {
                                value: clase.id,
                                text: clase.nombre
                            }));
                        });
                    }
                },
                error: () => {
                    console.error("Error al cargar el filtro de clases.");
                }
            });
        },

        loadInitialAlumnosList: function() {
            this.handleSearch();
        },

        handleSearch: function() {
            const searchTerm = $('#cpp-alumnos-search-input').val();
            const claseId = $('#cpp-alumnos-class-filter').val();
            const $resultsContainer = $('#cpp-alumnos-search-results');

            if (cpp.utils && typeof cpp.utils.showLoader === 'function') {
                cpp.utils.showLoader();
            }

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_search_alumnos',
                    nonce: cppFrontendData.nonce,
                    search_term: searchTerm,
                    clase_id: claseId
                },
                success: (response) => {
                    if (response.success) {
                        this.renderSearchResults(response.data.alumnos);
                    } else {
                        $resultsContainer.html(`<p class="cpp-error-message">${response.data.message}</p>`);
                    }
                },
                error: () => {
                    $resultsContainer.html('<p class="cpp-error-message">Error de conexión.</p>');
                },
                complete: () => {
                    if (cpp.utils && typeof cpp.utils.hideLoader === 'function') {
                        cpp.utils.hideLoader();
                    }
                }
            });
        },

        renderSearchResults: function(alumnos) {
            const $resultsContainer = $('#cpp-alumnos-search-results');
            $resultsContainer.empty();

            if (alumnos.length === 0) {
                $resultsContainer.html('<p class="cpp-empty-panel">No se encontraron alumnos.</p>');
                return;
            }

            const $ul = $('<ul>', { class: 'cpp-alumnos-list-ul' });
            alumnos.forEach(alumno => {
                const $li = $('<li>', { class: 'cpp-alumno-list-item', 'data-alumno-id': alumno.id })
                    .append(`<span class="cpp-alumno-list-nombre">${cpp.escapeHtml(alumno.nombre)} ${cpp.escapeHtml(alumno.apellidos)}</span>`);
                $ul.append($li);
            });
            $resultsContainer.append($ul);
        },

        handleAlumnoClick: function(e) {
            const $target = $(e.currentTarget);
            $('.cpp-alumno-list-item.active').removeClass('active');
            $target.addClass('active');
            const alumnoId = $target.data('alumno-id');
            this.displayAlumnoFicha(alumnoId);
        },

        handleNewAlumnoClick: function() {
            $('.cpp-alumno-list-item.active').removeClass('active');
            this.renderAlumnoFicha(null);
        },

        displayAlumnoFicha: function(alumnoId) {
            const $fichaContainer = $('#cpp-alumnos-view-main');
            if (cpp.utils && typeof cpp.utils.showLoader === 'function') {
                cpp.utils.showLoader();
            }

            if (!alumnoId) {
                this.renderAlumnoFicha(null);
                if (cpp.utils && typeof cpp.utils.hideLoader === 'function') {
                    cpp.utils.hideLoader();
                }
                return;
            }

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_alumno_ficha',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId
                },
                success: (response) => {
                    if (response.success) {
                        this.renderAlumnoFicha(response.data.ficha);
                    } else {
                        $fichaContainer.html(`<p class="cpp-error-message">${response.data.message}</p>`);
                    }
                },
                error: () => {
                    $fichaContainer.html('<p class="cpp-error-message">Error de conexión.</p>');
                },
                complete: () => {
                    if (cpp.utils && typeof cpp.utils.hideLoader === 'function') {
                        cpp.utils.hideLoader();
                    }
                }
            });
        },

        renderAlumnoFicha: function(data) {
            const isNew = data === null;
            const alumno = isNew ? {} : data.alumno;
            const $container = $('#cpp-alumnos-view-main');

            // Si es un nuevo alumno, mostramos el formulario tradicional
            if (isNew) {
                const defaultAvatar = `https://api.dicebear.com/8.x/avataaars/svg?seed=new-student`;
                const newAlumnoFormHtml = `
                    <div class="cpp-alumno-ficha-card">
                        <h2>Nuevo Alumno</h2>
                        <form id="cpp-ficha-alumno-form" class="cpp-modern-form">
                            <div class="cpp-alumno-ficha-header">
                                <div class="cpp-alumno-avatar-container">
                                    <img src="${defaultAvatar}" alt="Foto de nuevo alumno" class="cpp-alumno-avatar-large" id="cpp-new-alumno-foto-preview" title="Haz clic para cambiar la foto" style="cursor: pointer;">
                                    <input type="file" id="cpp-new-alumno-foto-input" style="display: none;" accept="image/*">
                                </div>
                                <div class="cpp-alumno-name-container editing">
                                    <input type="text" name="nombre" class="cpp-editable-field-input" placeholder="Nombre" required>
                                    <input type="text" name="apellidos" class="cpp-editable-field-input" placeholder="Apellidos" required>
                                </div>
                                <div id="cpp-edit-actions-container">
                                     <button type="submit" class="cpp-btn cpp-btn-primary"><span class="dashicons dashicons-saved"></span> Crear Alumno</button>
                                </div>
                            </div>
                            <input type="hidden" name="alumno_id" value="0">
                        </form>
                    </div>`;
                $container.html(newAlumnoFormHtml);
                return;
            }

            // --- Renderizado para un alumno existente ---

            const seed = alumno.id || encodeURIComponent(alumno.nombre) + '+' + encodeURIComponent(alumno.apellidos);
            const fotoUrl = alumno.foto || `https://api.dicebear.com/8.x/avataaars/svg?seed=${seed}`;

            let personalDataHtml = `
                <div class="cpp-alumno-ficha-header">
                    <div class="cpp-alumno-avatar-container">
                        <img src="${cpp.escapeHtml(fotoUrl)}" alt="Foto de ${cpp.escapeHtml(alumno.nombre)}" class="cpp-alumno-avatar-large" id="cpp-alumno-foto-editable" data-alumno-id="${alumno.id}" title="Haz clic para cambiar la foto">
                        <button type="button" id="cpp-regenerate-avatar-btn" class="cpp-btn-icon" title="Generar nuevo avatar aleatorio" data-alumno-id="${alumno.id}">
                            <span class="dashicons dashicons-update"></span>
                        </button>
                        <input type="file" id="cpp-alumno-foto-input" data-alumno-id="${alumno.id}" style="display: none;" accept="image/*">
                    </div>
                    <div class="cpp-alumno-name-container">
                        <h2 id="cpp-alumno-nombre-display" class="cpp-editable-field" data-field="nombre">${cpp.escapeHtml(alumno.nombre)}</h2>
                        <h2 id="cpp-alumno-apellidos-display" class="cpp-editable-field" data-field="apellidos">${cpp.escapeHtml(alumno.apellidos)}</h2>
                        <input type="hidden" id="cpp-alumno-foto-url-input" value="${cpp.escapeHtml(fotoUrl)}">
                    </div>
                    <button id="cpp-edit-alumno-btn" class="cpp-btn cpp-btn-icon" title="Editar Nombre/Apellidos"><span class="dashicons dashicons-edit"></span></button>
                    <div id="cpp-edit-actions-container" style="display: none;">
                         <button id="cpp-save-alumno-btn" class="cpp-btn cpp-btn-primary" data-alumno-id="${alumno.id}"><span class="dashicons dashicons-saved"></span> Guardar</button>
                         <button id="cpp-cancel-edit-btn" class="cpp-btn cpp-btn-secondary">Cancelar</button>
                    </div>
                </div>`;

            let clasesHtml = '';
            if (!isNew) {
                const checkboxes = data.todas_las_clases.map(clase => {
                    const isAssigned = data.clases_del_alumno_ids.includes(clase.id);
                    const isVisible = data.visibilidad_clases && data.visibilidad_clases[clase.id] !== false;
                    const eyeIcon = isAssigned ? `
                        <span class="cpp-toggle-visibility-btn dashicons ${isVisible ? 'dashicons-visibility' : 'dashicons-hidden'}"
                              data-clase-id="${clase.id}"
                              data-alumno-id="${alumno.id}"
                              data-visible="${isVisible}"
                              title="${isVisible ? 'Ocultar de esta clase' : 'Mostrar en esta clase'}">
                        </span>` : '';
                    return `
                        <div class="cpp-clase-checkbox-item">
                            <label>
                                <input type="checkbox" name="clases_ids[]" value="${clase.id}" ${isAssigned ? 'checked' : ''}>
                                ${cpp.escapeHtml(clase.nombre)}
                            </label>
                            ${eyeIcon}
                        </div>
                    `;
                }).join('');

                clasesHtml = `
                    <div class="cpp-ficha-section">
                        <h3>Asignar a Clases</h3>
                        <div class="cpp-clases-checkbox-container">${checkboxes}</div>
                        <div class="cpp-form-actions">
                            <button type="button" id="cpp-update-clases-btn" class="cpp-btn" data-alumno-id="${alumno.id}">Actualizar Clases</button>
                        </div>
                    </div>`;
            }

            let visualDataHtml = `
                <div id="cpp-alumno-visual-data" class="cpp-ficha-section">
                    <!-- Los rankings y gráficos se insertarán aquí -->
                </div>`;

            // Notas pendientes: actividades sin nada escrito cuya fecha no es futura.
            const hoy = (!isNew && data.hoy) ? data.hoy : '';
            const esPendiente = (act) => {
                const vacia = act.calificacion === null || act.calificacion === undefined || String(act.calificacion).trim() === '';
                const fecha = act.fecha_actividad ? String(act.fecha_actividad).substring(0, 10) : '';
                return vacia && !(hoy && fecha && fecha > hoy);
            };
            let pendientesHtml = '';
            if (!isNew && data.calificaciones_agrupadas.length > 0) {
                let total = 0;
                let grupos = '';
                data.calificaciones_agrupadas.forEach(clase => {
                    let items = '';
                    clase.evaluaciones.forEach(evaluacion => {
                        evaluacion.actividades.filter(esPendiente).forEach(act => {
                            total++;
                            const fecha = act.fecha_actividad ? new Date(String(act.fecha_actividad).substring(0, 10) + 'T00:00:00').toLocaleDateString('es-ES') : 'Sin fecha';
                            items += `<li><button type="button" class="cpp-ficha-pendiente-btn" data-clase-id="${clase.clase_id}" data-evaluacion-id="${evaluacion.evaluacion_id}" data-actividad-id="${act.id}">
                                <span>${cpp.escapeHtml(act.nombre_actividad)}</span>
                                <small>${cpp.escapeHtml(evaluacion.evaluacion_nombre)} · ${fecha}</small>
                            </button></li>`;
                        });
                    });
                    if (items) {
                        grupos += `<h4 class="cpp-ficha-pendientes-grupo">${cpp.escapeHtml(clase.clase_nombre)}</h4><ul class="cpp-ficha-pendientes-lista">${items}</ul>`;
                    }
                });
                pendientesHtml = `<div class="cpp-ficha-section cpp-ficha-pendientes" id="cpp-ficha-pendientes">
                    <h3>Notas pendientes <span class="cpp-pending-count-badge cpp-ficha-pendientes-total"${total ? '' : ' hidden'}>${total}</span></h3>
                    ${total
                        ? `<p class="cpp-pending-subtitle">Pulsa una actividad para escribir la nota. Las actividades con fecha futura no aparecen.</p>${grupos}`
                        : '<p class="cpp-ficha-pendientes-ok">No le falta ninguna nota.</p>'}
                </div>`;
            }

            let calificacionesHtml = '';
            if (!isNew && data.calificaciones_agrupadas.length > 0) {
                calificacionesHtml = '<div class="cpp-ficha-section"><h3>Calificaciones</h3><div class="cpp-calificaciones-accordion">';

                data.calificaciones_agrupadas.forEach(clase => {
                    const notaFinalClase = clase.nota_final_clase && clase.nota_final_clase.nota !== undefined ?
                        `<span class="nota-final-pill">${parseFloat(clase.nota_final_clase.nota).toFixed(2)}%</span>` : '';

                    calificacionesHtml += `<div class="cpp-accordion-item" data-clase-id="${clase.clase_id}">
                        <button class="cpp-accordion-header">${cpp.escapeHtml(clase.clase_nombre)} ${notaFinalClase}</button>
                        <div class="cpp-accordion-content">`;

                    clase.evaluaciones.forEach(evaluacion => {
                        const notaFinalEval = evaluacion.nota_final.nota_display ? evaluacion.nota_final.nota_display : (evaluacion.nota_final.nota !== null ? parseFloat(evaluacion.nota_final.nota).toFixed(2) : "0");
                        const notaFinal = evaluacion.nota_final.is_incomplete ?
                            `${notaFinalEval} <span title="La nota no está sobre el 100% de las actividades">⚠️</span>` :
                            `${notaFinalEval}`;

                        calificacionesHtml += `<div class="cpp-accordion-item">
                            <button class="cpp-accordion-header sub-header">${cpp.escapeHtml(evaluacion.evaluacion_nombre)} <span class="nota-final-pill">${notaFinal}</span></button>
                            <div class="cpp-accordion-content" data-evaluacion-id="${evaluacion.evaluacion_id}">
                                <table class="cpp-calificaciones-table">
                                    <tbody>`;

                        if (evaluacion.actividades.length > 0) {
                            evaluacion.actividades.forEach(actividad => {
                                const calificacion = actividad.calificacion || '-';
                                const colorCategoria = actividad.categoria_color || 'transparent';
                                const pendiente = esPendiente(actividad);
                                calificacionesHtml += `<tr style="background-color: ${colorCategoria};">
                                    <td>${cpp.escapeHtml(actividad.nombre_actividad)}</td>
                                    <td class="cpp-calificacion-editable${pendiente ? ' is-pendiente' : ''}" data-actividad-id="${actividad.id}" data-alumno-id="${alumno.id}">
                                        <span${pendiente ? ' title="Nota pendiente"' : ''}>${cpp.escapeHtml(calificacion)}</span>
                                    </td>
                                </tr>`;
                            });
                        } else {
                            calificacionesHtml += '<tr><td colspan="2">No hay actividades.</td></tr>';
                        }

                        calificacionesHtml += `</tbody></table></div></div>`;
                    });

                    calificacionesHtml += `</div></div>`;
                });

                calificacionesHtml += '</div></div>';
            }

            const notasHtml = `
                <div class="cpp-ficha-section cpp-notas-section">
                    <h3>Notas sobre el alumno</h3>
                    <div class="cpp-notas-editor-container">
                        <div class="cpp-notas-toolbar">
                            <button type="button" class="cpp-toolbar-btn" data-command="bold" title="Negrita"><span class="dashicons dashicons-editor-bold"></span></button>
                            <button type="button" class="cpp-toolbar-btn" data-command="italic" title="Cursiva"><span class="dashicons dashicons-editor-italic"></span></button>
                            <button type="button" class="cpp-toolbar-btn" data-command="underline" title="Subrayado"><span class="dashicons dashicons-editor-underline"></span></button>
                            <div class="cpp-toolbar-separator"></div>
                            <select class="cpp-toolbar-select" data-command="fontSize" title="Tamaño de fuente">
                                <option value="1">Muy pequeño</option>
                                <option value="2">Pequeño</option>
                                <option value="3" selected>Normal</option>
                                <option value="4">Grande</option>
                                <option value="5">Muy grande</option>
                                <option value="6">Extra grande</option>
                                <option value="7">Gigante</option>
                            </select>
                            <div class="cpp-toolbar-separator"></div>
                            <div class="cpp-toolbar-color-group">
                                <span class="dashicons dashicons-editor-textcolor"></span>
                                <input type="color" class="cpp-toolbar-color-picker" data-command="foreColor" title="Color de fuente" value="#000000">
                            </div>
                            <div class="cpp-toolbar-color-group">
                                <span class="dashicons dashicons-admin-appearance"></span>
                                <input type="color" class="cpp-toolbar-color-picker" data-command="hiliteColor" title="Color de fondo" value="#ffffff">
                            </div>
                        </div>
                        <div id="cpp-alumno-notas-editor" class="cpp-notas-editor" contenteditable="true" data-alumno-id="${alumno.id}">${alumno.notas || ''}</div>
                    </div>
                    <div class="cpp-notas-actions">
                        <button type="button" id="cpp-save-notas-btn" class="cpp-btn cpp-btn-primary" data-alumno-id="${alumno.id}">
                            <span class="dashicons dashicons-saved"></span> Guardar Notas
                        </button>
                    </div>
                </div>
            `;

            const footerHtml = `
                <div class="cpp-ficha-footer">
                    <button type="button" id="cpp-eliminar-alumno-global-btn" class="cpp-btn cpp-btn-danger" data-alumno-id="${alumno.id}">
                        <span class="dashicons dashicons-trash"></span> Eliminar Alumno Permanentemente
                    </button>
                </div>
            `;

            let asistenciaGlobalHtml = '';
            if (!isNew && data.resumen_asistencia_global) {
                const ra = data.resumen_asistencia_global;
                asistenciaGlobalHtml = `
                    <div class="cpp-ficha-section">
                        <h3>Resumen Global de Asistencia</h3>
                        <div class="cpp-ficha-stats-grid">
                            <div class="stat-item"><span class="stat-icon">❌</span><div><strong>${ra.stats.ausente || 0}</strong><br>Ausente</div></div>
                            <div class="stat-item"><span class="stat-icon">🕒</span><div><strong>${ra.stats.retraso || 0}</strong><br>Retraso</div></div>
                            <div class="stat-item"><span class="stat-icon">📄</span><div><strong>${ra.stats.justificado || 0}</strong><br>Justificado</div></div>
                        </div>
                        <div class="cpp-accordion-item cpp-asistencia-historial-accordion">
                            <button class="cpp-accordion-header">Ver Historial Completo</button>
                            <div class="cpp-accordion-content">
                                <div class="cpp-ficha-asistencia-lista">
                                    <ul class="cpp-asistencia-global-list">`;

                if (ra.historial.length > 0) {
                    ra.historial.forEach(entry => {
                        const fechaFormateada = new Date(entry.fecha + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

                        asistenciaGlobalHtml += `<li class="cpp-asistencia-fecha-grupo">
                            <div class="cpp-asistencia-fecha-header">${fechaFormateada}</div>
                            <ul class="cpp-asistencia-items-inner-list">`;

                        entry.incidencias.forEach(inc => {
                            asistenciaGlobalHtml += `
                                <li class="cpp-asistencia-fila-item">
                                    <div class="cpp-asistencia-info-principal">
                                        <span class="cpp-asistencia-estado-item cpp-estado-${inc.estado}">${inc.estado}</span>
                                        <span class="cpp-asistencia-clase-nombre">${cpp.escapeHtml(inc.clase_nombre)}</span>
                                    </div>
                                    ${inc.observaciones ? `<div class="cpp-asistencia-observacion-container"><span class="cpp-asistencia-observacion-item">${$('<div>').text(inc.observaciones).html()}</span></div>` : ''}
                                </li>`;
                        });

                        asistenciaGlobalHtml += `</ul></li>`;
                    });
                } else {
                    asistenciaGlobalHtml += '<li class="cpp-asistencia-lista-vacia">No hay incidencias registradas.</li>';
                }

                asistenciaGlobalHtml += `
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>`;
            }

            const finalHtml = `
                <div class="cpp-alumno-ficha-card">
                    ${personalDataHtml}
                    ${clasesHtml}
                    ${visualDataHtml}
                    ${pendientesHtml}
                    ${calificacionesHtml}
                    ${asistenciaGlobalHtml}
                    ${notasHtml}
                    ${footerHtml}
                </div>`;

            $container.html(finalHtml);

            if (!isNew) {
                const mapNombreClaseAId = data.todas_las_clases.reduce((acc, clase) => {
                    acc[clase.nombre] = clase.id;
                    return acc;
                }, {});
                const idsWithGrades = data.calificaciones_agrupadas
                    .map(claseData => mapNombreClaseAId[claseData.clase_nombre])
                    .filter(id => id !== undefined);

                $('#cpp-update-clases-btn').data({
                    'initial-ids': data.clases_del_alumno_ids,
                    'ids-with-grades': idsWithGrades
                });

                this.renderRankingWidgets(alumno.id, data.clases_del_alumno_ids, data.todas_las_clases);
                this.renderEvolutionCharts(alumno.id, data.clases_del_alumno_ids, data.todas_las_clases);
            }
        },

        renderEvolutionCharts: function(alumnoId, clasesDelAlumnoIds, todasLasClases) {
            this.charts = this.charts || {};
            const $container = $('#cpp-alumno-visual-data');
            $container.append('<h3 style="margin-top: 30px;">Evolución de Calificaciones</h3>');

            const clasesMap = todasLasClases.reduce((acc, clase) => {
                acc[clase.id] = clase.nombre;
                return acc;
            }, {});

            // Función para calcular la media móvil
            const calculateMovingAverage = (data, windowSize) => {
                if (data.length < windowSize) {
                    return data.map(() => null); // No se puede calcular si hay menos puntos que la ventana
                }
                const movingAverages = [];
                for (let i = 0; i < data.length; i++) {
                    if (i < windowSize - 1) {
                        movingAverages.push(null); // Rellenar los primeros puntos
                    } else {
                        const window = data.slice(i - windowSize + 1, i + 1);
                        const sum = window.reduce((acc, val) => acc + val, 0);
                        movingAverages.push(sum / windowSize);
                    }
                }
                return movingAverages;
            };

            clasesDelAlumnoIds.forEach(claseId => {
                const claseNombre = clasesMap[claseId] || 'Clase desconocida';
                const $chartWidget = $(`
                    <div class="cpp-chart-widget">
                        <strong>${cpp.escapeHtml(claseNombre)}</strong>
                        <div class="cpp-chart-container">
                            <canvas id="chart-clase-${claseId}"></canvas>
                        </div>
                    </div>
                `);
                $container.append($chartWidget);

                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: {
                        action: 'cpp_get_alumno_calificaciones_evolucion',
                        nonce: cppFrontendData.nonce,
                        alumno_id: alumnoId,
                        clase_id: claseId
                    },
                    success: (response) => {
                        if (response.success && response.data.length > 1) { // Necesitamos al menos 2 puntos
                            const labels = response.data.map(d => new Date(d.fecha).toLocaleDateString());
                            const dataPoints = response.data.map(d => d.nota);
                            const movingAverage = calculateMovingAverage(dataPoints, 3); // Ventana de 3 puntos

                            const ctx = document.getElementById(`chart-clase-${claseId}`).getContext('2d');
                            if (this.charts && this.charts[claseId]) {
                                this.charts[claseId].destroy();
                            }
                            this.charts[claseId] = new Chart(ctx, {
                                type: 'line',
                                data: {
                                    labels: labels,
                                    datasets: [{
                                        label: 'Calificación (0-100)',
                                        data: dataPoints,
                                        borderColor: 'rgba(0, 123, 255, 0.2)', // Puntos originales más tenues
                                        backgroundColor: 'rgba(0, 123, 255, 0.05)',
                                        fill: false,
                                        pointRadius: 4,
                                        pointBackgroundColor: 'rgba(0, 123, 255, 0.5)'
                                    }, {
                                        label: 'Tendencia (Media Móvil)',
                                        data: movingAverage,
                                        borderColor: '#007bff', // Línea de tendencia más prominente
                                        backgroundColor: 'rgba(0, 123, 255, 0.1)',
                                        fill: true,
                                        tension: 0.4, // Suavizar la curva de la media móvil
                                        pointRadius: 0 // No mostrar puntos en la línea de tendencia
                                    }]
                                },
                                options: {
                                    responsive: true,
                                    maintainAspectRatio: false,
                                    scales: {
                                        y: {
                                            beginAtZero: true,
                                            suggestedMax: 100
                                        }
                                    },
                                    plugins: {
                                        legend: {
                                            display: true,
                                            position: 'bottom'
                                        },
                                        tooltip: {
                                            callbacks: {
                                                // Mostrar la calificación original en el tooltip
                                                label: function(context) {
                                                    if (context.datasetIndex === 0) { // Solo para el dataset original
                                                        let label = context.dataset.label || '';
                                                        if (label) {
                                                            label += ': ';
                                                        }
                                                        if (context.parsed.y !== null) {
                                                            label += context.parsed.y.toFixed(2);
                                                        }
                                                        return label;
                                                    }
                                                    return null; // Ocultar tooltip para la media móvil
                                                }
                                            }
                                        }
                                    }
                                }
                            });
                        } else {
                             $(`#chart-clase-${claseId}`).closest('.cpp-chart-container').html('<p class="cpp-empty-panel-small">No hay suficientes datos para mostrar un gráfico de tendencia.</p>');
                        }
                    },
                    error: () => {
                        $(`#chart-clase-${claseId}`).closest('.cpp-chart-container').html('<p class="cpp-error-message">Error al cargar el gráfico.</p>');
                    }
                });
            });
        },

        renderRankingWidgets: function(alumnoId, clasesDelAlumnoIds, todasLasClases) {
            const $container = $('#cpp-alumno-visual-data');
            $container.html('<h3>Posición con respecto al grupo</h3>');

            this.charts = this.charts || {}; // Almacenar instancias de gráficos
            // Limpiar gráficos anteriores
            Object.values(this.charts).forEach(chart => chart.destroy());
            this.charts = {};

            const clasesMap = todasLasClases.reduce((acc, clase) => {
                acc[clase.id] = clase.nombre;
                return acc;
            }, {});

            if (clasesDelAlumnoIds.length === 0) {
                $container.append('<p>Este alumno no está asignado a ninguna clase.</p>');
                return;
            }

            clasesDelAlumnoIds.forEach(claseId => {
                const claseNombre = clasesMap[claseId] || 'Clase desconocida';
                const $rankingWidget = $(`
                    <div class="cpp-ranking-widget">
                        <div class="cpp-ranking-header">
                            <strong>${cpp.escapeHtml(claseNombre)}</strong>
                            <span id="ranking-text-${claseId}">Cargando...</span>
                        </div>
                        <div class="cpp-ranking-bar-container">
                            <div class="cpp-ranking-bar">
                                <div class="cpp-ranking-dot" id="ranking-dot-${claseId}" style="left: 50%;"></div>
                            </div>
                        </div>
                    </div>
                `);
                $container.append($rankingWidget);

                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: {
                        action: 'cpp_get_alumno_ranking_in_clase',
                        nonce: cppFrontendData.nonce,
                        alumno_id: alumnoId,
                        clase_id: claseId
                    },
                    success: (response) => {
                        if (response.success) {
                            const ranking = response.data.ranking;
                            const total = response.data.total_alumnos;
                            const percentage = total > 1 ? ((total - ranking) / (total - 1)) * 100 : 50;

                            $(`#ranking-text-${claseId}`).text(`Posición: ${ranking} de ${total}`);
                            $(`#ranking-dot-${claseId}`).css('left', `${percentage}%`);
                        } else {
                             $(`#ranking-text-${claseId}`).text('No disponible');
                        }
                    },
                    error: () => {
                        $(`#ranking-text-${claseId}`).text('Error');
                    }
                });
            });
        },

        handleSaveAlumnoDetails: function(e) {
            e.preventDefault();
            const $form = $(e.currentTarget);
            const data = $form.serializeArray().reduce((obj, item) => {
                obj[item.name] = item.value;
                return obj;
            }, {});
            data.action = 'cpp_save_alumno_details';
            data.nonce = cppFrontendData.nonce;

            cpp.utils.showSpinner();
            const self = this;

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: data,
                success: (response) => {
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                        const newAlumnoId = response.data.alumno.id;
                        const fileInput = document.getElementById('cpp-new-alumno-foto-input');

                        if (fileInput && fileInput.files.length > 0) {
                            const file = fileInput.files[0];
                            self.uploadFotoForAlumno(newAlumnoId, file).then(() => {
                                cpp.utils.hideSpinner();
                                self.handleSearch();
                                self.displayAlumnoFicha(newAlumnoId);
                            }).catch(errorMsg => {
                                cpp.utils.hideSpinner();
                                cpp.utils.showToast(errorMsg, 'error'); // Muestra el error de la subida de foto
                                self.handleSearch();
                                self.displayAlumnoFicha(newAlumnoId);
                            });
                        } else {
                            cpp.utils.hideSpinner();
                            self.handleSearch();
                            self.displayAlumnoFicha(newAlumnoId);
                        }
                    } else {
                        cpp.utils.hideSpinner();
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        handleUpdateAlumnoClases: function(e) {
            const $button = $(e.currentTarget);
            const alumnoId = $button.data('alumno-id');
            const initialIds = $button.data('initial-ids') || [];
            const idsWithGrades = $button.data('ids-with-grades') || [];
            const newClasesIds = $('input[name="clases_ids[]"]:checked').map(function() {
                return parseInt($(this).val(), 10);
            }).get();
            const unselectedIds = initialIds.filter(id => !newClasesIds.includes(id));
            const unselectedWithGrades = unselectedIds.filter(id => idsWithGrades.includes(id));

            if (unselectedWithGrades.length > 0) {
                if (!confirm('ADVERTENCIA:\n\nEstás a punto de desasignar al alumno de clases donde ya tiene calificaciones. Si guardas, esas notas se eliminarán PERMANENTEMENTE.\n\n¿Continuar?')) {
                    return;
                }
            }

            cpp.utils.showSpinner();
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_update_alumno_clases',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId,
                    clases_ids: newClasesIds
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                        this.handleSearch();
                        this.displayAlumnoFicha(alumnoId);
                        $(document).trigger('cpp:forceGradebookReload');
                    } else {
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        handleSaveNotas: function(e) {
            const $btn = $(e.currentTarget);
            const alumnoId = $btn.data('alumno-id');
            const $editor = $('#cpp-alumno-notas-editor');
            const notas = $editor.html();

            cpp.utils.showSpinner();
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_save_alumno_notas',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId,
                    notas: notas
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                    } else {
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        handleDeleteAlumno: function(e) {
            const alumnoId = $(e.currentTarget).data('alumno-id');
            if (!confirm('¿Seguro que quieres eliminar este alumno PERMANENTEMENTE? Se borrarán todos sus datos y notas en TODAS las clases.')) {
                return;
            }

            cpp.utils.showSpinner();
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_delete_alumno_globally',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                        this.handleSearch();
                        $('#cpp-alumnos-view-main').html(this.getInitialMainContentHtml());

                        $(document).trigger('cpp:forceGradebookReload');
                    } else {
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        getInitialMainContentHtml: function() {
            return `
                <div class="cpp-empty-panel">
                    <span class="dashicons dashicons-groups"></span>
                    <h2>Gestión Global de Alumnos</h2>
                    <p>Selecciona un alumno de la lista para ver su ficha, editar sus datos y asignarlo a tus clases.</p>
                    <p>O pulsa <strong>"Nuevo Alumno"</strong> para empezar.</p>
                </div>`;
        },

        toggleEditMode: function(enable) {
            const $container = $('#cpp-alumnos-view-main');
            const $nameContainer = $container.find('.cpp-alumno-name-container');
            if (enable) {
                // Entrar en modo edición
                $nameContainer.addClass('editing');
                $container.find('.cpp-editable-field').each(function() {
                    const $h2 = $(this);
                    const currentValue = $h2.text();
                    const fieldName = $h2.data('field');
                    const $input = $(`<input type="text" class="cpp-editable-field-input" data-field="${fieldName}" value="${currentValue}">`);
                    $input.data('original-value', currentValue); // Guardar valor original
                    $h2.after($input);
                    $h2.hide();
                });
                $container.find('#cpp-edit-alumno-btn').hide();
                $container.find('#cpp-edit-actions-container').show();
            } else {
                // Salir del modo edición (Cancelar)
                $nameContainer.removeClass('editing');
                $container.find('.cpp-editable-field-input').each(function() {
                    const $input = $(this);
                    const originalValue = $input.data('original-value');
                    const fieldName = $input.data('field');
                    $container.find(`#cpp-alumno-${fieldName}-display`).text(originalValue).show(); // Restaurar texto original
                    $input.remove();
                });
                $container.find('.cpp-editable-field').show();
                $container.find('#cpp-edit-alumno-btn').show();
                $container.find('#cpp-edit-actions-container').hide();
            }
        },

        handleSaveInline: function(e) {
            const $container = $('#cpp-alumnos-view-main');
            const $button = $(e.currentTarget);
            const alumnoId = $button.data('alumno-id');

            const newData = {
                nombre: $container.find('.cpp-editable-field-input[data-field="nombre"]').val(),
                apellidos: $container.find('.cpp-editable-field-input[data-field="apellidos"]').val(),
                foto: $container.find('#cpp-alumno-foto-url-input').val(),
            };

            cpp.utils.showSpinner();
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_save_alumno_details',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId,
                    ...newData
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                        // Actualizar UI sin recargar todo
                        this.handleSearch(); // Actualizar la lista de la izquierda
                        this.displayAlumnoFicha(alumnoId); // Recargar la ficha para reflejar cambios

                        $(document).trigger('cpp:forceGradebookReload');
                    } else {
                        cpp.utils.showToast(response.data.message || 'Error al actualizar el avatar', 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        handleChangeFoto: function(e) {
            // Simula un clic en el input de archivo oculto
            $('#cpp-alumno-foto-input').click();
        },

        handleUploadFoto: function(e) {
            const fileInput = e.currentTarget;
            if (fileInput.files.length === 0) return;

            const alumnoId = $(fileInput).data('alumno-id');
            const file = fileInput.files[0];

            cpp.utils.showSpinner();

            this.uploadFotoForAlumno(alumnoId, file)
                .then(newFotoUrl => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Foto actualizada.');
                    $('#cpp-alumno-foto-editable').attr('src', newFotoUrl);
                    $('#cpp-alumno-foto-url-input').val(newFotoUrl);
                })
                .catch(errorMsg => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast(errorMsg, 'error');
                });
        },

        uploadFotoForAlumno: function(alumnoId, file) {
            return new Promise((resolve, reject) => {
                const formData = new FormData();
                formData.append('action', 'cpp_upload_alumno_foto');
                formData.append('nonce', cppFrontendData.nonce);
                formData.append('alumno_id', alumnoId);
                formData.append('foto', file);

                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    data: formData,
                    processData: false,
                    contentType: false,
                    dataType: 'json',
                    success: (response) => {
                        if (response.success) {
                            resolve(response.data.new_foto_url);
                        } else {
                            reject(`Error: ${response.data.message}`);
                        }
                    },
                    error: () => {
                        reject('Error de conexión al subir la foto.');
                    }
                });
            });
        },

        handleRegenerateAvatar: function(e) {
            const alumnoId = $(e.currentTarget).data('alumno-id');
            if (!alumnoId) return;

            // Generar un seed aleatorio para asegurar un avatar diferente
            const randomSeed = Math.random().toString(36).substring(2, 15);
            const newFotoUrl = `https://api.dicebear.com/8.x/avataaars/svg?seed=${randomSeed}`;

            cpp.utils.showSpinner();

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_update_alumno_avatar',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId,
                    foto_url: newFotoUrl
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast('Avatar actualizado.');
                        // Actualizar la imagen en la UI y el campo oculto
                        $('#cpp-alumno-foto-editable').attr('src', newFotoUrl);
                        $('#cpp-alumno-foto-url-input').val(newFotoUrl);

                        $(document).trigger('cpp:forceGradebookReload');
                    } else {
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },

        handleToggleVisibility: function(e) {
            const $btn = $(e.currentTarget);
            const alumnoId = $btn.data('alumno-id');
            const claseId = $btn.data('clase-id');
            const currentVisible = $btn.data('visible');
            const nextVisible = !currentVisible;

            cpp.utils.showSpinner();
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_toggle_alumno_visibility',
                    nonce: cppFrontendData.nonce,
                    alumno_id: alumnoId,
                    clase_id: claseId,
                    visible: nextVisible
                },
                success: (response) => {
                    cpp.utils.hideSpinner();
                    if (response.success) {
                        cpp.utils.showToast(response.data.message);
                        $btn.data('visible', nextVisible);
                        if (nextVisible) {
                            $btn.removeClass('dashicons-hidden').addClass('dashicons-visibility');
                            $btn.attr('title', 'Ocultar de esta clase');
                        } else {
                            $btn.removeClass('dashicons-visibility').addClass('dashicons-hidden');
                            $btn.attr('title', 'Mostrar en esta clase');
                        }

                        $(document).trigger('cpp:forceGradebookReload');
                    } else {
                        cpp.utils.showToast(response.data.message, 'error');
                    }
                },
                error: () => {
                    cpp.utils.hideSpinner();
                    cpp.utils.showToast('Error de conexión.', 'error');
                }
            });
        },
    };

})(jQuery);
