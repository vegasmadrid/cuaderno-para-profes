// /assets/js/cpp-programador-modales.js
// Modales: fijar sesión, copiar sesiones, símbolos e importar programación.
// Forma parte de CppProgramadorApp (definido en cpp-programador.js); se carga después de él.

(function($) {
    'use strict';

    Object.assign(window.CppProgramadorApp, {
    handleFijarSesionClick() {
        if (!this.currentSesion) return;
        const fijar = !this.currentSesion.fecha_fijada;
        this.toggleSesionFijada(fijar);
    },

    toggleSesionFijada(fijar) {
        if (!this.currentSesion) return;

        if (this.isProcessing) return;
        this.isProcessing = true;

        const data = new URLSearchParams({
            action: 'cpp_toggle_sesion_fijada',
            nonce: cppFrontendData.nonce,
            session_ids: JSON.stringify([this.currentSesion.id]),
            fijar: fijar
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    this.showNotification(result.data.message || 'Operación completada.');

                    // Actualizar los datos locales de la sesión afectada
                    const sesion = this.sesiones.find(s => s.id == this.currentSesion.id);
                    if (sesion) {
                        if (fijar && result.data.fechas && result.data.fechas[sesion.id]) {
                            sesion.fecha_fijada = result.data.fechas[sesion.id].fecha;
                        } else {
                            sesion.fecha_fijada = null;
                        }
                    }

                    // --- FIX: Actualización selectiva para evitar salto de scroll ---
                    // 1. Actualizar el botón de la barra de herramientas
                    const fijarBtn = document.getElementById('cpp-fijar-sesion-toolbar-btn');
                    if (fijarBtn) {
                        if (sesion.fecha_fijada) {
                            fijarBtn.innerHTML = '<span class="dashicons dashicons-unlock"></span>';
                            fijarBtn.title = 'Desfijar fecha';
                        } else {
                            fijarBtn.innerHTML = '<span class="dashicons dashicons-admin-post"></span>';
                            fijarBtn.title = 'Fijar fecha';
                        }
                    }

                    // --- FIX: Reordenar la lista después de cualquier cambio de fecha para mantener el orden cronológico ---
                    this.fetchAndApplyFechas(this.currentEvaluacionId).then(() => {
                        const list = document.querySelector('.cpp-sesiones-list-detailed');
                        if (list) {
                            list.innerHTML = this.renderSesionList();
                            this.makeSesionesSortable();
                        }
                    });

                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                } else {
                    alert(result.data.message || 'Error al realizar la operación.');
                }
            })
            .finally(() => {
                this.isProcessing = false;
            });
    },

    openCopySesionModal() {
        if (this.selectedSesiones.length === 0) {
            alert('Por favor, selecciona al menos una sesión para copiar.');
            return;
        }

        const modal = this.copySesionModal;
        modal.title.textContent = `Copiar ${this.selectedSesiones.length} sesiones`;

        // Populate class select
        modal.claseSelect.innerHTML = this.clases
            .filter(c => c.id != this.currentClase.id)
            .map(c => `<option value="${c.id}">${c.nombre}</option>`)
            .join('');

        this.updateCopyModalEvaluations();
        modal.element.style.display = 'block';
    },

    closeCopySesionModal() {
        this.copySesionModal.element.style.display = 'none';
    },

    updateCopyModalEvaluations() {
        const modal = this.copySesionModal;
        const selectedClaseId = modal.claseSelect.value;
        const clase = this.clases.find(c => c.id == selectedClaseId);

        if (clase && clase.evaluaciones) {
            modal.evaluacionSelect.innerHTML = clase.evaluaciones
                .map(e => `<option value="${e.id}">${e.nombre_evaluacion}</option>`)
                .join('');
        } else {
            modal.evaluacionSelect.innerHTML = '<option value="">No hay evaluaciones</option>';
        }
    },

    handleCopySesions(e) {
        e.preventDefault();
        if (this.isProcessing) return;

        const destClaseId = this.copySesionModal.claseSelect.value;
        const destEvaluacionId = this.copySesionModal.evaluacionSelect.value;

        if (!destClaseId || !destEvaluacionId) {
            alert('Por favor, selecciona una clase y una evaluación de destino.');
            return;
        }

        this.isProcessing = true;
        const $btn = this.copySesionModal.form.querySelector('button[type="submit"]');
        const originalBtnHtml = $btn.innerHTML;
        $btn.disabled = true;
        $btn.innerHTML = '<span class="dashicons dashicons-update dashicons-spin"></span> Copiando...';
        const sesionesFiltradas = this.sesiones
            .filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId)
            .map(s => s.id.toString());

        const orderedSelectedIds = sesionesFiltradas.filter(id => this.selectedSesiones.includes(id));


        const data = new URLSearchParams({
            action: 'cpp_copy_multiple_sesiones',
            nonce: cppFrontendData.nonce,
            session_ids: JSON.stringify(orderedSelectedIds),
            destination_clase_id: destClaseId,
            destination_evaluacion_id: destEvaluacionId
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast(result.data.message || 'Sesiones copiadas.');
                    } else {
                        this.showNotification(result.data.message || 'Sesiones copiadas.');
                    }
                    this.closeCopySesionModal();
                    this.selectedSesiones = [];

                    // --- FIX: Actualizar el estado local con las nuevas sesiones copiadas ---
                    if (result.data.nuevas_sesiones && Array.isArray(result.data.nuevas_sesiones)) {
                        this.sesiones = [...this.sesiones, ...result.data.nuevas_sesiones];
                    }

                    // Si hemos copiado a la clase actual, recargar la vista.
                    if (destClaseId == this.currentClase.id) {
                         this.fetchData(this.currentClase.id, this.currentEvaluacionId);
                    } else {
                         this.updateBulkActionsUI();
                    }
                } else {
                    alert(result.data.message || 'Error al copiar las sesiones.');
                }
            })
            .finally(() => {
                this.isProcessing = false;
                $btn.disabled = false;
                $btn.innerHTML = originalBtnHtml;
            });
    },

    // --- Lógica de Símbolos ---
    openSimboloPalette(buttonElement, sesionId) {
        this.closeSimboloPalette(); // Close any existing one
        this.currentSimboloEditingSesionId = sesionId;

        const modal = document.createElement('div');
        // Use specific classes to avoid style collision with the gradebook palette
        modal.className = 'cpp-modal cpp-programador-symbol-palette';
        modal.style.display = 'flex';

        const sesion = this.sesiones.find(s => s.id == this.currentSimboloEditingSesionId);
        const currentSimboloId = sesion ? sesion.simbolo_id : null;

        let paletteRowsHTML = '';

        // Opción para quitar el símbolo
        const noSymbolIsActive = currentSimboloId == null;
        const noSymbolSVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" style="width: 24px; height: 24px; opacity: 0.6;"><path d="M12,2C6.48,2,2,6.48,2,12s4.48,10,10,10s10-4.48,10-10S17.52,2,12,2z M4.93,4.93l14.14,14.14L17.66,20.5 L3.51,6.34L4.93,4.93z"></path></svg>';
        paletteRowsHTML += `
            <div class="cpp-symbol-row no-leyenda">
                <div class="cpp-simbolo-item ${noSymbolIsActive ? 'active' : ''}" data-simbolo-id="null" title="Quitar símbolo">
                    ${noSymbolSVG}
                </div>
                <span class="leyenda-label">Quitar símbolo</span>
            </div>
        `;

        if (this.simbolos && Object.keys(this.simbolos).length > 0) {
            for (const id in this.simbolos) {
                const simbolo = this.simbolos[id];
                const isActive = id == currentSimboloId;
                paletteRowsHTML += `
                    <div class="cpp-symbol-row">
                        <div class="cpp-simbolo-item ${isActive ? 'active' : ''}" data-simbolo-id="${id}" title="Asignar este símbolo">
                            ${this.escapeHtml(simbolo.simbolo)}
                        </div>
                        <input type="text" class="leyenda-input" data-simbolo-id="${id}" value="${this.escapeHtml(simbolo.leyenda || '')}" placeholder="Significado...">
                    </div>`;
            }
        }

        modal.innerHTML = `
            <div class="cpp-modal-content">
                <button type="button" class="cpp-modal-close" aria-label="Cerrar">&times;</button>
                <h2>Asignar Símbolo</h2>
                <p>Haz clic en un símbolo a la izquierda para asignarlo/desasignarlo. Edita las leyendas y pulsa Guardar.</p>
                <div class="cpp-symbol-list-container">${paletteRowsHTML}</div>
                <div class="cpp-modal-actions">
                    <button type="button" class="cpp-btn cpp-btn-primary" id="cpp-programador-save-leyendas-btn">Guardar Leyendas</button>
                </div>
            </div>
        `;
        // Append to body to avoid being contained within a positioned element
        document.body.appendChild(modal);
    },

    closeSimboloPalette() {
        const existingPalette = document.querySelector('.cpp-programador-symbol-palette');
        if (existingPalette) {
            existingPalette.remove();
        }
        this.currentSimboloEditingSesionId = null;
    },

    selectSimbolo(simboloId) {
        const sesion = this.sesiones.find(s => s.id == this.currentSimboloEditingSesionId);
        if (!sesion) return;

        // Si el ID es "null" (desde el botón "Sin Símbolo"), se desasigna.
        // Si no, se aplica la lógica de toggle: si se pulsa el mismo símbolo, se quita; si es otro, se asigna.
        if (simboloId === 'null') {
            sesion.simbolo_id = null;
        } else {
            sesion.simbolo_id = (sesion.simbolo_id == simboloId) ? null : simboloId;
        }

        // Close the modal. The subsequent saveSesion call will handle the smart UI update.
        this.closeSimboloPalette();

        // Save to backend. This will trigger a selective re-render of the session item.
        const { actividades_programadas, ...sesionToSave } = sesion;
        this.saveSesion(null, false, sesionToSave);
    },

    saveSimboloLeyendas() {
        const leyendas = {};
        // Target the specific palette's inputs
        document.querySelectorAll('.cpp-programador-symbol-palette .leyenda-input').forEach(input => {
            leyendas[input.dataset.simboloId] = input.value;
        });

        const data = new URLSearchParams({
            action: 'cpp_save_programador_simbolos_leyendas',
            nonce: cppFrontendData.nonce,
            leyendas: JSON.stringify(leyendas)
        });

        const button = document.getElementById('cpp-programador-save-leyendas-btn');
        if (!button) return;
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Guardando...';

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    this.showNotification('Leyendas guardadas.');
                    // Update local symbols data and re-render everything
                    this.fetchSimbolos().then(() => {
                        this.render();
                    });
                    button.textContent = '¡Guardado!';
                    setTimeout(() => {
                        this.closeSimboloPalette(); // Close modal on successful save
                    }, 1500);
                } else {
                    alert(result.data.message || 'Error al guardar las leyendas.');
                    button.textContent = originalText;
                    button.disabled = false;
                }
            })
            .catch(() => {
                 alert('Error de conexión al guardar las leyendas.');
                 button.textContent = originalText;
                 button.disabled = false;
            });
    },

    escapeHtml(unsafe) {
        if (typeof unsafe !== 'string') {
            return '';
        }
        return unsafe
             .replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;")
             .replace(/'/g, "&#039;");
    },

    openImportProgramacionModal() {
        if (!this.currentClase) {
            alert('Por favor, selecciona una clase primero.');
            return;
        }

        // Remove existing modal if any
        let existingModal = document.getElementById('cpp-import-programacion-modal');
        if (existingModal) {
            existingModal.remove();
        }

        const modal = document.createElement('div');
        modal.id = 'cpp-import-programacion-modal';
        modal.className = 'cpp-modal';
        modal.style.display = 'flex';

        modal.innerHTML = `
            <div class="cpp-modal-content" style="max-width: 620px; width: 92%; max-height: 90vh; overflow-y: auto;">
                <button type="button" class="cpp-modal-close" id="cpp-close-import-prog-modal" aria-label="Cerrar">&times;</button>
                <h2 style="margin-top: 0; color: #2c3e50; font-size: 18px; display: flex; align-items: center; gap: 8px;">
                    <span class="dashicons dashicons-download"></span> Importar Programación de otra clase
                </h2>
                <div id="cpp-import-prog-loading" style="text-align: center; padding: 30px 10px; color: #666;">
                    <span class="dashicons dashicons-update spin" style="font-size: 24px; width: 24px; height: 24px;"></span>
                    <p style="margin-top: 10px;">Cargando clases y evaluaciones...</p>
                </div>
                <div id="cpp-import-prog-body" style="display: none;">
                    <form id="cpp-import-prog-form">
                        <!-- Step 1: Clase de origen -->
                        <div class="cpp-form-group" style="margin-bottom: 16px;">
                            <label for="cpp-import-prog-source-class" style="font-weight: 600; display: block; margin-bottom: 6px;">1. Selecciona la clase de origen:</label>
                            <select id="cpp-import-prog-source-class" style="width: 100%; padding: 8px; border-radius: 4px; border: 1px solid #ccc;" required>
                                <option value="">-- Selecciona una clase --</option>
                            </select>
                        </div>

                        <!-- Step 2: Alcance -->
                        <div class="cpp-form-group" style="margin-bottom: 16px;">
                            <label style="font-weight: 600; display: block; margin-bottom: 6px;">2. Alcance de la importación:</label>
                            <div style="display: flex; gap: 20px;">
                                <label style="font-weight: normal; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                                    <input type="radio" name="cpp_import_scope" value="evaluacion_especifica" checked> Evaluación específica
                                </label>
                                <label style="font-weight: normal; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                                    <input type="radio" name="cpp_import_scope" value="toda_la_clase"> Toda la clase
                                </label>
                            </div>
                        </div>

                        <!-- Step 3: Mapeo de evaluaciones -->
                        <div id="cpp-import-prog-mapping-container" class="cpp-form-group" style="margin-bottom: 16px; background: #f8f9fa; padding: 14px; border-radius: 6px; border: 1px solid #e2e8f0;">
                            <p style="margin: 0; color: #666; font-size: 13px;">Selecciona una clase de origen para configurar las evaluaciones.</p>
                        </div>

                        <!-- Step 4: Modo -->
                        <div class="cpp-form-group" style="margin-bottom: 20px;">
                            <label style="font-weight: 600; display: block; margin-bottom: 6px;">3. Modo de importación:</label>
                            <div style="display: flex; flex-direction: column; gap: 8px;">
                                <label style="font-weight: normal; cursor: pointer; display: flex; align-items: flex-start; gap: 8px; font-size: 13px;">
                                    <input type="radio" name="cpp_import_mode" value="add" checked style="margin-top: 3px;">
                                    <span><strong>Añadir a la programación existente</strong><br><small style="color:#666;">Conserva las sesiones actuales e inserta las importadas a continuación.</small></span>
                                </label>
                                <label style="font-weight: normal; cursor: pointer; display: flex; align-items: flex-start; gap: 8px; font-size: 13px;">
                                    <input type="radio" name="cpp_import_mode" value="replace" style="margin-top: 3px;">
                                    <span><strong style="color: #d9534f;">Machacar programación existente</strong><br><small style="color:#666;">Elimina la programación de la(s) evaluación(es) de destino antes de importar las nuevas sesiones.</small></span>
                                </label>
                            </div>
                        </div>

                        <div class="cpp-modal-actions" style="display: flex; justify-content: flex-end; gap: 10px; border-top: 1px solid #eee; padding-top: 15px;">
                            <button type="button" class="cpp-btn cpp-btn-secondary" id="cpp-cancel-import-prog-btn">Cancelar</button>
                            <button type="submit" class="cpp-btn cpp-btn-primary" id="cpp-submit-import-prog-btn">
                                <span class="dashicons dashicons-download" style="vertical-align: middle; margin-right: 4px;"></span> Importar Programación
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        const closeBtn = modal.querySelector('#cpp-close-import-prog-modal');
        const cancelBtn = modal.querySelector('#cpp-cancel-import-prog-btn');
        const closeModalFn = () => { modal.remove(); };

        closeBtn.addEventListener('click', closeModalFn);
        cancelBtn.addEventListener('click', closeModalFn);

        const form = modal.querySelector('#cpp-import-prog-form');
        form.addEventListener('submit', (e) => this.handleImportProgramacionSubmit(e));

        const postData = new URLSearchParams({
            action: 'cpp_get_clases_y_evaluaciones_para_importar_programacion',
            nonce: cppFrontendData.nonce,
            clase_destino_id: this.currentClase.id
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: postData })
            .then(res => res.json())
            .then(res => {
                if (res.success) {
                    this.renderImportProgramacionModalContent(res.data);
                } else {
                    alert(res.data ? res.data.message : 'Error al obtener datos de las clases.');
                    closeModalFn();
                }
            })
            .catch(err => {
                console.error(err);
                alert('Error de conexión al cargar clases.');
                closeModalFn();
            });
    },

    renderImportProgramacionModalContent(data) {
        this.importProgramacionData = data;
        const modal = document.getElementById('cpp-import-programacion-modal');
        if (!modal) return;

        const loading = modal.querySelector('#cpp-import-prog-loading');
        const body = modal.querySelector('#cpp-import-prog-body');
        const sourceSelect = modal.querySelector('#cpp-import-prog-source-class');

        let selectHTML = '<option value="">-- Selecciona una clase --</option>';

        if (data.activas && data.activas.length > 0) {
            selectHTML += '<optgroup label="Clases activas">';
            data.activas.forEach(c => {
                selectHTML += `<option value="${c.id}">${this.escapeHtml(c.nombre)}</option>`;
            });
            selectHTML += '</optgroup>';
        }

        if (data.archivadas && data.archivadas.length > 0) {
            selectHTML += '<optgroup label="Clases archivadas">';
            data.archivadas.forEach(c => {
                selectHTML += `<option value="${c.id}">${this.escapeHtml(c.nombre)} (Archivada)</option>`;
            });
            selectHTML += '</optgroup>';
        }

        sourceSelect.innerHTML = selectHTML;

        sourceSelect.addEventListener('change', () => this.updateImportMappingUI());
        modal.querySelectorAll('input[name="cpp_import_scope"]').forEach(radio => {
            radio.addEventListener('change', () => this.updateImportMappingUI());
        });

        loading.style.display = 'none';
        body.style.display = 'block';
    },

    updateImportMappingUI() {
        const modal = document.getElementById('cpp-import-programacion-modal');
        if (!modal || !this.importProgramacionData) return;

        const container = modal.querySelector('#cpp-import-prog-mapping-container');
        const sourceClassId = modal.querySelector('#cpp-import-prog-source-class').value;
        const scope = modal.querySelector('input[name="cpp_import_scope"]:checked').value;

        if (!sourceClassId) {
            container.innerHTML = '<p style="margin: 0; color: #666; font-size: 13px;">Selecciona una clase de origen para configurar las evaluaciones.</p>';
            return;
        }

        const sourceClass = [...(this.importProgramacionData.activas || []), ...(this.importProgramacionData.archivadas || [])]
            .find(c => c.id == sourceClassId);

        if (!sourceClass || !sourceClass.evaluaciones || sourceClass.evaluaciones.length === 0) {
            container.innerHTML = '<p style="margin: 0; color: #d9534f; font-size: 13px;">La clase seleccionada no tiene evaluaciones registradas.</p>';
            return;
        }

        const targetEvals = this.importProgramacionData.destino_evaluaciones || [];

        if (scope === 'evaluacion_especifica') {
            let sourceEvalOptions = sourceClass.evaluaciones.map(e =>
                `<option value="${e.id}">${this.escapeHtml(e.nombre_evaluacion)}</option>`
            ).join('');

            let targetEvalOptions = targetEvals.map(e => {
                const selected = e.id == this.currentEvaluacionId ? 'selected' : '';
                return `<option value="${e.id}" ${selected}>${this.escapeHtml(e.nombre_evaluacion)}</option>`;
            }).join('');
            targetEvalOptions += `<option value="new">+ Crear nueva evaluación</option>`;

            container.innerHTML = `
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    <div>
                        <label style="font-size: 12px; font-weight: 600; display: block; margin-bottom: 4px;">Evaluación de origen:</label>
                        <select id="cpp-import-spec-source-eval" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #ccc;">
                            ${sourceEvalOptions}
                        </select>
                    </div>
                    <div>
                        <label style="font-size: 12px; font-weight: 600; display: block; margin-bottom: 4px;">Evaluación de destino (clase actual):</label>
                        <select id="cpp-import-spec-target-eval" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #ccc;">
                            ${targetEvalOptions}
                        </select>
                    </div>
                    <div id="cpp-import-new-eval-name-container" style="display: none;">
                        <label style="font-size: 12px; font-weight: 600; display: block; margin-bottom: 4px;">Nombre de la nueva evaluación:</label>
                        <input type="text" id="cpp-import-new-eval-name" placeholder="Ej. 1ª Evaluación" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #ccc;">
                    </div>
                </div>
            `;

            const targetSelect = container.querySelector('#cpp-import-spec-target-eval');
            const newNameContainer = container.querySelector('#cpp-import-new-eval-name-container');
            const newNameInput = container.querySelector('#cpp-import-new-eval-name');

            const handleTargetSelectChange = () => {
                if (targetSelect.value === 'new') {
                    newNameContainer.style.display = 'block';
                    const selectedSourceEvalId = container.querySelector('#cpp-import-spec-source-eval').value;
                    const selectedSourceEvalObj = sourceClass.evaluaciones.find(e => e.id == selectedSourceEvalId);
                    if (selectedSourceEvalObj) {
                        newNameInput.value = selectedSourceEvalObj.nombre_evaluacion;
                    }
                } else {
                    newNameContainer.style.display = 'none';
                }
            };

            targetSelect.addEventListener('change', handleTargetSelectChange);
            container.querySelector('#cpp-import-spec-source-eval').addEventListener('change', () => {
                if (targetSelect.value === 'new') {
                    handleTargetSelectChange();
                }
            });

        } else if (scope === 'toda_la_clase') {
            let html = '<label style="font-size: 13px; font-weight: 600; display: block; margin-bottom: 8px;">Mapeo de evaluaciones:</label>';
            html += '<div style="display: flex; flex-direction: column; gap: 10px;">';

            sourceClass.evaluaciones.forEach(sourceEval => {
                let matchTarget = targetEvals.find(te => te.nombre_evaluacion.toLowerCase().trim() === sourceEval.nombre_evaluacion.toLowerCase().trim());

                let optionsHTML = targetEvals.map(te => {
                    const isSelected = matchTarget && matchTarget.id == te.id;
                    return `<option value="${te.id}" ${isSelected ? 'selected' : ''}>${this.escapeHtml(te.nombre_evaluacion)}</option>`;
                }).join('');

                optionsHTML += `<option value="new" ${!matchTarget ? 'selected' : ''}>+ Crear nueva evaluación ("${this.escapeHtml(sourceEval.nombre_evaluacion)}")</option>`;
                optionsHTML += `<option value="ignore">No importar esta evaluación</option>`;

                html += `
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #fff; padding: 8px 10px; border-radius: 4px; border: 1px solid #cbd5e1;">
                        <span style="font-weight: 600; font-size: 13px; color: #334155;">${this.escapeHtml(sourceEval.nombre_evaluacion)}</span>
                        <span style="font-size: 12px; color: #94a3b8;">➔</span>
                        <select class="cpp-import-all-eval-map" data-source-eval-id="${sourceEval.id}" data-source-eval-name="${this.escapeHtml(sourceEval.nombre_evaluacion)}" style="max-width: 250px; padding: 4px 8px; border-radius: 4px; border: 1px solid #cbd5e1; font-size: 12px;">
                            ${optionsHTML}
                        </select>
                    </div>
                `;
            });

            html += '</div>';
            container.innerHTML = html;
        }
    },

    handleImportProgramacionSubmit(e) {
        e.preventDefault();
        const modal = document.getElementById('cpp-import-programacion-modal');
        if (!modal) return;

        const sourceClassId = modal.querySelector('#cpp-import-prog-source-class').value;
        const scope = modal.querySelector('input[name="cpp_import_scope"]:checked').value;
        const mode = modal.querySelector('input[name="cpp_import_mode"]:checked').value;

        if (!sourceClassId) {
            alert('Por favor, selecciona una clase de origen.');
            return;
        }

        let mapping = [];

        if (scope === 'evaluacion_especifica') {
            const sourceEvalId = modal.querySelector('#cpp-import-spec-source-eval').value;
            let targetEvalVal = modal.querySelector('#cpp-import-spec-target-eval').value;

            if (targetEvalVal === 'new') {
                const customName = modal.querySelector('#cpp-import-new-eval-name').value.trim();
                targetEvalVal = 'new:' + (customName || 'Nueva Evaluación');
            }

            if (!sourceEvalId || !targetEvalVal) {
                alert('Por favor, selecciona las evaluaciones de origen y destino.');
                return;
            }

            mapping.push({
                evaluacion_origen_id: sourceEvalId,
                evaluacion_destino_id: targetEvalVal
            });

        } else if (scope === 'toda_la_clase') {
            modal.querySelectorAll('.cpp-import-all-eval-map').forEach(select => {
                const sourceEvalId = select.dataset.sourceEvalId;
                let targetVal = select.value;

                if (targetVal === 'new') {
                    const sourceName = select.dataset.sourceEvalName;
                    targetVal = 'new:' + sourceName;
                }

                if (targetVal !== 'ignore') {
                    mapping.push({
                        evaluacion_origen_id: sourceEvalId,
                        evaluacion_destino_id: targetVal
                    });
                }
            });

            if (mapping.length === 0) {
                alert('Debes seleccionar al menos una evaluación para importar.');
                return;
            }
        }

        if (mode === 'replace') {
            if (!confirm('¿Estás seguro de que deseas MACHACAR la programación existente? Se eliminarán las sesiones de destino antes de importar.')) {
                return;
            }
        }

        const submitBtn = modal.querySelector('#cpp-submit-import-prog-btn');
        submitBtn.disabled = true;
        const origText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<span class="dashicons dashicons-update spin" style="vertical-align: middle;"></span> Importando...';

        const postData = new URLSearchParams({
            action: 'cpp_importar_programacion_clase',
            nonce: cppFrontendData.nonce,
            clase_origen_id: sourceClassId,
            clase_destino_id: this.currentClase.id,
            tipo_importacion: scope,
            modo_importacion: mode,
            evaluaciones_mapping: JSON.stringify(mapping)
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: postData })
            .then(res => res.json())
            .then(res => {
                if (res.success) {
                    modal.remove();
                    const reminderMsg = ' Recordatorio: Por favor, revisa o actualiza la fecha de inicio de la(s) evaluación(es) en la pestaña Programación para recalcular las fechas de tus sesiones.';
                    const fullMsg = (res.data.message || 'Programación importada correctamente.') + reminderMsg;

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast(fullMsg);
                    } else {
                        alert(fullMsg);
                    }

                    // Reload programador data
                    this.fetchData(this.currentClase.id, this.currentEvaluacionId);
                } else {
                    alert(res.data ? res.data.message : 'Error al importar programación.');
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = origText;
                }
            })
            .catch(err => {
                console.error(err);
                alert('Error de conexión al importar programación.');
                submitBtn.disabled = false;
                submitBtn.innerHTML = origText;
            });
    }
    });
})(jQuery);
