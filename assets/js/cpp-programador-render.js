// /assets/js/cpp-programador-render.js
// Pintado de las pestañas Programación y Horario, y actividades de cada sesión.
// Forma parte de CppProgramadorApp (definido en cpp-programador.js); se carga después de él.

(function($) {
    'use strict';

    Object.assign(window.CppProgramadorApp, {
    makeSesionesSortable() {
        const list = document.querySelector('.cpp-sesiones-list-detailed');
        if (list) {
            if ($(list).data('ui-sortable')) {
                $(list).sortable('destroy');
            }

            $(list).sortable({
                handle: '.cpp-sesion-handle',
                items: 'li:not(.cpp-sesion-fijada-item)',
                cancel: '.cpp-sesion-fijada-item',
                placeholder: 'cpp-sesion-placeholder',
                start: (event, ui) => {
                    ui.placeholder.height(ui.item.height());
                },
                update: (event, ui) => {
                    // Obtener el orden real basándose en la posición en el DOM,
                    // incluyendo las sesiones fijadas que no se han movido.
                    const newOrder = Array.from(list.querySelectorAll('.cpp-sesion-list-item'))
                        .map(el => el.dataset.sesionId);
                    this.saveSesionOrder(newOrder);
                }
            }).disableSelection();

            // Mensaje informativo al intentar mover una sesión fijada
            $(list).find('.cpp-sesion-fijada-item .cpp-sesion-handle').off('click.fijada').on('click.fijada', (e) => {
                if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                    cpp.utils.showToast('Esta sesión está fijada. Desfíjala para poder moverla.', 'error');
                } else {
                    alert('Esta sesión está fijada. Desfíjala para poder moverla.');
                }
            });
        }
    },
    makeActividadesSortable() {
        const list = document.querySelector('.cpp-actividades-list');
        if (list) {
            $(list).sortable({
                placeholder: 'cpp-actividad-placeholder',
                update: (event, ui) => {
                    const newOrder = $(event.target).sortable('toArray', { attribute: 'data-actividad-id' });
                    this.saveActividadesOrder(this.currentSesion.id, newOrder);
                }
            }).disableSelection();
        }
    },
    render() {
        if (!this.currentClase) { this.tabContents.programacion.innerHTML = '<p class="cpp-empty-panel">Cargando...</p>'; return; }
        this.renderProgramacionTab();
        this.renderHorarioTab();
    },
    renderProgramacionTab() {
        if (!this.tabContents.programacion) return;
        const content = this.tabContents.programacion;
        if (!this.currentClase) {
            content.innerHTML = '<p>Selecciona una clase para ver la programación.</p>';
            return;
        }

        // --- AÑADIDO: Manejar el caso especial de "Evaluación Final" ---
        if (this.currentEvaluacionId === 'final') {
            content.innerHTML = `
                <div class="cpp-no-alumnos-container cpp-no-sesiones-container">
                    <div class="cpp-no-alumnos-emoji">🤖</div>
                    <h3 class="cpp-no-alumnos-titulo">¡Vista solo para robots!</h3>
                    <p class="cpp-no-alumnos-texto">La Evaluación Final se calcula automáticamente y no necesita que planifiques sesiones. ¡Relájate y deja que la magia de las mates haga su trabajo! ✨</p>
                </div>
            `;
            return;
        }

        let startDate = '', startEvalId = null;
        const currentEval = this.currentClase.evaluaciones.find(e => e.id == this.currentEvaluacionId);
        if (currentEval) {
            startDate = currentEval.start_date || '';
            startEvalId = currentEval.start_evaluacion_id || null;
        }

        const startType = startEvalId ? 'after' : 'date';

        // Construir opciones de evaluaciones para el modo "A continuación de..."
        const otherEvals = (this.currentClase.evaluaciones || []).filter(e => e.id != this.currentEvaluacionId && e.nombre_evaluacion !== 'Evaluación Final');
        let otherEvalOptions = '<option value="">-- Selecciona evaluación --</option>';
        otherEvals.forEach(e => {
            const selected = (startEvalId && startEvalId == e.id) ? 'selected' : '';
            otherEvalOptions += `<option value="${e.id}" ${selected}>${this.escapeHtml(e.nombre_evaluacion)}</option>`;
        });

        const sesionesFiltradas = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);

        const isSesionSelected = this.currentSesion !== null;
        let controlsHTML = `
            <div class="cpp-programacion-controls">
                <div class="cpp-programacion-main-controls" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <label style="font-weight: 600;">Inicio:</label>
                    <select id="cpp-start-type-selector" style="padding: 4px 8px; border-radius: 4px; border: 1px solid #ccc;" ${!this.currentEvaluacionId ? 'disabled' : ''}>
                        <option value="date" ${startType === 'date' ? 'selected' : ''}>Fecha concreta</option>
                        <option value="after" ${startType === 'after' ? 'selected' : ''}>A continuación de...</option>
                    </select>
                    <div id="cpp-start-date-input-container" style="display: ${startType === 'date' ? 'inline-block' : 'none'};">
                        <input type="date" id="cpp-start-date-selector" value="${startDate}" ${!this.currentEvaluacionId ? 'disabled' : ''}>
                    </div>
                    <div id="cpp-start-eval-input-container" style="display: ${startType === 'after' ? 'inline-block' : 'none'};">
                        <select id="cpp-start-eval-selector" style="padding: 4px 8px; border-radius: 4px; border: 1px solid #ccc;" ${!this.currentEvaluacionId ? 'disabled' : ''}>
                            ${otherEvalOptions}
                        </select>
                    </div>
                </div>
                <div class="cpp-programacion-action-controls">
                    <button id="cpp-add-sesion-toolbar-btn" class="cpp-btn cpp-btn-secondary" ${!isSesionSelected ? 'disabled' : ''} title="Añadir sesión debajo de la seleccionada">
                        <span class="dashicons dashicons-plus-alt2"></span>
                    </button>
                    <button id="cpp-delete-sesion-toolbar-btn" class="cpp-btn cpp-btn-secondary" ${!isSesionSelected ? 'disabled' : ''} title="Eliminar la sesión seleccionada">
                        <span class="dashicons dashicons-trash"></span>
                    </button>
                    <button id="cpp-fijar-sesion-toolbar-btn" class="cpp-btn cpp-btn-secondary" ${!isSesionSelected ? 'disabled' : ''} title="Fijar fecha">
                        <span class="dashicons dashicons-admin-post"></span>
                    </button>
                    <button id="cpp-simbolo-sesion-toolbar-btn" class="cpp-btn cpp-btn-secondary" ${!isSesionSelected ? 'disabled' : ''} title="Asignar o cambiar símbolo">
                        <span class="dashicons dashicons-star-filled"></span>
                    </button>
                    <button id="cpp-import-programacion-toolbar-btn" class="cpp-btn cpp-btn-secondary" title="Importar programación de otra clase">
                        <span class="dashicons dashicons-download"></span>
                    </button>
                </div>
                <div id="cpp-sesion-bulk-actions" class="hidden"></div>
            </div>`;
        let layoutHTML;

        if (sesionesFiltradas.length === 0) {
            layoutHTML = `
                <div class="cpp-no-alumnos-container cpp-no-sesiones-container">
                    <div class="cpp-no-alumnos-emoji">📅</div>
                    <h3 class="cpp-no-alumnos-titulo">Planifica tu curso</h3>
                    <p class="cpp-no-alumnos-texto">Aún no has añadido ninguna sesión a esta evaluación. Crea tu primera sesión para empezar a organizar tus clases.</p>
                    <div class="cpp-no-alumnos-actions" style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                        <button class="cpp-btn cpp-btn-primary cpp-add-sesion-btn" ${!this.currentEvaluacionId ? 'disabled' : ''}>
                            <span class="dashicons dashicons-plus"></span> Añadir primera sesión
                        </button>
                        <button class="cpp-btn cpp-btn-secondary cpp-import-programacion-btn">
                            <span class="dashicons dashicons-download"></span> Importar programación
                        </button>
                    </div>
                </div>
            `;
        } else {
            layoutHTML = `<div class="cpp-programacion-layout"><div class="cpp-programacion-left-col"><ul class="cpp-sesiones-list-detailed">${this.renderSesionList()}</ul></div><div class="cpp-programacion-right-col" id="cpp-programacion-right-col">${this.renderProgramacionTabRightColumn()}</div></div>`;
        }

        // --- AÑADIDO: Aviso de falta de fecha de inicio o horario ---
        let alertHTML = '';
        let hasStartConfig = false;
        let startConfigWarning = '';

        if (currentEval) {
            if (currentEval.start_evaluacion_id) {
                const parentEval = this.currentClase.evaluaciones.find(e => e.id == currentEval.start_evaluacion_id);
                const parentName = parentEval ? parentEval.nombre_evaluacion : 'la evaluación seleccionada';
                const parentSessions = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == currentEval.start_evaluacion_id && !!s.fecha_calculada);
                if (!parentEval) {
                    startConfigWarning = 'La evaluación de la que depende esta evaluación ya no existe.';
                } else if (parentSessions.length === 0) {
                    startConfigWarning = `Esta evaluación iniciará a continuación de <strong>${this.escapeHtml(parentName)}</strong>, pero esa evaluación aún no tiene sesiones con fecha calculada.`;
                } else {
                    hasStartConfig = true;
                }
            } else if (currentEval.start_date) {
                hasStartConfig = true;
            }
        }

        const hasSchedule = this.config.horario && Object.values(this.config.horario).some(daySlots =>
            Object.values(daySlots).some(slot => slot.claseId == String(this.currentClase.id))
        );

        if (!hasStartConfig || !hasSchedule) {
            let alertMsg = '';
            if (startConfigWarning) {
                alertMsg = startConfigWarning;
            } else if (!hasStartConfig && !hasSchedule) {
                alertMsg = 'Es necesario establecer una <strong>fecha de inicio</strong> y configurar el <strong>horario</strong> para calcular las fechas de las sesiones.';
            } else if (!hasStartConfig) {
                alertMsg = 'Es necesario establecer una <strong>fecha de inicio</strong> para calcular las fechas de las sesiones.';
            } else {
                alertMsg = 'Es necesario configurar el <strong>horario</strong> para esta clase para calcular las fechas de las sesiones.';
            }
            alertHTML = `<div class="cpp-programacion-alert-sticky">${alertMsg}</div>`;
        }

        content.innerHTML = controlsHTML + alertHTML + layoutHTML;
        if (sesionesFiltradas.length > 0) {
            this.makeSesionesSortable();
        }

        // Si se acaba de añadir una sesión (por ejemplo, desde el mensaje de "no hay sesiones")
        // el render se llama de nuevo. Verificamos si hay que enfocar el título.
        if (this.currentSesion && this.currentSesion.titulo === 'Nueva Sesión') {
            const titleElement = document.querySelector(`.cpp-sesion-detail-title[data-field="titulo"]`);
            if (titleElement) {
                setTimeout(() => {
                    titleElement.focus();
                    const range = document.createRange();
                    const sel = window.getSelection();
                    range.selectNodeContents(titleElement);
                    sel.removeAllRanges();
                    sel.addRange(range);
                }, 100);
            }
        }

        if (this.currentSesion) {
            this.makeActividadesSortable();
        }
        this.updateBulkActionsUI();

        // Scroll to selected session only if it's a new one, handled in addInlineSesion
    },
    renderSingleSesionItemHTML(s, index) {
        const fijadaIconHTML = s.fecha_fijada ? `<span class="cpp-sesion-fijada-icon" title="Fecha fijada: ${this.formatSessionDate(s.fecha_fijada, { day: 'numeric', month: 'long', year: 'numeric' })}">📌</span>` : '';
        const fechaMostrada = this.formatSessionDate(s.fecha_calculada, { weekday: 'short', day: 'numeric', month: 'short' });

        const titleHTML = fechaMostrada
            ? `${s.titulo}<br><small class="cpp-sesion-date">${fechaMostrada} ${fijadaIconHTML}</small>`
            : s.titulo;

        const isChecked = this.selectedSesiones.includes(s.id.toString());
        const today = new Date();
        const todayYMD = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
        const isToday = s.fecha_calculada === todayYMD;
        const todayClass = isToday ? 'cpp-sesion-hoy' : '';
        const fijadaClass = s.fecha_fijada ? 'cpp-sesion-fijada-item' : '';

        const simboloData = (s.simbolo_id && this.simbolos && this.simbolos[s.simbolo_id]) ? this.simbolos[s.simbolo_id] : null;
        const simboloHTML = simboloData ? `<span class="cpp-sesion-simbolo">${simboloData.simbolo}</span>` : '';
        const simboloTitle = simboloData ? simboloData.leyenda : '';

        return `
        <li class="cpp-sesion-list-item ${this.currentSesion && s.id == this.currentSesion.id ? 'active' : ''} ${todayClass} ${fijadaClass}" data-sesion-id="${s.id}">
            <input type="checkbox" class="cpp-sesion-checkbox" data-sesion-id="${s.id}" ${isChecked ? 'checked' : ''}>
            <span class="cpp-sesion-handle">⠿</span>
            <span class="cpp-sesion-number">${index + 1}.</span>
            <span class="cpp-sesion-title">${titleHTML}</span>
            <div class="cpp-sesion-simbolo-container" title="${simboloTitle}">
                ${simboloHTML}
            </div>
        </li>`;
    },

    renderSesionList() {
        const sesionesFiltradas = this.sesiones
            .filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId)
            .sort((a, b) => {
                if (!a.fecha_calculada) return 1;
                if (!b.fecha_calculada) return -1;
                const dateA = new Date(a.fecha_calculada);
                const dateB = new Date(b.fecha_calculada);
                if (dateA - dateB !== 0) return dateA - dateB;
                return (a.hora_calculada || '').localeCompare(b.hora_calculada || '');
            });

        if (sesionesFiltradas.length === 0) return '';

        return sesionesFiltradas.map((s, index) => this.renderSingleSesionItemHTML(s, index)).join('');
    },
    renderProgramacionTabRightColumn() {
        if (!this.currentSesion) return '<p class="cpp-empty-panel">Selecciona una sesión para ver su contenido.</p>';

        const fechaMostrada = this.formatSessionDate(this.currentSesion.fecha_calculada, { day: 'numeric', month: 'long', year: 'numeric' });

        const notasHorarioHTML = this.currentSesion.notas_horario
            ? `<div class="cpp-sesion-detail-notas">${this.currentSesion.notas_horario.replace(/\n/g, '<br>')}</div>`
            : '';

        const headerHTML = `
            <div class="cpp-sesion-detail-header">
                <h3 class="cpp-sesion-detail-title" data-field="titulo" contenteditable="true">${this.currentSesion.titulo}</h3>
                <div class="cpp-sesion-detail-meta">
                    ${fechaMostrada ? `<span class="cpp-sesion-detail-date-badge"><span class="dashicons dashicons-calendar-alt"></span> ${fechaMostrada}</span>` : ''}
                    ${notasHorarioHTML}
                </div>
            </div>`;

        return `<div class="cpp-sesion-detail-container" data-sesion-id="${this.currentSesion.id}">
                    ${headerHTML}
                    <div class="cpp-sesion-detail-section"><h4>Descripción</h4><div class="cpp-sesion-detail-content" data-field="descripcion" contenteditable="true">${this.currentSesion.descripcion || ''}</div></div>
                    <div class="cpp-sesion-detail-section"><h4>Objetivos</h4><div class="cpp-sesion-detail-content" data-field="objetivos" contenteditable="true">${this.currentSesion.objetivos || ''}</div></div>
                    <div class="cpp-sesion-detail-section"><h4>Recursos</h4><div class="cpp-sesion-detail-content" data-field="recursos" contenteditable="true">${this.currentSesion.recursos || ''}</div></div>
                    ${this.renderActividadesSection(this.currentSesion)}
                    <div class="cpp-sesion-detail-section"><h4>Seguimiento</h4><div class="cpp-sesion-detail-content" data-field="seguimiento" contenteditable="true">${this.currentSesion.seguimiento || ''}</div></div>
                </div>`;
    },

    renderActividadesSection(sesion) {
        const actividades = sesion.actividades_programadas || [];
        let listItems = actividades.map(act => this.renderActividadItem(act)).join('');
        return `
            <div class="cpp-sesion-detail-section">
                <h4>Actividades</h4>
                <ul class="cpp-actividades-list">${listItems}</ul>
                <div class="cpp-add-activity-buttons-container">
                    <button id="cpp-add-actividad-no-evaluable-btn" class="cpp-btn" data-sesion-id="${sesion.id}">+ Añadir Tarea/Actividad no evaluable</button>
                    <button id="cpp-add-actividad-evaluable-btn" class="cpp-btn cpp-btn-primary" data-sesion-id="${sesion.id}">+ Añadir Actividad Evaluable</button>
                </div>
            </div>
        `;
    },

    renderActividadItem(actividad) {
        const isEvaluable = actividad.tipo === 'evaluable';
        const deleteIconSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11H7v-2h10v2z"/></svg>';
        const editIconSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z"/></svg>';

        const toggleEvaluableIconHTML = isEvaluable
            ? '<span class="dashicons dashicons-clipboard" style="color: #666; font-size: 20px; width: 20px; height: 20px;"></span>'
            : '<span class="dashicons dashicons-calculator" style="color: #28a745; font-size: 20px; width: 20px; height: 20px;"></span>';

        let actionsHTML = `<button class="cpp-toggle-evaluable-btn" data-actividad-id="${actividad.id}" data-tipo="${actividad.tipo}" title="${isEvaluable ? 'Convertir en Tarea (No Evaluable)' : 'Convertir en Actividad Evaluable'}">${toggleEvaluableIconHTML}</button>`;

        if (isEvaluable) {
            actionsHTML += `<button class="cpp-edit-evaluable-btn" data-actividad-id="${actividad.id}" title="Editar en Cuaderno">${editIconSVG}</button>`;
        } else {
            actionsHTML += `<button class="cpp-edit-no-evaluable-btn" data-actividad-id="${actividad.id}" title="Editar">${editIconSVG}</button>`;
        }

        actionsHTML += `<button class="cpp-delete-actividad-btn" data-actividad-id="${actividad.id}" data-tipo="${actividad.tipo}" title="Eliminar">
                            ${deleteIconSVG}
                        </button>`;

        return `
            <li class="cpp-actividad-item ${isEvaluable ? 'evaluable' : 'no-evaluable'}" data-actividad-id="${actividad.id}" data-tipo="${actividad.tipo}">
                <span class="cpp-actividad-handle">⠿</span>
                <span class="cpp-actividad-titulo" contenteditable="${!isEvaluable}" data-actividad-id="${actividad.id}">${actividad.titulo}</span>
                <div class="cpp-actividad-actions">
                    ${actionsHTML}
                </div>
            </li>
        `;
    },

    addNonEvaluableActividad(sesionId) {
        const newActividadData = {
            sesion_id: sesionId,
            titulo: 'Nueva tarea...',
        };
        const data = new URLSearchParams({
            action: 'cpp_save_programador_actividad',
            nonce: cppFrontendData.nonce,
            actividad: JSON.stringify(newActividadData)
        });

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success && result.data && result.data.actividad) {
                    const newActividad = result.data.actividad;
                    if (!this.currentSesion.actividades_programadas) {
                        this.currentSesion.actividades_programadas = [];
                    }
                    this.currentSesion.actividades_programadas.push(newActividad);
                    const list = document.querySelector('.cpp-actividades-list');
                    if (list) {
                        list.insertAdjacentHTML('beforeend', this.renderActividadItem(newActividad));
                    }

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Tarea añadida.');
                    }

                    // Usar un timeout algo mayor para asegurar que el blur/save del título de sesión (si venía de ahí)
                    // termine de procesarse y no robe el foco después.
                    setTimeout(() => {
                        const newElement = document.querySelector(`.cpp-actividad-titulo[data-actividad-id="${newActividad.id}"]`);
                        if (newElement) {
                            newElement.focus();
                            // Selección forzada del texto
                            const range = document.createRange();
                            range.selectNodeContents(newElement);
                            const sel = window.getSelection();
                            sel.removeAllRanges();
                            sel.addRange(range);

                            // Asegurar que el elemento es visible
                            newElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }
                    }, 300);
                } else {
                    this.showNotification(result.data.message || 'Error al añadir la tarea.', 'error');
                }
            })
            .finally(() => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },

    addEvaluableActividad(sesionId) {
        const currentEval = this.currentClase.evaluaciones.find(e => e.id == this.currentEvaluacionId);
        if (!currentEval) {
            this.showNotification('No se puede añadir una actividad evaluable sin una evaluación seleccionada.', 'error');
            return;
        }

        if (cpp.modals && cpp.modals.actividades && typeof cpp.modals.actividades.mostrarAnadir === 'function') {
            const calculatedDate = this.calculateDateForSesion(sesionId);
            cpp.modals.actividades.mostrarAnadir(sesionId, calculatedDate);
        } else {
            this.showNotification('Error: El módulo de modales no está disponible.', 'error');
        }
    },

    editEvaluableActividad(actividadId) {
        const data = new URLSearchParams({
            action: 'cpp_get_evaluable_activity_data',
            nonce: cppFrontendData.nonce,
            actividad_id: actividadId
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.modals && cpp.modals.actividades && typeof cpp.modals.actividades.cargarConDatos === 'function') {
                        cpp.modals.actividades.cargarConDatos(result.data);
                    } else {
                        this.showNotification('Error: El módulo de modales no está disponible.', 'error');
                    }
                } else {
                    this.showNotification(result.data.message || 'Error al cargar los datos de la actividad.', 'error');
                }
            });
    },

    editNonEvaluableActividad(actividadId) {
        const titleElement = document.querySelector(`.cpp-actividad-titulo[data-actividad-id="${actividadId}"]`);
        if (titleElement) {
            titleElement.focus();
            const range = document.createRange();
            const sel = window.getSelection();
            range.selectNodeContents(titleElement);
            sel.removeAllRanges();
            sel.addRange(range);
        }
    },

    deleteActividad(actividadId, tipo) {
        let confirmMessage = '¿Seguro que quieres eliminar esta actividad?';
        let action = '';

        if (tipo === 'evaluable') {
            confirmMessage = 'Esta acción eliminará la actividad del Cuaderno y de la Programación, junto con todas las notas asociadas. ¿Estás seguro?';
            action = 'cpp_eliminar_actividad';
        } else {
            action = 'cpp_delete_programador_actividad';
        }

        if (!confirm(confirmMessage)) return;

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        const data = new URLSearchParams({
            action: action,
            nonce: cppFrontendData.nonce,
            actividad_id: actividadId
        });
        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Actividad eliminada.');
                    } else {
                        this.showNotification('Actividad eliminada.');
                    }

                    if (this.currentSesion && this.currentSesion.actividades_programadas) {
                        const index = this.currentSesion.actividades_programadas.findIndex(a => a.id == actividadId);
                        if (index > -1) {
                            this.currentSesion.actividades_programadas.splice(index, 1);
                        }
                    }
                    const item = document.querySelector(`.cpp-actividad-item[data-actividad-id="${actividadId}"]`);
                    if (item) {
                        item.remove();
                    }
                    if (tipo === 'evaluable') {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                } else {
                    this.showNotification(result.data.message || 'Error al eliminar la actividad.', 'error');
                }
            })
            .finally(() => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },

    updateActividadTitle(element, actividadId) {
        const newTitle = element.textContent.trim();
        const actividad = this.currentSesion.actividades_programadas.find(a => a.id == actividadId);
        if (!actividad || newTitle === actividad.titulo) return;

        const oldTitle = actividad.titulo;
        actividad.titulo = newTitle;

        const updatedActividad = { ...actividad, titulo: newTitle };
        const data = new URLSearchParams({
            action: 'cpp_save_programador_actividad',
            nonce: cppFrontendData.nonce,
            actividad: JSON.stringify(updatedActividad)
        });

        // No mostramos spinner para evitar perder clics externos
        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Título guardado.');
                    } else {
                        this.showNotification('Título guardado.');
                    }
                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                } else {
                    this.showNotification(result.data.message || 'Error al guardar.', 'error');
                    element.textContent = oldTitle;
                    actividad.titulo = oldTitle;
                }
            })
            .finally(() => {
                // No spinner to hide
            });
    },

    addActivityToCurrentSession(actividad) {
        if (!this.currentSesion) {
            console.error("No hay una sesión activa para añadir la actividad.");
            return;
        }

        if (!this.currentSesion.actividades_programadas) {
            this.currentSesion.actividades_programadas = [];
        }

        const existingIndex = this.currentSesion.actividades_programadas.findIndex(a => a.id == actividad.id && a.tipo === actividad.tipo);

        if (existingIndex > -1) {
            this.currentSesion.actividades_programadas[existingIndex] = actividad;
        } else {
            this.currentSesion.actividades_programadas.push(actividad);
        }

        const rightCol = document.getElementById('cpp-programacion-right-col');
        if (rightCol) {
            rightCol.innerHTML = this.renderProgramacionTabRightColumn();
            this.makeActividadesSortable();
        }
    },

    refreshCurrentView(callback) {
        const currentSesionId = this.currentSesion ? this.currentSesion.id : null;
        this.fetchDataFromServer().then(result => {
            if (result.success) {
                this.clases = result.data.clases || [];
                this.config = result.data.config || { time_slots: [], horario: {} };
                this.sesiones = result.data.sesiones || [];

                if (currentSesionId) {
                    this.currentSesion = this.sesiones.find(s => s.id == currentSesionId) || null;
                }
                this.render();
                if (callback && typeof callback === 'function') {
                    // Usamos un pequeño timeout para asegurar que el DOM se haya actualizado tras el renderizado
                    setTimeout(callback, 50);
                }
            } else {
                this.showNotification('Error al refrescar los datos.', 'error');
            }
        });
    },

    updateActividadCategoria(selector, actividadId) {
        const newCriterioId = selector.value;
        const actividad = this.currentSesion.actividades_programadas.find(a => a.id == actividadId);
        if (!actividad || newCriterioId == actividad.criterio_id) return;

        const data = new URLSearchParams({
            action: 'cpp_toggle_actividad_evaluable',
            nonce: cppFrontendData.nonce,
            actividad_id: actividadId,
            es_evaluable: 1,
            categoria_id: 0,
            criterio_id: newCriterioId
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    actividad.criterio_id = newCriterioId;
                    this.showNotification('Criterio actualizado.');
                } else {
                    this.showNotification('Error al actualizar criterio.', 'error');
                    selector.value = actividad.criterio_id;
                }
            });
    },

    renderHorarioTab() {
        if (!this.tabContents.horario) return;
        const content = this.tabContents.horario;
        const allDays = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' };
        const workingDays = (this.config.calendar_config && this.config.calendar_config.working_days) ? this.config.calendar_config.working_days : ['mon', 'tue', 'wed', 'thu', 'fri'];
        const daysToRender = workingDays.reduce((acc, dayKey) => {
            if (allDays[dayKey]) {
                acc[dayKey] = allDays[dayKey];
            }
            return acc;
        }, {});

        let classOptions = '<option value="">-- Vacío --</option>' + this.clases.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');

        const addSlotButtonHTML = `<button id="cpp-horario-add-slot-btn" class="cpp-btn cpp-btn-secondary cpp-btn-add-slot-header" title="Añadir nuevo tramo horario"><span class="dashicons dashicons-plus-alt"></span></button>`;

        let tableHTML = `<table id="cpp-horario-table" class="cpp-horario-table">
                            <thead>
                                <tr class="cpp-horario-header-row">
                                    <th class="cpp-horario-th-actions"></th>
                                    <th class="cpp-horario-th-hora">${addSlotButtonHTML}</th>
                                    ${Object.values(daysToRender).map(day => `<th class="cpp-horario-th-dia">${day}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>`;

        (this.config.time_slots || []).forEach(slot => {
            tableHTML += `<tr data-slot-value="${slot}">
                            <td class="cpp-horario-td-actions"><button class="cpp-delete-slot-btn" data-slot="${slot}">❌</button></td>
                            <td class="cpp-horario-td-hora" contenteditable="true" data-original-value="${slot}">${slot}</td>`;
            Object.keys(daysToRender).forEach(dayKey => {
                const cellData = this.config.horario?.[dayKey]?.[slot] || {};
                const claseId = cellData.claseId || '';
                const notas = cellData.notas || '';

                tableHTML += `<td data-day="${dayKey}" data-slot="${slot}">
                                <div class="cpp-horario-slot-content">
                                    <select class="cpp-horario-clase-selector" data-clase-id="${claseId}">${classOptions}</select>
                                    <textarea class="cpp-horario-notas-input" placeholder="Notas...">${notas}</textarea>
                                </div>
                              </td>`;
            });
            tableHTML += `</tr>`;
        });
        tableHTML += `</tbody></table>`;
        content.innerHTML = tableHTML;
        content.querySelectorAll('#cpp-horario-table select').forEach(s => {
            s.value = s.dataset.claseId;
            this.updateHorarioCellColor(s);
        });
    },

    updateHorarioCellColor(selectElement) {
        const claseId = selectElement.value;
        const cell = selectElement.closest('td');
        if (!cell) return;

        cell.style.setProperty('--class-color', 'transparent');

        if (claseId) {
            const clase = this.clases.find(c => c.id == claseId);
            if (clase && clase.color) {
                cell.style.setProperty('--class-color', clase.color);
                cell.classList.add('has-class');
            } else {
                cell.classList.remove('has-class');
            }
        } else {
            cell.classList.remove('has-class');
        }
    },

    showNotification(message, type = 'success') {
        const notification = document.createElement('div');
        notification.className = `cpp-notification ${type}`;
        notification.textContent = message;
        (this.appElement || document.body).appendChild(notification);
        setTimeout(() => {
            notification.classList.add('fade-out');
            setTimeout(() => {
                notification.remove();
            }, 500);
        }, 3000);
    },

    });
})(jQuery);
