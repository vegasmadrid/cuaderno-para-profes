// assets/js/cpp-cuaderno.js (VERSIÓN LIMPIA)

(function($) {
    'use strict';
    // UNIQUE_REVISION_ID: 202602021230
    console.log("%c[CPP] Cuaderno Module v2.5.2 Active (Atomic Strategy - Rev D)", "color: #cd18be; font-weight: bold; font-size: 14px;");

    if (typeof cpp === 'undefined') {
        console.error("Error: El objeto 'cpp' (de cpp-core.js) no está definido. El módulo cpp-cuaderno.js no puede inicializarse.");
        return;
    }
    
    cpp.cuaderno = {
        isSortingLocked: false, // Flag global para evitar doble disparo por reemplazo de DOM
        isDirty: false, // Flag to indicate if gradebook content needs reload
        localStorageKey_lastEval: 'cpp_last_opened_eval_clase_',
        currentCalculoNota: 'total',
        isDraggingSelection: false,
        selectionStartCellInput: null,
        currentSelectedInputs: [],
        finalGradeSortState: 'none', // none, desc, asc
        failedStudentsHighlighted: false,
        notaAprobado: 50, // Default, se actualiza al cargar la clase
        programadorInicializado: false,
        lastActiveTab: 'cuaderno',

        // --- Propiedades para la paleta de símbolos ---
        availableSymbols: ['👍', '✅', '🏃‍♂️', '⌛', '❤️', '📝', '❓', '⭐', '❌'],
        symbolLegends: {}, // Se cargará desde localStorage
        localStorageKey_symbolLegends: 'cpp_symbol_legends_user_',
        lastFocusedCell: null,

        openSymbolPalette: function() {
            const self = this;

            if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
                cpp.utils.showSpinner();
            }

            // Cargar leyendas desde el servidor para asegurar sincronización
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_symbol_legends',
                    nonce: cppFrontendData.nonce
                },
                success: function(response) {
                    if (response.success && response.data.legends) {
                        self.symbolLegends = response.data.legends;
                    }

                    const $listContainer = $('#cpp-symbol-list-container');
                    $listContainer.empty();

                    self.availableSymbols.forEach(symbol => {
                        const legendText = self.symbolLegends[symbol] || '';

                        const row = $('<div class="cpp-symbol-row"></div>');

                        const symbolItem = $('<div class="cpp-symbol-item"></div>').text(symbol).data('symbol', symbol);
                        const legendInput = $(`<input type="text" class="cpp-legend-input" data-symbol="${symbol}" value="${legendText}" placeholder="Significado...">`);

                        row.append(symbolItem);
                        row.append(legendInput);

                        $listContainer.append(row);
                    });

                    // Mostrar el modal
                    $('#cpp-modal-symbol-palette').css('display', 'flex');
                },
                error: function() {
                    cpp.utils.showToast('Error al cargar las leyendas.', 'error');
                },
                complete: function() {
                    if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                        cpp.utils.hideSpinner();
                    }
                }
            });
        },

        openPendingGradesModal: function() {
            const self = this;
            const $modal = $('#cpp-modal-pending-grades');
            const $container = $('#cpp-pending-grades-container');
            const $backBtn = $('#cpp-pending-back-btn');
            const $title = $('#cpp-modal-pending-grades-titulo');

            $container.html('<p class="cpp-cuaderno-cargando">Buscando huecos vacíos...</p>');
            $backBtn.hide();
            $title.text('Notas Pendientes');
            $modal.css('display', 'flex');

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_pending_grades',
                    nonce: cppFrontendData.nonce,
                    clase_id: cpp.currentClaseIdCuaderno,
                    evaluacion_id: cpp.currentEvaluacionId
                },
                success: function(response) {
                    if (response.success && response.data.students) {
                        self.renderPendingStudentsList(response.data.students);
                    } else {
                        $container.html('<p class="cpp-error-message">Error al cargar datos.</p>');
                    }
                },
                error: function() {
                    $container.html('<p class="cpp-error-message">Error de conexión.</p>');
                }
            });
        },

        renderPendingStudentsList: function(students) {
            const self = this;
            const $container = $('#cpp-pending-grades-container');
            const $backBtn = $('#cpp-pending-back-btn');
            const $title = $('#cpp-modal-pending-grades-titulo');

            $backBtn.hide();
            $title.text('Notas Pendientes');

            if (students.length === 0) {
                $container.html('<div class="cpp-pending-empty"><span class="dashicons dashicons-smiley" style="font-size:48px; width:48px; height:48px; color:#34a853;"></span><p>¡Buen trabajo! No hay notas pendientes en esta evaluación.</p></div>');
                return;
            }

            let html = '<ul class="cpp-pending-students-list">';
            students.forEach(student => {
                html += `
                    <li class="cpp-pending-student-item" data-student-id="${student.id}">
                        <div class="cpp-pending-student-info">
                            <img src="${student.avatar}" class="cpp-pending-student-avatar">
                            <span class="cpp-pending-student-name">${student.apellidos}, ${student.nombre}</span>
                        </div>
                        <span class="cpp-pending-count-badge">${student.pending_count}</span>
                    </li>
                `;
            });
            html += '</ul>';

            $container.html(html);

            $container.find('.cpp-pending-student-item').on('click', function() {
                const studentId = $(this).data('student-id');
                const student = students.find(s => s.id == studentId);
                self.renderStudentPendingActivities(student);
            });
        },

        renderStudentPendingActivities: function(student) {
            const self = this;
            const $container = $('#cpp-pending-grades-container');
            const $backBtn = $('#cpp-pending-back-btn');
            const $title = $('#cpp-modal-pending-grades-titulo');

            $backBtn.show().off('click').on('click', function() {
                // We could re-fetch or just go back. Let's re-fetch to have fresh counts.
                self.openPendingGradesModal();
            });

            $title.text(`${student.nombre} ${student.apellidos}`);

            let html = '<div class="cpp-pending-activities-wrapper">';
            html += `
                <div class="cpp-pending-student-header">
                    <div class="cpp-pending-student-header-left">
                        <p class="cpp-pending-subtitle">Rellena las notas que faltan:</p>
                        <button class="cpp-btn-icon" id="cpp-pending-direct-absence-btn" title="Ausencia Directa (Poner X y falta en asistencia)" style="color: #d32f2f; margin-top: 5px;">
                            <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 0 24 24" width="24px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>
                        </button>
                    </div>
                    <div class="cpp-pending-final-grade-badge">
                        <span class="label">Nota Final:</span>
                        <span class="value" id="cpp-pending-current-final-grade">${student.current_final_grade || '0'}</span>
                    </div>
                </div>
            `;
            html += '<ul class="cpp-pending-activities-list">';

            student.activities.forEach(activity => {
                html += `
                    <li class="cpp-pending-activity-row" data-activity-id="${activity.id}">
                        <div class="cpp-pending-activity-info">
                            <span class="cpp-pending-activity-name">${activity.nombre}</span>
                            <span class="cpp-pending-activity-meta">${activity.fecha ? activity.fecha : 'Sin fecha'} - Sobre ${activity.nota_maxima}</span>
                        </div>
                        <div class="cpp-pending-activity-input-wrapper">
                            <input type="text" class="cpp-input-nota cpp-pending-input"
                                placeholder="-"
                                data-alumno-id="${student.id}"
                                data-actividad-id="${activity.id}"
                                data-nota-maxima="${activity.nota_maxima}">
                            <span class="cpp-nota-validation-message cpp-error-message" style="display:none;"></span>
                        </div>
                    </li>
                `;
            });
            html += '</ul></div>';

            $container.html(html);

            // Focus the first input
            const $firstInput = $container.find('.cpp-pending-input').first();
            $firstInput.focus();
            self.lastFocusedCell = $firstInput[0];

            // Bind events for the new inputs
            $container.find('.cpp-pending-input').on('focus', function() {
                self.lastFocusedCell = this;
            });

            $('#cpp-pending-direct-absence-btn').on('click', function(e) {
                e.preventDefault();
                if (!self.lastFocusedCell || !$(self.lastFocusedCell).hasClass('cpp-pending-input')) {
                    cpp.utils.showToast('Selecciona una actividad primero.', 'error');
                    return;
                }

                const $input = $(self.lastFocusedCell);
                const $row = $input.closest('.cpp-pending-activity-row');
                const activityId = $input.data('actividad-id');
                const $headerDiv = $(`.cpp-editable-activity-name[data-actividad-id="${activityId}"]`);
                const fechaRaw = $headerDiv.data('fecha-actividad');

                if (!fechaRaw) {
                    cpp.utils.showToast('Configura la fecha de la tarea para poner falta.', 'error');
                    return;
                }

                // Put X and save
                $input.val('❌');
                self.guardarNotaDesdeInput.call($input[0], { type: 'manual' }, function(isValid, wasSaved, responseData) {
                    if (isValid && wasSaved) {
                        // Register absence in database (AJAX handled inside handleDirectAbsence but we'll do a focused call here)
                        const fecha = fechaRaw.split(' ')[0];
                        $.ajax({
                            url: cppFrontendData.ajaxUrl,
                            type: 'POST',
                            dataType: 'json',
                            data: {
                                action: 'cpp_guardar_asistencia_clase',
                                nonce: cppFrontendData.nonce,
                                clase_id: cpp.currentClaseIdCuaderno,
                                fecha_asistencia: fecha,
                                asistencias: [{
                                    alumno_id: student.id,
                                    estado: 'ausente'
                                }]
                            }
                        });

                        // Update final grade in modal
                        if (responseData && responseData.nota_final_alumno_display) {
                            $('#cpp-pending-current-final-grade').html(responseData.nota_final_alumno_display);
                        }

                        // Immediate removal
                        $row.fadeOut(300, function() {
                            $(this).remove();
                            const $nextInput = $container.find('.cpp-pending-input').first();
                            if ($nextInput.length) {
                                $nextInput.focus();
                                self.lastFocusedCell = $nextInput[0];
                            } else {
                                $container.html('<div class="cpp-pending-success-msg"><span class="dashicons dashicons-yes-alt" style="color:#34a853; font-size:32px; width:32px; height:32px;"></span><p>¡Listo! Has completado todas las notas de este alumno.</p><button class="cpp-btn cpp-btn-primary" id="cpp-pending-return-list">Volver a la lista</button></div>');
                                $('#cpp-pending-return-list').on('click', function() {
                                    self.openPendingGradesModal();
                                });
                            }
                        });
                    }
                });
            });

            $container.find('.cpp-pending-input').on('keydown', function(e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const $input = $(this);
                    const $row = $input.closest('.cpp-pending-activity-row');

                    self.guardarNotaDesdeInput.call(this, e, function(isValid, wasSaved, responseData) {
                        if (isValid && wasSaved) {
                            // Update final grade in modal
                            if (responseData && responseData.nota_final_alumno_display) {
                                $('#cpp-pending-current-final-grade').html(responseData.nota_final_alumno_display);
                            }

                            // Immediately remove the row
                            $row.fadeOut(300, function() {
                                $(this).remove();
                                // Focus next input if any
                                $container.find('.cpp-pending-input').first().focus();

                                // Check if all activities for this student are done
                                if ($container.find('.cpp-pending-activity-row').length === 0) {
                                    $container.html('<div class="cpp-pending-success-msg"><span class="dashicons dashicons-yes-alt" style="color:#34a853; font-size:32px; width:32px; height:32px;"></span><p>¡Listo! Has completado todas las notas de este alumno.</p><button class="cpp-btn cpp-btn-primary" id="cpp-pending-return-list">Volver a la lista</button></div>');
                                    $('#cpp-pending-return-list').on('click', function() {
                                        self.openPendingGradesModal();
                                    });
                                }
                            });
                        }
                    });
                }
            });

            // Sync with main gradebook if it's open
            $container.find('.cpp-pending-input').on('blur', function() {
                // If they blur without pressing Enter, we still want to save but maybe not remove?
                // User said "Que desaparezca inmediatamente", but usually that implies completing the action (Enter).
                // Let's just save on blur but NOT remove, so they can still see it unless they confirm with Enter.
                const $input = $(this);
                if ($input.val().trim() !== '') {
                    self.guardarNotaDesdeInput.call(this, {type: 'blur'}, function(isValid, wasSaved){
                         // We could also remove on blur if valid, but Enter is safer for "immediate" removal intent.
                    });
                }
            });
        },

        handleDirectAbsence: function() {
            const self = this;
            let inputsToProcess = [];

            if (self.currentSelectedInputs && self.currentSelectedInputs.length > 0) {
                inputsToProcess = self.currentSelectedInputs;
            } else if (self.lastFocusedCell) {
                inputsToProcess = [self.lastFocusedCell];
            }

            if (inputsToProcess.length === 0) {
                if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                    cpp.utils.showToast('Por favor, selecciona al menos una celda de nota.', 'error');
                } else {
                    alert('Por favor, selecciona al menos una celda de nota.');
                }
                return;
            }

            const activitiesWithoutDate = new Set();
            const processDataByDate = {}; // { 'YYYY-MM-DD': [ alumnoIds ] }
            const cellsToUpdate = [];

            inputsToProcess.forEach(input => {
                const $input = $(input);
                const actividadId = $input.data('actividad-id');
                const alumnoId = $input.data('alumno-id');
                const $headerDiv = $(`.cpp-editable-activity-name[data-actividad-id="${actividadId}"]`);
                let fechaRaw = $headerDiv.data('fecha-actividad');
                const taskName = $headerDiv.data('nombre-actividad') || 'Tarea sin nombre';

                if (!fechaRaw) {
                    activitiesWithoutDate.add(taskName);
                } else {
                    const fecha = fechaRaw.split(' ')[0]; // YYYY-MM-DD
                    if (!processDataByDate[fecha]) {
                        processDataByDate[fecha] = new Set();
                    }
                    processDataByDate[fecha].add(alumnoId);
                    cellsToUpdate.push({
                        input: input,
                        alumnoId: alumnoId,
                        actividadId: actividadId
                    });
                }
            });

            if (activitiesWithoutDate.size > 0) {
                const names = Array.from(activitiesWithoutDate).join(', ');
                const msg = `No se puede poner falta en: ${names}. Primero configura la fecha de la tarea.`;
                if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                    cpp.utils.showToast(msg, 'error');
                } else {
                    alert(msg);
                }
            }

            if (cellsToUpdate.length > 0) {
                // 1. Update notes with '❌'
                cellsToUpdate.forEach(item => {
                    const $input = $(item.input);
                    const currentValue = $input.val().trim();
                    const symbol = '❌';
                    const newValue = currentValue ? (currentValue + ' ' + symbol) : symbol;
                    $input.val(newValue);
                    self.guardarNotaDesdeInput.call(item.input, { type: 'manual' }, null);
                });

                // 2. Register absences in attendance
                Object.keys(processDataByDate).forEach(fecha => {
                    const alumnoIds = Array.from(processDataByDate[fecha]);
                    const asistencias = alumnoIds.map(id => ({
                        alumno_id: id,
                        estado: 'ausente'
                    }));

                    $.ajax({
                        url: cppFrontendData.ajaxUrl,
                        type: 'POST',
                        dataType: 'json',
                        data: {
                            action: 'cpp_guardar_asistencia_clase',
                            nonce: cppFrontendData.nonce,
                            clase_id: cpp.currentClaseIdCuaderno,
                            fecha_asistencia: fecha,
                            asistencias: asistencias
                        },
                        success: function(response) {
                            // console.log(`Asistencia guardada para ${fecha}`, response);
                        },
                        error: function() {
                            console.error(`Error al guardar asistencia para ${fecha}`);
                        }
                    });
                });

                if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                    cpp.utils.showToast('Ausencias registradas correctamente.', 'success');
                }
            }
        },

        init: function() {
            this.bindEvents();
        },

        updateTableScrollShadows: function($wrapper) {
            if (!$wrapper || !$wrapper.length) {
                $wrapper = $('.cpp-cuaderno-tabla-wrapper');
            }
            if (!$wrapper.length) return;

            const el = $wrapper[0];
            const scrollLeft = el.scrollLeft;
            const maxScrollLeft = el.scrollWidth - el.clientWidth;

            $wrapper.toggleClass('is-scrolled-left', scrollLeft > 5);
            $wrapper.toggleClass('is-scrolled-right', scrollLeft < maxScrollLeft - 5);
        },

        clearCrosshairHighlight: function() {
            $('.cpp-cuaderno-tabla .cpp-row-crosshair').removeClass('cpp-row-crosshair');
            $('.cpp-cuaderno-tabla .cpp-col-crosshair').removeClass('cpp-col-crosshair');
        },

        highlightCrosshair: function(cellElement) {
            this.clearCrosshairHighlight();
            const $td = $(cellElement).closest('td');
            if (!$td.length || !$td.hasClass('cpp-cuaderno-td-nota')) return;

            const $tr = $td.closest('tr');
            $tr.find('td').addClass('cpp-row-crosshair');

            const colIndex = $tr.find('td').index($td);
            if (colIndex !== -1) {
                const $table = $tr.closest('table');
                $table.find('tr').each(function() {
                    $(this).find('td, th').eq(colIndex).addClass('cpp-col-crosshair');
                });
            }
        },

        formatearNotaDisplay: function(nota_raw, decimales = 2) {
            if (nota_raw === null || typeof nota_raw === 'undefined' || nota_raw === '') {
                return '';
            }

            let nota_str = String(nota_raw).replace(',', '.');

            if (/^[0-9.]*$/.test(nota_str) && nota_str.indexOf('.') === nota_str.lastIndexOf('.')) {
                let nota_num = parseFloat(nota_str);
                if (!isNaN(nota_num)) {
                    return nota_num.toLocaleString('es-ES', {
                        minimumFractionDigits: decimales,
                        maximumFractionDigits: decimales
                    }).replace('.', ',');
                }
            }

            return nota_raw;
        },

        actualizarHeaderActividad: function(actividad) {
            if (!actividad || typeof actividad.id === 'undefined') {
                console.error("actualizarHeaderActividad: Datos de actividad no válidos.", actividad);
                return;
            }

            const $headerContainer = $(`.cpp-cuaderno-th-actividad .cpp-editable-activity-name[data-actividad-id="${actividad.id}"]`).closest('th');

            if ($headerContainer.length) {
                const $editableDiv = $headerContainer.find('.cpp-editable-activity-name');

                // Actualizar atributos de datos solo si existen en el objeto de respuesta
                if (typeof actividad.nombre_actividad !== 'undefined') {
                    $editableDiv.data('nombre-actividad', actividad.nombre_actividad).attr('data-nombre-actividad', actividad.nombre_actividad);
                }
                if (typeof actividad.categoria_id !== 'undefined') {
                    $editableDiv.data('categoria-id', actividad.categoria_id).attr('data-categoria-id', actividad.categoria_id);
                }
                if (typeof actividad.nota_maxima !== 'undefined') {
                    $editableDiv.data('nota-maxima', actividad.nota_maxima).attr('data-nota-maxima', actividad.nota_maxima);
                }
                if (typeof actividad.fecha_actividad !== 'undefined') {
                    $editableDiv.data('fecha-actividad', actividad.fecha_actividad).attr('data-fecha-actividad', actividad.fecha_actividad);
                }
                if (typeof actividad.descripcion_actividad !== 'undefined') {
                    $editableDiv.data('descripcion-actividad', actividad.descripcion_actividad).attr('data-descripcion-actividad', actividad.descripcion_actividad);
                }
                if (typeof actividad.sesion_id !== 'undefined') {
                    $editableDiv.data('sesion-id', actividad.sesion_id).attr('data-sesion-id', actividad.sesion_id);
                }

                // Actualizar contenido visual
                if (typeof actividad.nombre_actividad !== 'undefined') {
                    $editableDiv.text(actividad.nombre_actividad).attr('title', `Editar Actividad: ${actividad.nombre_actividad}`);
                }

                if (typeof actividad.nota_maxima !== 'undefined') {
                    const $notaMaxContainer = $headerContainer.find('.cpp-actividad-notamax');
                    if ($notaMaxContainer.length) {
                        $notaMaxContainer.text(`(Sobre ${this.formatearNotaDisplay(actividad.nota_maxima)})`);
                    }
                }

                const $fechaContainer = $headerContainer.find('.cpp-actividad-fecha');
                if ($fechaContainer.length) {
                    if (actividad.fecha_actividad) {
                        const fecha = new Date(actividad.fecha_actividad.split(' ')[0] + 'T00:00:00');
                        const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                        const formattedDate = `${diasSemana[fecha.getDay()]} ${('0' + fecha.getDate()).slice(-2)}/${('0' + (fecha.getMonth() + 1)).slice(-2)}/${fecha.getFullYear()}`;
                        $fechaContainer.text(formattedDate);
                    } else {
                        $fechaContainer.text('');
                    }
                }

                if (typeof actividad.nombre_categoria !== 'undefined') {
                    const $categoriaContainer = $headerContainer.find('.cpp-actividad-categoria');
                    if ($categoriaContainer.length) {
                        if (actividad.nombre_categoria && actividad.nombre_categoria !== 'Sin categoría' && actividad.nombre_categoria !== 'General' && actividad.nombre_categoria !== 'Sin criterio') {
                            let text = actividad.nombre_categoria;
                            if (typeof actividad.porcentaje_criterio !== 'undefined' && actividad.porcentaje_criterio !== null) {
                                text += ` (${actividad.porcentaje_criterio}%)`;
                            }
                            $categoriaContainer.text(text).show();
                        } else {
                            $categoriaContainer.text('').hide();
                        }
                    }
                }

                // Actualizar el color de fondo
                if (this.currentCalculoNota === 'ponderada') {
                    let newBgColor = '#FFFFFF'; // Default white as requested

                    if (actividad.categoria_color && actividad.nombre_categoria &&
                        !['Sin categoría', 'General', 'Sin criterio'].includes(actividad.nombre_categoria)) {
                        newBgColor = actividad.categoria_color;
                    }

                    const newTextColor = cpp.utils.getContrastingTextColor(newBgColor);
                    $headerContainer.css({
                        'background-color': newBgColor,
                        'color': newTextColor
                    });
                    // También actualizar el color de los elementos hijos que lo puedan necesitar
                    $headerContainer.find('.cpp-actividad-notamax, .cpp-actividad-categoria, .cpp-actividad-fecha').css('color', newTextColor);
                } else {
                    // Si no es ponderada, forzar blanco
                    $headerContainer.css({
                        'background-color': '#FFFFFF',
                        'color': '#333333'
                    });
                    $headerContainer.find('.cpp-actividad-notamax, .cpp-actividad-categoria, .cpp-actividad-fecha').css('color', '#666666');
                }

            } else {
                console.warn(`No se encontró la cabecera para la actividad con ID ${actividad.id} para actualizar.`);
            }
        },

        actualizarNotasFinalesAlumnos: function(notasFinales) {
            if (!notasFinales || !Array.isArray(notasFinales)) {
                console.warn("actualizarNotasFinalesAlumnos: No se proporcionaron datos de notas válidos.");
                return;
            }

            notasFinales.forEach(notaInfo => {
                const $cell = $(`#cpp-nota-final-alumno-${notaInfo.alumno_id}`);
                if ($cell.length) {
                    $cell.html(notaInfo.nota_final_display);

                    if (notaInfo.is_incomplete) {
                        $cell.attr('data-is-incomplete', 'true');
                        $cell.attr('data-used-categories', JSON.stringify(notaInfo.used_categories));
                        $cell.attr('data-missing-categories', JSON.stringify(notaInfo.missing_categories));
                        if ($cell.find('.cpp-warning-icon').length === 0) {
                            $cell.append(' <span class="cpp-warning-icon" title="Nota incompleta">⚠️</span>');
                        }
                    } else {
                        $cell.removeAttr('data-is-incomplete data-used-categories data-missing-categories');
                        $cell.find('.cpp-warning-icon').remove();
                    }
                }
            });
        },

        showCopyStudentsModal: function() {
            const self = this;
            const $modal = $('#cpp-modal-copy-students');
            const $select = $('#cpp-copy-students-source-class-select');
            const $form = $('#cpp-form-copy-students');
            const targetClaseId = cpp.currentClaseIdCuaderno;

            if (!targetClaseId) {
                alert('Error: No se ha seleccionado una clase de destino.');
                return;
            }

            // Resetear el select y mostrar estado de carga
            $select.html('<option value="">Cargando clases...</option>').prop('disabled', true);
            $modal.css('display', 'flex');

            // --- AJAX para obtener las clases de origen ---
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_source_classes_for_copy',
                    nonce: cppFrontendData.nonce,
                    target_clase_id: targetClaseId
                },
                success: function(response) {
                    $select.empty();
                    if (response.success && response.data.clases && response.data.clases.length > 0) {
                        $select.append('<option value="">-- Selecciona una clase --</option>');
                        response.data.clases.forEach(function(clase) {
                            $select.append(`<option value="${clase.id}">${$('<div>').text(clase.nombre).html()}</option>`);
                        });
                        $select.prop('disabled', false);
                    } else {
                        $select.html('<option value="">No hay otras clases para copiar.</option>');
                    }
                },
                error: function() {
                    $select.html('<option value="">Error al cargar clases.</option>');
                    cpp.utils.showToast('Error de conexión al cargar las clases.', 'error');
                }
            });

            // --- Handler para el envío del formulario ---
            $form.off('submit').on('submit', function(e) {
                e.preventDefault();
                const sourceClaseId = $select.val();
                if (!sourceClaseId) {
                    cpp.utils.showToast('Por favor, selecciona una clase de origen.', 'warning');
                    return;
                }

                cpp.utils.showSpinner();

                // --- AJAX para ejecutar la copia ---
                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: {
                        action: 'cpp_copy_alumnos_to_clase',
                        nonce: cppFrontendData.nonce,
                        source_clase_id: sourceClaseId,
                        target_clase_id: targetClaseId
                    },
                    success: function(response) {
                        if (response.success) {
                            cpp.utils.showToast(response.data.message || 'Alumnos copiados con éxito.');
                            $modal.hide();
                            // Recargar el contenido del cuaderno para mostrar los nuevos alumnos
                            if (cpp.currentClaseIdCuaderno) {
                                const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                                self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId);
                            }
                        } else {
                            cpp.utils.showToast('Error: ' + (response.data.message || 'No se pudieron copiar los alumnos.'), 'error');
                        }
                    },
                    error: function() {
                        cpp.utils.showToast('Error de conexión al copiar los alumnos.', 'error');
                    },
                    complete: function() {
                        cpp.utils.hideSpinner();
                    }
                });
            });

            // --- Handlers para cerrar/cancelar ---
            $modal.find('.cpp-modal-close, .cpp-modal-cancel-btn').off('click').on('click', function() {
                $modal.hide();
            });
        },

        bindEvents: function() {
            if (cpp.cuadernoEventsBound) return;
            cpp.cuadernoEventsBound = true;

            const $document = $(document);
            const self = this;

            $document.on('click', '#cpp-close-fullscreen-tab-btn', function() {
                const $fullscreenContainer = $('#cpp-fullscreen-tab-container');
                const $fullscreenContent = $('#cpp-fullscreen-tab-content');
                const $originalParent = $('.cpp-main-tabs-content');

                if ($fullscreenContent.children().length > 0) {
                    $originalParent.append($fullscreenContent.children().removeClass('active'));
                }

                $fullscreenContainer.hide();
                $('#cpp-cuaderno-main-content').show();
                $('body').removeClass('cpp-fullscreen-active');

                // Restaurar la pestaña activa
                if (self.lastActiveTab) {
                    $('.cpp-main-tab-link[data-tab="' + self.lastActiveTab + '"]').trigger('click');
                }
            });

            // --- Listener para las pestañas principales (Cuaderno/Programador) ---
            // Se ha eliminado el listener de .cpp-main-tab-link de aquí ya que está en cpp-core.js
            // y delegaba correctamente. Mantendremos solo uno centralizado en cpp-core.js.
            const $cuadernoContenido = $('#cpp-cuaderno-contenido');

            // Botón para crear la primera clase desde la pantalla de bienvenida
            $document.on('click', '#cpp-btn-crear-primera-clase', function(e) {
                if (cpp.modals && cpp.modals.clase && typeof cpp.modals.clase.showParaCrear === 'function') {
                    cpp.modals.clase.showParaCrear(e);
                }
            });

            // Botón en el mensaje de "clase sin alumnos" para ir a la pestaña de Alumnos
            $document.on('click', '#cpp-btn-ir-a-crear-alumnos', function(e) {
                e.preventDefault();
                const $alumnosTab = $('.cpp-main-tab-link[data-tab="alumnos"]');
                if ($alumnosTab.length) {
                    self.handleMainTabSwitch($alumnosTab);
                } else {
                    console.error("No se encontró la pestaña 'Alumnos'.");
                }
            });

            $document.on('click', '#cpp-btn-copiar-alumnos-otra-clase', function(e) {
                e.preventDefault();
                self.showCopyStudentsModal();
            });

            $document.on('change', '#cpp-global-evaluacion-selector', function(e) {
                const nuevaEvaluacionId = $(this).val();
                if (cpp.currentClaseIdCuaderno && nuevaEvaluacionId) {
                    // Sincronizar el estado global
                    cpp.currentEvaluacionId = nuevaEvaluacionId;

                    const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();

                    // Guardar la nueva evaluación en localStorage para persistencia
                    const localStorageKey = self.localStorageKey_lastEval + cpp.currentClaseIdCuaderno;
                    try {
                        localStorage.setItem(localStorageKey, nuevaEvaluacionId);
                    } catch (err) {
                        console.warn("No se pudo guardar la evaluación en localStorage:", err);
                    }

                    // Determinar qué vista está activa y recargarla
                    const activeTab = $('.cpp-main-tab-link.active').data('tab');
                    const relativeTabs = ['cuaderno', 'programacion', 'actividades', 'semana', 'horario'];

                    if (relativeTabs.includes(activeTab)) {
                        // Para cualquiera de estas pestañas, usamos cargarContenidoCuaderno
                        // Esto asegura que se vea el cargador de pantalla completa y todo se sincronice.
                        const sortOrder = (activeTab === 'cuaderno') ? $('#cpp-a1-sort-students-btn').attr('data-sort') : null;
                        self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, nuevaEvaluacionId, sortOrder);
                    }
                }
            });

            $document.on('click', '#cpp-a1-sort-students-btn', function(e) {
                e.preventDefault();
                e.stopImmediatePropagation(); // Detener otros manejadores en este mismo elemento/evento

                const $button = $(this);

                // BLOQUEO GLOBAL: Previene que disparos fantasma atraviesen el debounce si el DOM se reemplaza
                if (cpp.cuaderno.isSortingLocked) {
                    return;
                }
                cpp.cuaderno.isSortingLocked = true;

                // Desbloqueo tras un tiempo prudencial (un segundo)
                setTimeout(() => { cpp.cuaderno.isSortingLocked = false; }, 1000);

                const currentSort = $button.attr('data-sort') || 'apellidos';
                const newSort = currentSort === 'apellidos' ? 'nombre' : 'apellidos';

                // Actualización optimista del atributo
                $button.attr('data-sort', newSort);

                if (cpp.currentClaseIdCuaderno) {
                    const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                    self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId, newSort, true);
                }
            });

            // User Menu Dropdown Logic
            $document.on('click', '.cpp-user-menu-avatar-btn', function(e) {
                e.stopPropagation();
                $('.cpp-user-menu-dropdown').toggleClass('show-dropdown');
            });

            $document.on('click', '#cpp-toggle-fullscreen-btn', function() {
                const viewport = document.querySelector('.cpp-cuaderno-viewport-classroom');
                const btn = this;
                const exitIcon = '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 0 24 24" width="24px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>';
                const enterIcon = '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 0 24 24" width="24px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';

                if (!document.fullscreenElement) {
                    if (viewport.requestFullscreen) {
                        viewport.requestFullscreen();
                    } else if (viewport.webkitRequestFullscreen) { /* Safari */
                        viewport.webkitRequestFullscreen();
                    } else if (viewport.msRequestFullscreen) { /* IE11 */
                        viewport.msRequestFullscreen();
                    }
                    $(btn).html(exitIcon).attr('title', 'Salir de Pantalla Completa');
                } else {
                    if (document.exitFullscreen) {
                        document.exitFullscreen();
                    } else if (document.webkitExitFullscreen) { /* Safari */
                        document.webkitExitFullscreen();
                    } else if (document.msExitFullscreen) { /* IE11 */
                        document.msExitFullscreen();
                    }
                    $(btn).html(enterIcon).attr('title', 'Pantalla Completa');
                }
            });

            $document.on('click', function(e) {
                if (!$(e.target).closest('.cpp-user-menu-container').length) {
                    $('.cpp-user-menu-dropdown').removeClass('show-dropdown');
                }
            });

            $document.on('click', '#cpp-final-grade-sort-btn', function(e) { self.handleFinalGradeSort.call(self, e); });
            $document.on('click', '#cpp-final-grade-highlight-btn', function(e) { self.toggleHighlightFailed.call(self, e); });
            $document.on('click', '#cpp-final-grade-pin-btn', function(e) { e.preventDefault(); e.stopPropagation(); self.togglePinColumn('final'); });
            $document.on('click', '#cpp-a1-pin-alumno-btn', function(e) { e.preventDefault(); e.stopPropagation(); self.togglePinColumn('alumno'); });

            $document.on('keydown', '.cpp-input-nota', function(e) { self.manejarNavegacionTablaNotas.call(this, e); });
            $cuadernoContenido.on('blur', '.cpp-input-nota', function(e) { self.guardarNotaDesdeInput.call(this, e, null); });
            $cuadernoContenido.on('focusin', '.cpp-input-nota', function(e){ self.lastFocusedCell = this; self.limpiarErrorNotaInput(this); this.select(); if (typeof $(this).data('original-nota-set') === 'undefined' || !$(this).data('original-nota-set')) { $(this).data('original-nota', $(this).val().trim()); $(this).data('original-nota-set', true); } });
            $cuadernoContenido.on('focusout', '.cpp-input-nota', function(e){ $(this).removeData('original-nota-set'); });
            $cuadernoContenido.on('dragstart', '.cpp-input-nota', function(e) { e.preventDefault(); });
            // Listener para editar el nombre de la clase al hacer clic en el título de la barra superior
            $document.on('click', '#cpp-cuaderno-nombre-clase-activa-a1', function(e) {
                if ($(e.target).is('input')) return;
                const $span = $(this);
                const claseId = cpp.currentClaseIdCuaderno;
                if (!claseId) return;

                const currentName = $span.text().trim();
                if ($span.find('input').length > 0) return;

                const $input = $(`<input type="text" class="cpp-top-bar-class-name-input" maxlength="16" value="${$('<div>').text(currentName).html()}">`);
                $span.html($input);
                $input.focus().select();

                let isSaved = false;

                function doSave() {
                    if (isSaved) return;
                    isSaved = true;
                    const newName = $input.val().trim();

                    if (!newName || newName === currentName) {
                        $span.text(currentName).attr('title', 'Haz clic para cambiar el nombre');
                        return;
                    }

                    if (newName.length > 16) {
                        alert('El nombre de la clase no puede exceder los 16 caracteres.');
                        $span.text(currentName).attr('title', 'Haz clic para cambiar el nombre');
                        return;
                    }

                    $.ajax({
                        url: cppFrontendData.ajaxUrl,
                        type: 'POST',
                        dataType: 'json',
                        data: {
                            action: 'cpp_crear_clase',
                            nonce: cppFrontendData.nonce,
                            clase_id_editar: claseId,
                            nombre_clase: newName
                        },
                        success: function(response) {
                            if (response.success) {
                                cpp.utils.showToast('Nombre de la clase actualizado.');
                                $span.text(newName).attr('title', 'Haz clic para cambiar el nombre');
                                cpp.currentClaseNombreCuaderno = newName;

                                const $sidebarItem = $(`#cpp-cuaderno-sidebar .cpp-sidebar-clase-item[data-clase-id="${claseId}"]`);
                                if ($sidebarItem.length) {
                                    $sidebarItem.attr('data-clase-nombre', newName);
                                    $sidebarItem.find('.cpp-sidebar-clase-nombre-texto').text(newName);
                                    $sidebarItem.find('.cpp-sidebar-clase-alumnos-btn, .cpp-sidebar-clase-settings-btn').attr('data-clase-nombre', newName);
                                }

                                $(`select option[value="${claseId}"]`).text(newName);
                                $('#nombre_clase_config').val(newName);
                                $('#cpp-class-settings-page-title').text(`Ajustes: ${newName}`);
                            } else {
                                alert('Error: ' + (response.data && response.data.message ? response.data.message : 'No se pudo actualizar.'));
                                $span.text(currentName).attr('title', 'Haz clic para cambiar el nombre');
                            }
                        },
                        error: function() {
                            alert('Error de conexión.');
                            $span.text(currentName).attr('title', 'Haz clic para cambiar el nombre');
                        }
                    });
                }

                $input.on('keydown', function(evt) {
                    if (evt.key === 'Enter') {
                        evt.preventDefault();
                        $input.off('blur');
                        doSave();
                    } else if (evt.key === 'Escape') {
                        evt.preventDefault();
                        isSaved = true;
                        $input.off('blur');
                        $span.text(currentName).attr('title', 'Haz clic para cambiar el nombre');
                    }
                });

                $input.on('blur', function() {
                    doSave();
                });
            });

            $cuadernoContenido.on('click', 'td.cpp-cuaderno-td-alumno', function(e){ self.handleClickAlumnoCell.call(this, e); });
            $cuadernoContenido.on('click', 'th.cpp-cuaderno-th-final', function(e){ self.handleClickNotaFinalHeader.call(this, e); });

            // Listener para el aviso de nota final incompleta
            $cuadernoContenido.on('click', 'td.cpp-cuaderno-td-final', function(e) {
                const $cell = $(this);
                if ($cell.attr('data-is-incomplete')) {
                    e.stopPropagation(); // Evitar que se disparen otros eventos
                    try {
                        const usedCategories = JSON.parse($cell.attr('data-used-categories') || '[]');
                        const missingCategories = JSON.parse($cell.attr('data-missing-categories') || '[]');

                        let message = "🧙‍♂️ ¡Ojo al dato! La nota final es provisional.\n\n";

                        if (usedCategories.length > 0) {
                            message += "Para este cálculo, hemos tenido en cuenta estas categorías:\n✅ " + usedCategories.join('\n✅ ') + "\n\n";
                        } else {
                            message += "¡Aún no se ha calificado ninguna categoría! La nota es un lienzo en blanco.\n\n";
                        }

                        if (missingCategories.length > 0) {
                            message += "Para tener la foto completa, falta por añadir notas en:\n👉 " + missingCategories.join('\n👉 ');
                        }

                        alert(message);
                    } catch (err) {
                        console.error("Error al parsear los datos de las categorías:", err);
                        alert("Error al mostrar los detalles de la nota. Revisa la consola para más información.");
                    }
                }
            });

            $cuadernoContenido.on('click', '.cpp-cuaderno-th-actividad', function(e){
                const $header = $(this);
                const evaluacionId = $header.data('evaluacion-id');

                if (evaluacionId) {
                    if (cpp.currentClaseIdCuaderno) {
                        const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                        self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, evaluacionId);
                    }
                } else {
                    if (cpp.modals && cpp.modals.actividades && typeof cpp.modals.actividades.cargarParaEditar === 'function') {
                        cpp.modals.actividades.cargarParaEditar(this, e);
                    } else {
                        console.error("Función cpp.modals.actividades.cargarParaEditar no encontrada.");
                    }
                }
            });

            $document.on('click', '#cpp-a1-add-activity-btn', function(e) { e.stopPropagation(); if (cpp.modals && cpp.modals.actividades && typeof cpp.modals.actividades.mostrarAnadir === 'function') { cpp.modals.actividades.mostrarAnadir(); } else { console.error("Función cpp.modals.actividades.mostrarAnadir no encontrada."); } });
            $document.on('click', '#cpp-a1-import-students-btn', function(e){ if (cpp.modals && cpp.modals.excel && typeof cpp.modals.excel.showImportStudents === 'function') { cpp.modals.excel.showImportStudents(e); } else { console.error("Función cpp.modals.excel.showImportStudents no encontrada.");} });
            $document.on('click', '#cpp-btn-importar-alumnos-excel', function(e){ if (cpp.modals && cpp.modals.excel && typeof cpp.modals.excel.showImportStudents === 'function') { cpp.modals.excel.showImportStudents(e); } else { console.error("Función cpp.modals.excel.showImportStudents no encontrada.");} });
            $document.on('click', '#cpp-btn-agregar-alumnos-mano', function(e){ if (cpp.modals && cpp.modals.alumnos && typeof cpp.modals.alumnos.mostrar === 'function') { cpp.modals.alumnos.mostrar(e); } else { console.error("Función cpp.modals.alumnos.mostrar no encontrada.");} });
            $document.on('click', '#cpp-a1-download-excel-btn', function(e){ if (cpp.modals && cpp.modals.excel && typeof cpp.modals.excel.showDownloadOptions === 'function') { cpp.modals.excel.showDownloadOptions(e); } else { console.error("Función cpp.modals.excel.showDownloadOptions no encontrada.");} });
            $document.on('click', '#cpp-a1-take-attendance-btn', function(e) { e.preventDefault(); e.stopPropagation(); if (cpp.modals && cpp.modals.asistencia && typeof cpp.modals.asistencia.mostrar === 'function') { if (cpp.currentClaseIdCuaderno) { cpp.modals.asistencia.mostrar(cpp.currentClaseIdCuaderno); } else { alert("Por favor, selecciona o carga una clase primero."); } } else { console.error("Función cpp.modals.asistencia.mostrar no encontrada."); } });
            $document.on('click', '#cpp-a1-direct-absence-btn', function(e) {
                e.preventDefault();
                e.stopPropagation();
                self.handleDirectAbsence();
            });
            $document.on('click', '#cpp-a1-pending-grades-btn', function(e) {
                e.preventDefault();
                e.stopPropagation();
                self.openPendingGradesModal();
            });
            $document.on('click', '#cpp-modal-pending-grades .cpp-modal-close', function() {
                $('#cpp-modal-pending-grades').hide();
                // Refresh gradebook to reflect changes
                if (cpp.currentClaseIdCuaderno) {
                    const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                    self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId, null, false, false);
                }
            });
            $document.on('mousedown', '.cpp-cuaderno-tabla .cpp-input-nota', function(e) { self.handleCellMouseDown.call(this, e); });
            $document.on('copy', function(e) { const activeElement = document.activeElement; if ((activeElement && $(activeElement).closest('.cpp-cuaderno-tabla').length) || (self.currentSelectedInputs && self.currentSelectedInputs.length > 0)) { self.handleCopyCells(e); } });
            $document.on('paste', '.cpp-cuaderno-tabla .cpp-input-nota', function(e) { self.handlePasteCells.call(this, e); });

            // --- Scroll Shadows & Crosshair Highlights ---
            $document.on('scroll', '.cpp-cuaderno-tabla-wrapper', function() {
                self.updateTableScrollShadows($(this));
            });

            $document.on('mouseenter focusin', '.cpp-cuaderno-tabla .cpp-input-nota', function() {
                self.highlightCrosshair(this);
            });

            $document.on('mouseleave focusout', '.cpp-cuaderno-tabla .cpp-cuaderno-td-nota', function(e) {
                // If focus moves to another input, focusin on new input will re-trigger
                if (e.type === 'mouseleave' && $(document.activeElement).hasClass('cpp-input-nota')) {
                    return;
                }
                self.clearCrosshairHighlight();
            });

            // --- Listeners para la Paleta de Símbolos ---
            $document.on('click', '#cpp-a1-symbol-palette-btn', function(e) {
                e.preventDefault();
                e.stopPropagation();
                if (self.lastFocusedCell) {
                    self.openSymbolPalette();
                } else {
                    alert("Por favor, selecciona una celda de nota primero.");
                }
            });

            $document.on('click', '#cpp-modal-symbol-palette .cpp-modal-close', function() {
                $('#cpp-modal-symbol-palette').hide();
            });

            // --- Listener para el Modal Acerca de ---
            $document.on('click', '#cpp-user-menu-about-btn', function(e) {
                e.preventDefault();
                $('.cpp-user-menu-dropdown').removeClass('show-dropdown');
                $('#cpp-modal-about').css('display', 'flex');
            });

            $document.on('click', '#cpp-modal-about-close, #cpp-modal-about', function(e) {
                if (e.target === this || e.target.id === 'cpp-modal-about-close') {
                    $('#cpp-modal-about').hide();
                }
            });

            $document.on('click', '#cpp-save-symbol-legend-btn', function() {
                const userId = (cppFrontendData && cppFrontendData.userId) ? cppFrontendData.userId : '0';
                const storageKey = self.localStorageKey_symbolLegends + userId;
                let newLegends = {};
                $('#cpp-symbol-list-container .cpp-legend-input').each(function() {
                    const symbol = $(this).data('symbol');
                    const legendText = $(this).val();
                    newLegends[symbol] = legendText;
                });
                try {
                    localStorage.setItem(storageKey, JSON.stringify(newLegends));
                    self.symbolLegends = newLegends;
                    const $button = $(this);
                    const originalText = $button.text();
                    $button.prop('disabled', true).text('Guardando...');

                    $.ajax({
                        url: cppFrontendData.ajaxUrl,
                        type: 'POST',
                        dataType: 'json',
                        data: {
                            action: 'cpp_save_symbol_legends',
                            nonce: cppFrontendData.nonce,
                            legends: newLegends
                        },
                        success: function(response) {
                            if (response.success) {
                                $button.text('¡Guardado!').css('background-color', '#28a745');
                            } else {
                                $button.text('Error').css('background-color', '#dc3545');
                            }
                        },
                        error: function() {
                            $button.text('Error').css('background-color', '#dc3545');
                        },
                        complete: function() {
                            setTimeout(function() {
                                $button.prop('disabled', false).text(originalText).css('background-color', '');
                            }, 1500);
                        }
                    });

                } catch (e) {
                    console.error("Error al guardar las leyendas en localStorage:", e);
                    alert("Hubo un error al guardar la leyenda.");
                }
            });

            $document.on('click', '#cpp-symbol-list-container .cpp-symbol-item', function() {
                const symbol = $(this).data('symbol');

                if (self.lastFocusedCell) {
                    const $targetInput = $(self.lastFocusedCell);
                    const currentValue = $targetInput.val().trim();
                    const newValue = currentValue ? (currentValue + ' ' + symbol) : symbol;
                    $targetInput.val(newValue);
                    self.guardarNotaDesdeInput.call($targetInput[0], { type: 'blur' }, null);
                    $('#cpp-modal-symbol-palette').hide();
                    $targetInput.focus();
                } else {
                    alert("Error: No se encontró una celda de destino. Por favor, selecciona una celda de nuevo.");
                }
            });

            // Listeners for cross-component updates
            $document.on('cpp:forceGradebookReload', function() {
                if (cpp.currentClaseIdCuaderno) {
                    // Si la pestaña de cuaderno está activa, recargamos inmediatamente.
                    // Si no, marcamos como "sucio" para que se recargue al entrar.
                    const activeTab = $('.cpp-main-tab-link.active').data('tab');
                    if (activeTab === 'cuaderno') {
                        const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                        // Al recargar por un evento de sincronización, no usamos el cargador de pantalla completa
                        self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId, null, false, false);
                        self.isDirty = false;
                    } else {
                        self.isDirty = true;
                    }
                }
            });

            $document.on('cpp:forceProgramadorReload', function() {
                if (typeof CppProgramadorApp !== 'undefined' && CppProgramadorApp.programadorInicializado && CppProgramadorApp.currentClase) {
                    CppProgramadorApp.fetchData(CppProgramadorApp.currentClase.id);
                }
            });

        },

        updateSortButton: function(sortOrder) {
            const $button = $('#cpp-a1-sort-students-btn');
            if (!$button.length) return;

            const icons = {
                apellidos: '<svg class="icon-sort-alpha" xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 0 24 24" width="24px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M19 18l-4-4h3V4h2v10h3l-4 4zM4.75 5.5H10c.83 0 1.5-.67 1.5-1.5S10.83 2.5 10 2.5H4.75c-.83 0-1.5.67-1.5 1.5S3.92 5.5 4.75 5.5zM10.25 8.5H4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5h5.75c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5zM10.25 14.5H4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5h5.75c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5z"/></svg>',
                nombre: '<svg class="icon-sort-alpha" xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 0 24 24" width="24px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M19 18l-4-4h3V4h2v10h3l-4 4zM4.5 11.5h5.75c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5H4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5zM4.75 5.5H10c.83 0 1.5-.67 1.5-1.5S10.83 2.5 10 2.5H4.75c-.83 0-1.5.67-1.5 1.5S3.92 5.5 4.75 5.5zM10.25 14.5H4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5h5.75c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5z"/></svg>'
            };

            if (sortOrder === 'nombre') {
                $button.html(icons.nombre);
                $button.attr('title', 'Ordenado por Nombre (clic para cambiar a Apellidos)');
                $button.attr('data-sort', 'nombre');
            } else {
                $button.html(icons.apellidos);
                $button.attr('title', 'Ordenado por Apellidos (clic para cambiar a Nombre)');
                $button.attr('data-sort', 'apellidos');
            }
        },

        renderEvaluacionesDropdown: function(evaluaciones, evaluacionActivaId) {
            const $container = $('#cpp-global-evaluacion-selector-container');
            if (!$container.length) return;
            $container.empty();
            if (!evaluaciones || evaluaciones.length === 0) {
                $container.html('<span class="cpp-no-evaluaciones-msg">Sin evaluaciones</span>');
                return;
            }
            let selectHtml = '<select id="cpp-global-evaluacion-selector">';
            evaluaciones.forEach(function(evaluacion) {
                const selected = evaluacion.id == evaluacionActivaId ? 'selected' : '';
                selectHtml += `<option value="${evaluacion.id}" ${selected}>${$('<div>').text(evaluacion.nombre_evaluacion).html()}</option>`;
            });
            selectHtml += '</select>';
            $container.html(selectHtml);
        },
        
        cargarContenidoCuaderno: function(claseId, claseNombre, evaluacionId, sortOrder, saveSort = false, useFullLoader = true) {
            const $contenidoCuaderno = $('#cpp-cuaderno-contenido');
            cpp.currentClaseIdCuaderno = claseId;

            // Limpiar el contenido asíncrono anterior para evitar parpadeos de datos viejos
            $('#cpp-main-tab-actividades').empty();

            // Mostrar el cargador si estamos en alguna de las pestañas dependientes de la clase/evaluación
            const activeTab = $('.cpp-main-tab-link.active').data('tab');
            const isContextTabActive = ['cuaderno', 'programacion', 'actividades', 'semana', 'horario'].includes(activeTab);

            if (cpp.utils && isContextTabActive) {
                if (useFullLoader && typeof cpp.utils.showLoader === 'function') {
                    cpp.utils.showLoader();
                } else if (typeof cpp.utils.showSpinner === 'function') {
                    cpp.utils.showSpinner();
                }
            }

            if (claseId && typeof localStorage !== 'undefined' && cppFrontendData && cppFrontendData.userId) {
                try {
                    localStorage.setItem('cpp_last_opened_clase_id_user_' + cppFrontendData.userId, claseId);
                } catch (e) {
                    console.warn("No se pudo guardar la última clase abierta en localStorage:", e);
                }
                if (!evaluacionId && typeof localStorage !== 'undefined') {
                    evaluacionId = localStorage.getItem(this.localStorageKey_lastEval + claseId);
                }
            }

            if (claseId) {
                const self = this;
                const isFinalView = evaluacionId === 'final';
                const ajaxAction = isFinalView ? 'cpp_cargar_vista_final' : 'cpp_cargar_cuaderno_clase';
                let ajaxData = {
                    nonce: cppFrontendData.nonce,
                    clase_id: claseId,
                    sort_order: sortOrder,
                    save_sort_preference: saveSort ? 'true' : 'false'
                };
                if (!isFinalView && evaluacionId) {
                    ajaxData.evaluacion_id = evaluacionId;
                }

                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: { ...ajaxData,
                        action: ajaxAction
                    },
                    success: function(response) {
                        if (response && response.success && response.data && typeof response.data.html_cuaderno !== 'undefined') {
                            if (cpp.utils && typeof cpp.utils.updateTopBar === 'function') {
                                cpp.utils.updateTopBar({
                                    nombre: response.data.nombre_clase,
                                    color: response.data.color_clase
                                });
                            }
                            $contenidoCuaderno.empty().html(response.data.html_cuaderno);
                            $contenidoCuaderno.attr('data-active-eval', response.data.evaluacion_activa_id);
                            if (response.data.has_students) {
                                $('#cpp-cuaderno-tabla-area').show();
                                $('#cpp-cuaderno-no-alumnos-mensaje').hide();
                            } else {
                                $('#cpp-cuaderno-tabla-area').hide();
                                $('#cpp-cuaderno-no-alumnos-mensaje').show();
                            }
                            cpp.currentEvaluacionId = response.data.evaluacion_activa_id;
                            self.currentCalculoNota = response.data.calculo_nota || 'total';
                            if (typeof response.data.nota_aprobado !== 'undefined') {
                                self.notaAprobado = parseFloat(response.data.nota_aprobado);
                            }
                            if (typeof localStorage !== 'undefined' && cpp.currentClaseIdCuaderno && cpp.currentEvaluacionId) {
                                localStorage.setItem(self.localStorageKey_lastEval + cpp.currentClaseIdCuaderno, cpp.currentEvaluacionId);
                            }
                            self.renderEvaluacionesDropdown(response.data.evaluaciones, response.data.evaluacion_activa_id);
                            if (typeof response.data.base_nota_final !== 'undefined') {
                                cpp.currentBaseNotaFinal = parseFloat(response.data.base_nota_final) || 100;
                            }
                            $('#clase_id_actividad_cuaderno_form').val(claseId);
                            self.updateSortButton(response.data.sort_order);

                            // --- REFRESCAR PESTAÑA ACTIVA (si es relativa a la clase/evaluación) ---
                            const activeTab = $('.cpp-main-tab-link.active').data('tab');
                            let renderPromise = null;

                            if (activeTab === 'actividades' && cpp.actividades && typeof cpp.actividades.render === 'function') {
                                renderPromise = cpp.actividades.render();
                            } else if (['programacion', 'semana', 'horario'].includes(activeTab)) {
                                if (typeof CppProgramadorApp !== 'undefined' && typeof CppProgramadorApp.loadClass === 'function') {
                                     // Sincronizar el programador con la nueva clase/evaluación
                                     CppProgramadorApp.loadClass(claseId, response.data.evaluacion_activa_id);
                                     if (activeTab === 'semana' && typeof CppProgramadorApp.renderSemanaTab === 'function') {
                                         CppProgramadorApp.renderSemanaTab();
                                     }
                                }
                            }

                            // Si hay un renderizado asíncrono en curso, esperamos a que termine para ocultar el loader
                            if (useFullLoader && renderPromise && typeof renderPromise.always === 'function') {
                                renderPromise.always(function() {
                                    if (cpp.utils && typeof cpp.utils.hideLoader === 'function') cpp.utils.hideLoader();
                                });
                            } else if (useFullLoader) {
                                if (cpp.utils && typeof cpp.utils.hideLoader === 'function') cpp.utils.hideLoader();
                            }

                            if (saveSort) {
                                cpp.utils.showToast('Preferencia de orden guardada.');
                            }
                            self.clearCellSelection();
                            self.selectionStartCellInput = null;
                            self.applyPinnedColumnsState();
                            self.updateTableScrollShadows($('.cpp-cuaderno-tabla-wrapper'));
                        } else {
                            let errorMsg = 'Error al cargar el contenido del cuaderno.';
                            if (response && response.data && response.data.message) {
                                errorMsg = response.data.message;
                            }
                            $contenidoCuaderno.html(`<div class="cpp-cuaderno-mensaje-vacio"><p class="cpp-error-message">${errorMsg}</p></div>`);
                        }
                    },
                    error: function() {
                        $contenidoCuaderno.html('<div class="cpp-cuaderno-mensaje-vacio"><p class="cpp-error-message">Error de conexión al cargar el cuaderno.</p></div>');
                        if (useFullLoader && cpp.utils && typeof cpp.utils.hideLoader === 'function') cpp.utils.hideLoader();
                    },
                    complete: function() {
                        if (cpp.utils) {
                            // Solo ocultamos el spinner pequeño aquí.
                            // El loader de pantalla completa (blanco) se gestiona en el success para sincronizar con otros módulos.
                            if (typeof cpp.utils.hideSpinner === 'function') cpp.utils.hideSpinner();
                        }
                    }
                });
            } else {
                if (cpp.utils && typeof cpp.utils.hideLoader === 'function') {
                    cpp.utils.hideLoader();
                }
                $contenidoCuaderno.html('<div class="cpp-cuaderno-mensaje-vacio"><p>Selecciona una clase para ver el cuaderno.</p></div>');
                $('#clase_id_actividad_cuaderno_form').val('');
                if (cpp.utils && typeof cpp.utils.updateTopBar === 'function') {
                    cpp.utils.updateTopBar({
                        nombre: 'Selecciona una clase',
                        color: '#6c757d'
                    });
                }
            }
        },

        actualizarSelectCriteriosActividad: function(evaluacionId, callback) {
            const $select = $('#categoria_id_actividad_cuaderno_select');
            const $formGroup = $select.closest('.cpp-form-group');
            if (!$select.length || !$formGroup.length) { if (typeof callback === 'function') callback(false); return; }
            $select.empty();
            $formGroup.hide();
            if (!evaluacionId) { if (typeof callback === 'function') callback(false); return; }
            $.ajax({
                url: cppFrontendData.ajaxUrl, type: 'POST', dataType: 'json',
                data: { action: 'cpp_obtener_criterios_evaluacion_json', nonce: cppFrontendData.nonce, evaluacion_id: evaluacionId },
                success: function(response) {
                    if (response.success && typeof response.data.criterios !== 'undefined' && Array.isArray(response.data.criterios)) {
                        const criterios = response.data.criterios;
                        if (criterios.length > 0) {
                            $formGroup.show();
                            $select.append($('<option>', { value: '', text: '-- Selecciona un criterio --' }));
                            $.each(criterios, function(i, crit) {
                                $select.append($('<option>', { value: crit.criterio_id, text: `${$('<div>').text(crit.nombre).html()} (${crit.porcentaje}%)` }));
                            });
                        }
                        if (typeof callback === 'function') callback(true);
                    } else { if (typeof callback === 'function') callback(false); }
                },
                error: function() { if (typeof callback === 'function') callback(false); }
            });
        },
        
        limpiarErrorNotaInput: function(inputElement){ const $input = $(inputElement); $input.removeClass('cpp-nota-error cpp-nota-guardada'); $input.closest('td').find('.cpp-nota-validation-message').hide().text(''); },
        guardarNotaDesdeInput: function(event, callbackFn) {
            const self = cpp.cuaderno;
            const $input = $(this);
            const alumnoId = $input.data('alumno-id');
            const actividadId = $input.data('actividad-id');
            const notaMaxima = parseFloat($input.data('nota-maxima'));
            let notaStr = $input.val().trim();
            const $td = $input.closest('td');
            const $validationMessage = $td.find('.cpp-nota-validation-message');

            self.limpiarErrorNotaInput(this);

            if (notaStr !== '') {
                const match = notaStr.match(/[0-9,.]+/);
                const notaNum = match ? parseFloat(match[0].replace(',', '.')) : NaN;
                if (!isNaN(notaNum)) {
                    if (notaNum < 0 || notaNum > notaMaxima) {
                        $validationMessage.text(`Nota 0-${notaMaxima}`).show();
                        $input.addClass('cpp-nota-error');
                        if (typeof callbackFn === 'function') callbackFn(false);
                        return;
                    }
                }
            }

            const originalNota = $input.data('original-nota') || '';
            if (notaStr === originalNota && event && event.type === 'blur') {
                if (typeof callbackFn === 'function') callbackFn(true, false);
                return;
            }

            // --- SYNC REMOVAL OF '❌' ---
            const symbol = '❌';
            if (originalNota.includes(symbol) && !notaStr.includes(symbol)) {
                const $headerDiv = $(`.cpp-editable-activity-name[data-actividad-id="${actividadId}"]`);
                const fechaRaw = $headerDiv.data('fecha-actividad');
                if (fechaRaw) {
                    const fecha = fechaRaw.split(' ')[0];
                    const $tr = $input.closest('tr');

                    // Check if other cells in this row for the same date still have '❌'
                    let otherAbsenceExists = false;
                    $tr.find('.cpp-input-nota').each(function() {
                        if (this === $input[0]) return; // Skip current cell

                        const otherActId = $(this).data('actividad-id');
                        const $otherHeader = $(`.cpp-editable-activity-name[data-actividad-id="${otherActId}"]`);
                        const otherFechaRaw = $otherHeader.data('fecha-actividad');

                        if (otherFechaRaw && otherFechaRaw.split(' ')[0] === fecha) {
                            if ($(this).val().includes(symbol)) {
                                otherAbsenceExists = true;
                                return false; // Break loop
                            }
                        }
                    });

                    if (!otherAbsenceExists) {
                        $.ajax({
                            url: cppFrontendData.ajaxUrl,
                            type: 'POST',
                            dataType: 'json',
                            data: {
                                action: 'cpp_eliminar_asistencia_individual',
                                nonce: cppFrontendData.nonce,
                                clase_id: cpp.currentClaseIdCuaderno,
                                alumno_id: alumnoId,
                                fecha: fecha
                            }
                        });
                    }
                }
            }

            $input.prop('disabled', true);
            $validationMessage.hide().text('');
            const ajaxData = { action: 'cpp_guardar_calificacion_alumno', nonce: cppFrontendData.nonce, alumno_id: alumnoId, actividad_id: actividadId, nota: notaStr, evaluacion_id: cpp.currentEvaluacionId };
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: ajaxData,
                success: function(response) {
                    if (response && response.success) {
                        $input.addClass('cpp-nota-guardada');
                        if (response.data) {
                            const $notaFinalCell = $(`#cpp-nota-final-alumno-${alumnoId}`);
                            $notaFinalCell.html(response.data.nota_final_alumno_display);
                            if (response.data.is_incomplete) {
                                $notaFinalCell.attr('data-is-incomplete', 'true');
                                $notaFinalCell.attr('data-used-categories', JSON.stringify(response.data.used_categories));
                                $notaFinalCell.attr('data-missing-categories', JSON.stringify(response.data.missing_categories));
                                if ($notaFinalCell.find('.cpp-warning-icon').length === 0) {
                                    $notaFinalCell.append(' <span class="cpp-warning-icon" title="Nota incompleta">⚠️</span>');
                                }
                            } else {
                                $notaFinalCell.removeAttr('data-is-incomplete');
                                $notaFinalCell.removeAttr('data-used-categories');
                                $notaFinalCell.removeAttr('data-missing-categories');
                                $notaFinalCell.find('.cpp-warning-icon').remove();
                            }
                            $notaFinalCell.removeClass('cpp-flash-recalc');
                            void $notaFinalCell[0].offsetWidth; // trigger reflow
                            $notaFinalCell.addClass('cpp-flash-recalc');
                        }
                        let displayNota = notaStr;
                        const numMatch = notaStr.match(/^[0-9,.]*$/);
                        if (numMatch) {
                            const num = parseFloat(notaStr.replace(',', '.'));
                            if (!isNaN(num)) {
                                displayNota = (num % 1 !== 0) ? num.toFixed(2) : String(parseInt(num));
                            }
                        }
                        $input.val(displayNota);
                        $input.data('original-nota', displayNota);
                        setTimeout(function() {
                            $input.removeClass('cpp-nota-guardada');
                        }, 1500);
                        if (typeof callbackFn === 'function') callbackFn(true, true, response.data);
                    } else {
                        const errorMsg = (response && response.data && response.data.message) ? response.data.message : 'Error al guardar.';
                        $validationMessage.text(errorMsg).show();
                        $input.addClass('cpp-nota-error');
                        if (typeof callbackFn === 'function') callbackFn(false);
                    }
                },
                error: function() {
                    $validationMessage.text('Error de conexión').show();
                    $input.addClass('cpp-nota-error');
                    if (typeof callbackFn === 'function') callbackFn(false);
                },
                complete: function() {
                    $input.prop('disabled', false);
                }
            });
        },
        manejarNavegacionTablaNotas: function(e) { const $thisInput = $(this); const $td = $thisInput.closest('td'); const $tr = $td.closest('tr'); let $nextCell; if (e.key === 'Enter') { e.preventDefault(); cpp.cuaderno.guardarNotaDesdeInput.call(this, e, function(isValid, wasSaved) { if (isValid) { $nextCell = $tr.next('tr').find(`td:eq(${$td.index()})`); if ($nextCell && $nextCell.length) { $nextCell.find('input.cpp-input-nota').focus().select(); } } }); } else if (e.key === 'Tab') { e.preventDefault(); cpp.cuaderno.guardarNotaDesdeInput.call(this, e, function(isValid, wasSaved) { if (isValid) { if (e.shiftKey) { $nextCell = $td.prevAll('td:has(input.cpp-input-nota)').first(); if (!$nextCell.length) { $nextCell = $tr.prev('tr').find('td:has(input.cpp-input-nota)').last(); } } else { $nextCell = $td.nextAll('td:has(input.cpp-input-nota)').first(); if (!$nextCell.length) { $nextCell = $tr.next('tr').find('td:has(input.cpp-input-nota)').first(); } } if ($nextCell && $nextCell.length) { $nextCell.find('input.cpp-input-nota').focus().select(); } } }); } else if (e.key === 'ArrowUp') { e.preventDefault(); $nextCell = $tr.prev('tr').find(`td:eq(${$td.index()})`); if ($nextCell.length) $nextCell.find('input.cpp-input-nota').focus().select(); } else if (e.key === 'ArrowDown') { e.preventDefault(); $nextCell = $tr.next('tr').find(`td:eq(${$td.index()})`); if ($nextCell.length) $nextCell.find('input.cpp-input-nota').focus().select(); } else if (e.key === 'ArrowLeft') { if (this.selectionStart === 0 && this.selectionEnd === 0) { e.preventDefault(); $nextCell = $td.prevAll('td:has(input.cpp-input-nota)').first(); if ($nextCell.length) $nextCell.find('input.cpp-input-nota').focus().select(); } } else if (e.key === 'ArrowRight') { if (this.selectionStart === this.value.length && this.selectionEnd === this.value.length) { e.preventDefault(); $nextCell = $td.nextAll('td:has(input.cpp-input-nota)').first(); if ($nextCell.length) $nextCell.find('input.cpp-input-nota').focus().select(); } } else if (e.key === 'Escape') { $thisInput.val($thisInput.data('original-nota') || ''); cpp.cuaderno.limpiarErrorNotaInput(this); $thisInput.blur(); cpp.cuaderno.clearCellSelection(); } },
        clearCellSelection: function() { $('.cpp-input-nota.cpp-cell-selected').removeClass('cpp-cell-selected'); this.currentSelectedInputs = []; },
        updateSelectionRange: function(startInputDom, currentInputDom) { $('.cpp-input-nota.cpp-cell-selected').removeClass('cpp-cell-selected'); this.currentSelectedInputs = []; const $startTd = $(startInputDom).closest('td'); const $currentTd = $(currentInputDom).closest('td'); const $startTr = $startTd.closest('tr'); const $currentTr = $currentTd.closest('tr'); const allTrs = $('.cpp-cuaderno-tabla tbody tr:visible'); const startRowIndex = allTrs.index($startTr); const currentRowIndex = allTrs.index($currentTr); const startColRelIndex = $startTr.find('td.cpp-cuaderno-td-nota').index($startTd.filter('.cpp-cuaderno-td-nota')); const currentColRelIndex = $currentTr.find('td.cpp-cuaderno-td-nota').index($currentTd.filter('.cpp-cuaderno-td-nota')); if (startRowIndex === -1 || currentRowIndex === -1 || startColRelIndex === -1 || currentColRelIndex === -1) { $(startInputDom).addClass('cpp-cell-selected'); this.currentSelectedInputs.push(startInputDom); return; } const minRow = Math.min(startRowIndex, currentRowIndex); const maxRow = Math.max(startRowIndex, currentRowIndex); const minColRel = Math.min(startColRelIndex, currentColRelIndex); const maxColRel = Math.max(startColRelIndex, currentColRelIndex); for (let r = minRow; r <= maxRow; r++) { const $row = $(allTrs[r]); const $tdsInRow = $row.find('td.cpp-cuaderno-td-nota'); for (let c = minColRel; c <= maxColRel; c++) { if (c < $tdsInRow.length) { const $td = $($tdsInRow[c]); const $inputInCell = $td.find('.cpp-input-nota'); if ($inputInCell.length) { $inputInCell.addClass('cpp-cell-selected'); this.currentSelectedInputs.push($inputInCell[0]); } } } } },
        handleCellMouseDown: function(e) { const clickedInput = this; const self = cpp.cuaderno; if (e.shiftKey && self.selectionStartCellInput) { self.updateSelectionRange(self.selectionStartCellInput, clickedInput); e.preventDefault(); } else { if (self.currentSelectedInputs.length > 1 || (self.currentSelectedInputs.length === 1 && self.currentSelectedInputs[0] !== clickedInput)) { self.clearCellSelection(); } self.selectionStartCellInput = clickedInput; if (!$(clickedInput).hasClass('cpp-cell-selected')) { if (!(self.currentSelectedInputs.length === 1 && self.currentSelectedInputs[0] === clickedInput)) { self.clearCellSelection(); } $(clickedInput).addClass('cpp-cell-selected'); self.currentSelectedInputs = [clickedInput]; } } let dragHasStarted = false; $(document).off('mousemove.cppCellSelection mouseup.cppCellSelection'); $(document).on('mousemove.cppCellSelection', function(moveEvent) { if (!self.selectionStartCellInput) { return; } if (!dragHasStarted) { dragHasStarted = true; self.isDraggingSelection = true; $('body').addClass('cpp-no-text-select'); } if (self.isDraggingSelection) { moveEvent.preventDefault(); let $hoveredTd = $(moveEvent.target).closest('td.cpp-cuaderno-td-nota'); if ($hoveredTd.length) { let hoveredInput = $hoveredTd.find('.cpp-input-nota')[0]; if (hoveredInput) { self.updateSelectionRange(self.selectionStartCellInput, hoveredInput); } } } }); $(document).on('mouseup.cppCellSelection', function(upEvent) { if (dragHasStarted) { $('body').removeClass('cpp-no-text-select'); } self.isDraggingSelection = false; $(document).off('mousemove.cppCellSelection mouseup.cppCellSelection'); }); },
        handleCopyCells: function(e) { if (cpp.cuaderno.currentSelectedInputs && cpp.cuaderno.currentSelectedInputs.length > 0) { let minRow = Infinity, maxRow = -Infinity, minCol = Infinity, maxCol = -Infinity; const cellData = []; const $tbody = $('.cpp-cuaderno-tabla tbody'); $(cpp.cuaderno.currentSelectedInputs).each(function() { const $input = $(this); const $td = $input.closest('td'); const $tr = $td.closest('tr'); const r = $tbody.find('tr:visible').index($tr); const c = $tr.find('td.cpp-cuaderno-td-nota').index($td); if (r !== -1 && c !== -1) { minRow = Math.min(minRow, r); maxRow = Math.max(maxRow, r); minCol = Math.min(minCol, c); maxCol = Math.max(maxCol, c); cellData.push({ row: r, col: c, value: $input.val() }); } }); if (cellData.length === 0) return; const numRows = maxRow - minRow + 1; const numCols = maxCol - minCol + 1; const dataMatrix = Array(numRows).fill(null).map(() => Array(numCols).fill('')); cellData.forEach(cell => { dataMatrix[cell.row - minRow][cell.col - minCol] = cell.value; }); const tsvString = dataMatrix.map(row => row.join('\t')).join('\n'); if (e.originalEvent && e.originalEvent.clipboardData) { e.originalEvent.clipboardData.setData('text/plain', tsvString); e.preventDefault(); } } },
        handlePasteCells: function(e) { e.preventDefault(); const self = cpp.cuaderno; const $startInput = $(this); const $startTd = $startInput.closest('td'); const $startTr = $startInput.closest('tr'); const $tbody = $('.cpp-cuaderno-tabla tbody'); const startRowVisibleIndex = $tbody.find('tr:visible').index($startTr); const startColVisibleIndex = $startTr.find('td.cpp-cuaderno-td-nota').index($startTd); if (startRowVisibleIndex === -1 || startColVisibleIndex === -1) { return; } let pastedData = ''; if (e.originalEvent && e.originalEvent.clipboardData) { pastedData = e.originalEvent.clipboardData.getData('text/plain'); } else if (window.clipboardData) { pastedData = window.clipboardData.getData('Text'); } if (!pastedData) return; const rows = pastedData.split(/\r\n|\n|\r/); self.clearCellSelection(); const $allVisibleTrs = $tbody.find('tr:visible'); const newSelectedInputs = []; for (let i = 0; i < rows.length; i++) { const cells = rows[i].split('\t'); const targetRowIndex = startRowVisibleIndex + i; if (targetRowIndex >= $allVisibleTrs.length) break; const $targetTr = $($allVisibleTrs[targetRowIndex]); const $targetTdsNotas = $targetTr.find('td.cpp-cuaderno-td-nota'); for (let j = 0; j < cells.length; j++) { const targetColIndex = startColVisibleIndex + j; if (targetColIndex >= $targetTdsNotas.length) break; const $targetTd = $($targetTdsNotas[targetColIndex]); const $targetInput = $targetTd.find('.cpp-input-nota'); if ($targetInput.length) { const pastedValue = cells[j]; $targetInput.val(pastedValue); newSelectedInputs.push($targetInput[0]); const mockEvent = { type: 'paste', target: $targetInput[0] }; self.guardarNotaDesdeInput.call($targetInput[0], mockEvent, function(success, saved) {}); } } } if (newSelectedInputs.length > 0) { self.currentSelectedInputs = newSelectedInputs; $(newSelectedInputs).addClass('cpp-cell-selected'); } },
        handleClickAlumnoCell: function(e) {
            e.preventDefault();
            const $td = $(this);
            const $tr = $td.closest('tr');
            const alumnoId = $tr.data('alumno-id');

            if (!alumnoId) {
                return;
            }

            $('.cpp-main-tab-link[data-tab="alumnos"]').trigger('click');

            setTimeout(() => {
                if (cpp.alumnos && typeof cpp.alumnos.displayAlumnoFicha === 'function') {
                    cpp.alumnos.displayAlumnoFicha(alumnoId);
                    const $fichaContainer = $('#cpp-alumnos-view-main');
                    if ($fichaContainer.length) {
                        $('html, body').animate({
                            scrollTop: $fichaContainer.offset().top - 100
                        }, 300);
                    }
                }
            }, 150);
        },
        handleClickNotaFinalHeader: function(e) { if (e.target !== this && $(e.target).closest(this).length) { if ($(e.target).is('button, a, input') || $(e.target).closest('button, a, input').length) { return; } } e.preventDefault(); if (!cpp.currentClaseIdCuaderno) { alert('Por favor, selecciona una clase primero.'); return; } if (cpp.modals && cpp.modals.clase && typeof cpp.modals.clase.showParaEditar === 'function') { cpp.modals.clase.showParaEditar(null, true, cpp.currentClaseIdCuaderno); } },

        handleFinalGradeSort: function(e) {
            e.preventDefault();
            e.stopPropagation();
            const self = cpp.cuaderno;
            let nextSortState;
            let sortOrderForAjax;

            if (self.finalGradeSortState === 'none') {
                nextSortState = 'desc';
                sortOrderForAjax = 'nota_desc';
            } else if (self.finalGradeSortState === 'desc') {
                nextSortState = 'asc';
                sortOrderForAjax = 'nota_asc';
            } else { // asc
                nextSortState = 'none';
                sortOrderForAjax = $('#cpp-a1-sort-students-btn').attr('data-sort') || 'apellidos';
            }
            self.finalGradeSortState = nextSortState;

            if (cpp.currentClaseIdCuaderno) {
                const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                self.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId, sortOrderForAjax);
            }
        },

        toggleHighlightFailed: function(e) {
            e.preventDefault();
            e.stopPropagation();
            const self = this;
            self.failedStudentsHighlighted = !self.failedStudentsHighlighted;
            const $button = $('#cpp-final-grade-highlight-btn');
            const $rows = $('.cpp-cuaderno-tabla tbody tr[data-nota-final]');

            $button.toggleClass('active', self.failedStudentsHighlighted);

            if (self.failedStudentsHighlighted) {
                $rows.each(function() {
                    const $row = $(this);
                    const finalGrade = parseFloat($row.data('nota-final'));
                    if (!isNaN(finalGrade) && finalGrade < self.notaAprobado) {
                        $row.addClass('cpp-fila-suspenso');
                    } else {
                        $row.removeClass('cpp-fila-suspenso');
                    }
                });
            } else {
                $rows.removeClass('cpp-fila-suspenso');
            }
        },

        togglePinColumn: function(colType) {
            const storageKey = colType === 'final' ? 'cpp_pin_nota_final' : 'cpp_pin_alumno';
            let isPinned = true;
            if (typeof localStorage !== 'undefined') {
                const storedVal = localStorage.getItem(storageKey);
                if (storedVal !== null) {
                    isPinned = storedVal === 'true';
                }
            }
            const newPinned = !isPinned;
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(storageKey, newPinned ? 'true' : 'false');
            }
            this.applyPinnedColumnsState();
        },

        applyPinnedColumnsState: function() {
            const $tabla = $('.cpp-cuaderno-tabla');
            if (!$tabla.length) return;

            let isFinalPinned = true;
            let isAlumnoPinned = true;

            if (typeof localStorage !== 'undefined') {
                const storedFinal = localStorage.getItem('cpp_pin_nota_final');
                if (storedFinal !== null) isFinalPinned = storedFinal === 'true';

                const storedAlumno = localStorage.getItem('cpp_pin_alumno');
                if (storedAlumno !== null) isAlumnoPinned = storedAlumno === 'true';
            }

            $tabla.toggleClass('is-unpinned-final', !isFinalPinned);
            $('#cpp-final-grade-pin-btn').toggleClass('active', isFinalPinned);

            $tabla.toggleClass('is-unpinned-alumno', !isAlumnoPinned);
            $('#cpp-a1-pin-alumno-btn').toggleClass('active', isAlumnoPinned);
        },

        handleMainTabSwitch: function($tab) {
            const tabName = $tab.data('tab');

            if ($tab.hasClass('active') && !$tab.hasClass('cpp-main-tab-right')) {
                return;
            }

            const isRightTab = ['actividades', 'semana', 'horario', 'alumnos', 'resumen'].includes(tabName);

            $('#cpp-alumnos-top-bar-actions').hide();
            $('#cpp-semana-top-bar-actions').hide();
            $('#cpp-actividades-top-bar-actions').hide();
            $('#cpp-semana-header-nav').hide();
            $('#cpp-fullscreen-tab-title').show();

            if (tabName === 'alumnos') {
                $('#cpp-alumnos-top-bar-actions').css('display', 'flex');
            } else if (tabName === 'actividades') {
                $('#cpp-actividades-top-bar-actions').css('display', 'flex');
            } else if (tabName === 'semana') {
                $('#cpp-semana-top-bar-actions').css('display', 'block');
                $('#cpp-semana-header-nav').css('display', 'flex');
                $('#cpp-fullscreen-tab-title').hide();
            }

            if (isRightTab) {
                const $content = $('#cpp-main-tab-' + tabName);
                const $fullscreenContent = $('#cpp-fullscreen-tab-content');
                const $fullscreenContainer = $('#cpp-fullscreen-tab-container');

                if ($content.length && $fullscreenContent.length) {
                    $fullscreenContent.empty();
                    $fullscreenContent.append($content.addClass('active'));

                    if (tabName !== 'semana') {
                        $('#cpp-fullscreen-tab-title').text($tab.text());
                    }

                    $('#cpp-cuaderno-main-content').hide();
                    $fullscreenContainer.show();
                    $('body').addClass('cpp-fullscreen-active');
                }
            } else {
                this.lastActiveTab = tabName;
                $('.cpp-main-tab-link').removeClass('active');
                $('.cpp-main-tab-content').removeClass('active');
                $tab.addClass('active');
                $('#cpp-main-tab-' + tabName).addClass('active');
            }

            try {
                localStorage.setItem('cpp_last_opened_tab', tabName);
            } catch (e) {
                console.warn("No se pudo guardar la última pestaña abierta en localStorage:", e);
            }

            const globalEvalId = $('#cpp-global-evaluacion-selector').val();
            const isProgramadorTab = ['programacion', 'semana', 'horario'].includes(tabName);

            if (tabName === 'alumnos') {
                if (cpp.alumnos && typeof cpp.alumnos.enter === 'function') {
                    cpp.alumnos.enter();
                }
            } else if (isProgramadorTab) {
                if (!this.programadorInicializado) {
                    if (typeof CppProgramadorApp !== 'undefined' && typeof CppProgramadorApp.init === 'function') {
                        if (cpp.currentClaseIdCuaderno) {
                            CppProgramadorApp.init(cpp.currentClaseIdCuaderno);
                            this.programadorInicializado = true;
                        } else {
                            $('#cpp-main-tab-programacion, #cpp-main-tab-semana, #cpp-main-tab-horario').html('<p class="cpp-empty-panel">Por favor, selecciona una clase primero.</p>');
                        }
                    } else {
                        $('#cpp-main-tab-programacion, #cpp-main-tab-semana, #cpp-main-tab-horario').html('<p class="cpp-empty-panel" style="color:red;">Error al cargar el componente del programador.</p>');
                    }
                }

                if (globalEvalId === 'final') {
                    if (typeof CppProgramadorApp !== 'undefined') {
                        CppProgramadorApp.currentEvaluacionId = 'final';
                        CppProgramadorApp.renderProgramacionTab();
                    }
                } else {
                    if (typeof CppProgramadorApp !== 'undefined' && typeof CppProgramadorApp.loadClass === 'function') {
                        const claseNoCoincide = !CppProgramadorApp.currentClase || CppProgramadorApp.currentClase.id != cpp.currentClaseIdCuaderno;
                        const evaluacionNoCoincide = CppProgramadorApp.currentEvaluacionId != globalEvalId;

                        if (claseNoCoincide || evaluacionNoCoincide) {
                            CppProgramadorApp.loadClass(cpp.currentClaseIdCuaderno, globalEvalId);
                        }
                    }
                }

                if (tabName === 'semana' && typeof CppProgramadorApp !== 'undefined' && typeof CppProgramadorApp.renderSemanaTab === 'function') {
                    CppProgramadorApp.renderSemanaTab();
                }

                // Asegurar que las acciones masivas se actualicen al entrar en pestañas del programador
                if (typeof CppProgramadorApp !== 'undefined' && typeof CppProgramadorApp.updateBulkActionsUI === 'function') {
                    setTimeout(() => { CppProgramadorApp.updateBulkActionsUI(); }, 50);
                }
            } else if (tabName === 'cuaderno') {
                const activeEvalInCuaderno = $('#cpp-cuaderno-contenido').attr('data-active-eval');
                const evalChanged = cpp.currentClaseIdCuaderno && activeEvalInCuaderno && activeEvalInCuaderno != globalEvalId;

                if (evalChanged || this.isDirty) {
                    const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                    this.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, globalEvalId);
                    this.isDirty = false;
                }
            } else if (tabName === 'actividades') {
                if (cpp.actividades && typeof cpp.actividades.render === 'function') {
                    cpp.actividades.render();
                }
            } else if (tabName === 'resumen') {
                if (window.cppResumenApp && typeof window.cppResumenApp.render === 'function') {
                    window.cppResumenApp.render();
                } else {
                    $('#cpp-main-tab-resumen').html('<p class="cpp-empty-panel" style="color:red;">Error al cargar el componente de resumen.</p>');
                }
            }
        }
    };

})(jQuery);