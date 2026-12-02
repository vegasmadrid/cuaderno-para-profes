// /assets/js/cpp-programador.js

(function($) {
    'use strict';
    let listenersAttached = false;

    // La inicialización ahora es controlada por cpp-cuaderno.js
    window.CppProgramadorApp = {
    // --- Propiedades ---
    appElement: null, tabs: {}, tabContents: {}, sesionModal: {}, configModal: {}, copySesionModal: {}, pdfDownloadModal: {}, pdfRangeModal: {},
    clases: [], config: { time_slots: [], horario: {}, calendar_config: {} }, sesiones: [], simbolos: {},
    currentClase: null, currentEvaluacionId: null, currentSesion: null, currentSimboloEditingSesionId: null,
    editingHolidayIndex: null, editingVacationIndex: null,
    selectedSesiones: [],
    lastClickedSesionId: null,
    originalContent: '', semanaDate: new Date(),
    isProcessing: false,
    isShiftSelecting: false,

    // --- Inicialización ---
    init(initialClaseId) {
        this.appElement = document.getElementById('cpp-programador-app');

        // Detect dedicated shared view
        const isSharedPage = !!document.querySelector('.cpp-shared-view-container');
        if (isSharedPage) {
            window.isCppSharedView = true;
        }

        // Los selectores de pestañas y contenidos ahora son manejados por el cuaderno principal.
        // Solo necesitamos los contenedores de contenido para renderizar.
        this.tabContents = {
            programacion: document.getElementById('cpp-main-tab-programacion'),
            semana: document.getElementById('cpp-main-tab-semana'),
            horario: document.getElementById('cpp-main-tab-horario')
        };

        const $qs = (sel) => document.querySelector(sel);

        this.sesionModal = {
            element: $qs('#cpp-sesion-modal'),
            form: $qs('#cpp-sesion-form'),
            title: $qs('#cpp-sesion-modal-title'),
            idInput: $qs('#cpp-sesion-id'),
            claseIdInput: $qs('#cpp-sesion-clase-id'),
            evaluacionIdInput: $qs('#cpp-sesion-evaluacion-id'),
            tituloInput: $qs('#cpp-sesion-titulo'),
            descripcionInput: $qs('#cpp-sesion-descripcion')
        };
        this.copySesionModal = {
            element: $qs('#cpp-copy-sesion-modal'),
            form: $qs('#cpp-copy-sesion-form'),
            title: $qs('#cpp-copy-sesion-modal-title'),
            claseSelect: $qs('#cpp-copy-dest-clase'),
            evaluacionSelect: $qs('#cpp-copy-dest-evaluacion')
        };
        this.configModal = {
            element: $qs('#cpp-config-modal'),
            form: $qs('#cpp-config-form')
        };
        this.shareWeekModal = {
            element: $qs('#cpp-share-week-modal'),
            tokenInput: $qs('#cpp-share-token'),
            toggle: $qs('#cpp-share-toggle'),
            statusText: $qs('#cpp-share-status-text'),
            linkContainer: $qs('#cpp-share-link-container'),
            linkInput: $qs('#cpp-share-link-input'),
            copyBtn: $qs('#cpp-copy-share-link-btn')
        };
        this.pdfDownloadModal = {
            element: $qs('#cpp-pdf-download-modal'),
            weekBtn: $qs('#cpp-pdf-download-week-btn'),
            allBtn: $qs('#cpp-pdf-download-all-btn'),
            rangeBtn: $qs('#cpp-pdf-download-range-btn'),
            closeBtn: $qs('#cpp-pdf-download-modal .cpp-modal-close')
        };
        this.pdfRangeModal = {
            element: $qs('#cpp-pdf-range-modal'),
            form: $qs('#cpp-pdf-range-form'),
            startDateInput: $qs('#cpp-pdf-start-date'),
            endDateInput: $qs('#cpp-pdf-end-date'),
            closeBtn: $qs('#cpp-pdf-range-modal .cpp-modal-close')
        };
        this.attachEventListeners();
        this.fetchData(initialClaseId);
    },

    attachEventListeners() {
        if (listenersAttached) return;
        listenersAttached = true;
        const $document = $(document);
        const self = this;

        // --- Delegated events for robustness ---

        // Sesiones
        $document.on('click', '#cpp-add-sesion-toolbar-btn', () => { if (self.currentSesion) { self.addInlineSesion(self.currentSesion.id); } });
        $document.on('click', '#cpp-delete-sesion-toolbar-btn', () => { if (self.currentSesion) { self.deleteSesion(self.currentSesion.id); } });
        $document.on('click', '.cpp-add-sesion-btn', () => self.openSesionModal()); // Botón en vista vacía

        $document.on('click', '.cpp-sesion-list-item', function(e) {
            const sesionId = this.dataset.sesionId;
            const isCheckboxClick = e.target.closest('.cpp-sesion-checkbox');

            // Shift-click on the row (but not on the checkbox)
            if (e.shiftKey && self.lastClickedSesionId && !isCheckboxClick) {
                e.preventDefault();
                self.handleShiftSelection(sesionId);
                return;
            }

            // If it's a click on the checkbox, do nothing.
            // It's handled by its own 'click' and 'change' handlers.
            if (isCheckboxClick) {
                return;
            }

            // Normal click on the row
            self.lastClickedSesionId = sesionId;

            if (self.currentSesion && self.currentSesion.id == sesionId) {
                return;
            }

            if (self.selectedSesiones.length > 0) {
                self.selectedSesiones = [];
                self.updateBulkActionsUI();
        document.querySelectorAll('.cpp-sesion-checkbox:checked').forEach(cb => cb.checked = false);
            }

            self.currentSesion = self.sesiones.find(s => s.id == sesionId);

            const listContainer = this.closest('ul');
            if (listContainer) {
                const oldActive = listContainer.querySelector('.cpp-sesion-list-item.active');
                if (oldActive) oldActive.classList.remove('active');
            }
            this.classList.add('active');

    const rightCol = document.getElementById('cpp-programacion-right-col');
            if (rightCol) {
                rightCol.innerHTML = self.renderProgramacionTabRightColumn();
                self.makeActividadesSortable();
            }

            const isSesionSelected = self.currentSesion !== null;
    const toolbar = document.querySelector('.cpp-programacion-action-controls');
            if (toolbar) {
                toolbar.querySelector('#cpp-add-sesion-toolbar-btn').disabled = !isSesionSelected;
                toolbar.querySelector('#cpp-delete-sesion-toolbar-btn').disabled = !isSesionSelected;
                toolbar.querySelector('#cpp-simbolo-sesion-toolbar-btn').disabled = !isSesionSelected;
                const fijarBtn = toolbar.querySelector('#cpp-fijar-sesion-toolbar-btn');
                fijarBtn.disabled = !isSesionSelected;
                if (isSesionSelected) {
                    if (self.currentSesion.fecha_fijada) {
                        fijarBtn.innerHTML = '<span class="dashicons dashicons-unlock"></span>';
                        fijarBtn.title = 'Desfijar fecha';
                    } else {
                        fijarBtn.innerHTML = '<span class="dashicons dashicons-admin-post"></span>';
                        fijarBtn.title = 'Fijar fecha';
                    }
                }
            }
        });

        // Actividades
        $document.on('click', '#cpp-add-actividad-no-evaluable-btn', function() { self.addNonEvaluableActividad(this.dataset.sesionId); });
        $document.on('click', '#cpp-add-actividad-evaluable-btn', function() { self.addEvaluableActividad(this.dataset.sesionId); });
        $document.on('click', '.cpp-toggle-evaluable-btn', function() { self.handleToggleEvaluable(this.dataset.actividadId, this.dataset.tipo); });
        $document.on('click', '.cpp-edit-evaluable-btn', function() { self.editEvaluableActividad(this.dataset.actividadId); });
        $document.on('click', '.cpp-edit-no-evaluable-btn', function() { self.editNonEvaluableActividad(this.dataset.actividadId); });
        $document.on('click', '.cpp-delete-actividad-btn', function() { self.deleteActividad(this.dataset.actividadId, this.dataset.tipo); });
        $document.on('focusout', '.cpp-actividad-titulo', function() { self.updateActividadTitle(this, this.dataset.actividadId); });


        // Horario
        $document.on('click', '.cpp-delete-slot-btn', function() { self.deleteTimeSlot(this.dataset.slot); });
        $document.on('click', '#cpp-horario-add-slot-btn', () => self.addTimeSlot());
        $document.on('change', '#cpp-horario-table select', function() { self.updateHorarioCellColor(this); self.saveHorario(true); });
        $document.on('focusout', '.cpp-horario-notas-input', function() { self.saveHorario(true); });
        $document.on('focusout', '.cpp-horario-time-slot', function() { self.handleTimeSlotEdit(this); });

        // Navegación y Controles Generales
        // Se ha movido el manejo del click a cpp-core.js de forma centralizada.
        // El programador reaccionará a través de la lógica de switchTab manejada globalmente.
        $document.on('click', 'body #cpp-horario-config-btn', function() {
            $('.cpp-main-tab-link[data-tab="configuracion"]').click();
            if (cpp.config && typeof cpp.config.handleConfigTabClick === 'function') {
                cpp.config.handleConfigTabClick(null, 'calendario');
            }
        });
        $document.on('click', 'body .cpp-semana-prev-btn', () => { self.semanaDate.setDate(self.semanaDate.getDate() - 7); self.renderSemanaTab('prev'); });
        $document.on('click', 'body .cpp-semana-next-btn', () => { self.semanaDate.setDate(self.semanaDate.getDate() + 7); self.renderSemanaTab('next'); });
        $document.on('click', 'body .cpp-semana-today-btn', () => {
            const today = new Date();
            const currentWeekDates = self.getWeekDates(today);
            const viewedWeekDates = self.getWeekDates(self.semanaDate);
            if (viewedWeekDates[0].toISOString().slice(0, 10) !== currentWeekDates[0].toISOString().slice(0, 10)) {
                const direction = today < self.semanaDate ? 'prev' : 'next';
                self.semanaDate = new Date();
                self.renderSemanaTab(direction);
            }
        });
        $document.on('click', 'body .cpp-semana-date-trigger-wrapper', function(e) {
            if (e.target.tagName === 'INPUT') return;
            const $datepicker = $(this).find('input[type="date"]')[0];
            if ($datepicker) {
                if (typeof $datepicker.showPicker === 'function') {
                    $datepicker.showPicker();
                } else {
                    $datepicker.focus();
                    $datepicker.click();
                }
            }
        });
        $document.on('change', 'body #cpp-semana-datepicker, body #cpp-semana-datepicker-shared', function() {
            const val = this.value;
            if (val) {
                const targetDate = new Date(val + 'T12:00:00');
                if (!isNaN(targetDate.getTime())) {
                    const direction = targetDate > self.semanaDate ? 'next' : 'prev';
                    self.semanaDate = targetDate;
                    self.renderSemanaTab(direction);
                }
            }
        });
        $document.on('change', 'body #cpp-start-type-selector', function() { self.handleStartTypeChange(this.value); });
        $document.on('change', 'body #cpp-start-date-selector', function() { self.saveStartDate(); });
        $document.on('change', 'body #cpp-start-eval-selector', function() { self.saveStartDate(); });

        // Edición Inline
        $document.on('focusin', '[contenteditable]', function() { self.originalContent = this.innerHTML; });
        $document.on('focusout', '[data-field]', function() { self.handleInlineEdit(this); });
        $document.on('keydown', '[contenteditable]', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.blur(); }
            else if (e.key === 'Escape') { this.innerHTML = self.originalContent; this.blur(); }
        });

        // Modales
        if (this.sesionModal.element) {
            const closeBtn = this.sesionModal.element.querySelector('.cpp-modal-close');
            if (closeBtn) closeBtn.addEventListener('click', () => this.closeSesionModal());
            this.sesionModal.form.addEventListener('submit', e => this.saveSesion(e, true));
        }

        // --- Eventos de Configuración General (delegados desde body) ---
        const $body = $('body');
        $body.on('click', '#cpp-add-holiday-btn', () => this.addHoliday());
        $body.on('click', '#cpp-cancel-holiday-edit-btn', () => this.cancelHolidayEdit());
        $body.on('click', '.cpp-remove-holiday-btn', function(e) { e.stopPropagation(); self.removeHoliday(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-edit-holiday-btn', function() { self.loadHolidayForEdit(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-save-holiday-inline-btn', function() { self.saveHolidayInline(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-cancel-holiday-inline-btn', () => { this.editingHolidayIndex = null; this.renderHolidaysList(); });

        $body.on('click', '#cpp-add-vacation-btn', () => this.addVacation());
        $body.on('click', '#cpp-cancel-vacation-edit-btn', () => this.cancelVacationEdit());
        $body.on('click', '.cpp-remove-vacation-btn', function(e) { e.stopPropagation(); self.removeVacation(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-edit-vacation-btn', function() { self.loadVacationForEdit(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-save-vacation-inline-btn', function() { self.saveVacationInline(this.closest('.cpp-list-item').dataset.index); });
        $body.on('click', '.cpp-cancel-vacation-inline-btn', () => { this.editingVacationIndex = null; this.renderVacationsList(); });
        $body.on('submit', '#cpp-config-form', e => this.saveConfig(e));

        // --- Copy Sessions ---
        $document.on('click', '.cpp-sesion-checkbox', function(e) {
            if (e.shiftKey && self.lastClickedSesionId) {
                e.preventDefault();
                self.isShiftSelecting = true;
                self.handleShiftSelection(this.dataset.sesionId);
                // Use a timeout to reset the flag after the current event loop,
                // allowing the 'change' event to be correctly ignored.
                setTimeout(() => {
                    self.isShiftSelecting = false;
                }, 0);
            }
        });

        $document.on('change', '.cpp-sesion-checkbox', function() {
            if (self.isShiftSelecting) return;
            self.handleSesionSelection(this.dataset.sesionId, this.checked);
        });
        $document.on('click', '#cpp-copy-selected-btn', () => self.openCopySesionModal());
        $document.on('click', '#cpp-delete-selected-btn', () => self.handleDeleteSelectedSesions());
        $document.on('click', '#cpp-fijar-sesion-toolbar-btn', () => self.handleFijarSesionClick());
        $document.on('click', '#cpp-deselect-all-btn', () => self.cancelSelection());
        if (this.copySesionModal.element) {
            this.copySesionModal.element.querySelector('.cpp-modal-close').addEventListener('click', () => this.closeCopySesionModal());
            this.copySesionModal.claseSelect.addEventListener('change', () => this.updateCopyModalEvaluations());
            this.copySesionModal.form.addEventListener('submit', e => this.handleCopySesions(e));
        }

        // --- Simbolos (Palette) ---
        $document.on('click', '#cpp-simbolo-sesion-toolbar-btn', function() {
            if (self.currentSesion) {
                self.openSimboloPalette(this, self.currentSesion.id);
            }
        });
        // Note: The class is specific to the programmer palette to avoid conflicts
        $document.on('click', '.cpp-programador-symbol-palette .cpp-simbolo-item', function() {
            self.selectSimbolo(this.dataset.simboloId);
        });
        $document.on('click', '#cpp-programador-save-leyendas-btn', () => self.saveSimboloLeyendas());
        // Close on click outside
        $document.on('click', function(e) {
            const palette = document.querySelector('.cpp-programador-symbol-palette');
            // Close if clicked outside the palette AND not on the button that opens it
            if (palette && !palette.contains(e.target) && !e.target.closest('#cpp-simbolo-sesion-toolbar-btn')) {
                 self.closeSimboloPalette();
            }
        });
        $document.on('click', '.cpp-programador-symbol-palette .cpp-modal-close', () => self.closeSimboloPalette());


        // --- Semana View Navigation ---
        $document.on('click', '.cpp-semana-slot', function() {
            const sesionId = this.dataset.sesionId;
            const claseId = this.dataset.claseId;
            const evaluacionId = this.dataset.evaluacionId;
            self.navigateToSesion(claseId, evaluacionId, sesionId);
        });

        // --- Importar Programación ---
        $document.on('click', '#cpp-import-programacion-toolbar-btn, .cpp-import-programacion-btn', () => self.openImportProgramacionModal());

        // --- Sharing Modal ---
        $document.on('click', '#cpp-share-week-btn', () => this.openShareModal());
        if (this.shareWeekModal.element) {
            const closeBtn = this.shareWeekModal.element.querySelector('.cpp-modal-close');
            if (closeBtn) closeBtn.addEventListener('click', () => this.shareWeekModal.element.style.display = 'none');

            this.shareWeekModal.toggle.addEventListener('change', () => this.handleToggleShare());
            this.shareWeekModal.copyBtn.addEventListener('click', () => this.handleCopyShareLink());
        }

        // --- PDF Download Modal ---
        $document.on('click', '#cpp-download-pdf-btn', () => this.openPdfDownloadModal());
        if (this.pdfDownloadModal.element && this.pdfDownloadModal.closeBtn) {
            this.pdfDownloadModal.closeBtn.addEventListener('click', () => this.closePdfDownloadModal());
        }
        if (this.pdfDownloadModal.element && this.pdfDownloadModal.weekBtn) {
            this.pdfDownloadModal.weekBtn.addEventListener('click', () => this.handlePdfDownload('semana'));
        }
        if (this.pdfDownloadModal.element && this.pdfDownloadModal.allBtn) {
            this.pdfDownloadModal.allBtn.addEventListener('click', () => this.handlePdfDownload('toda'));
        }
        if (this.pdfDownloadModal.element && this.pdfDownloadModal.rangeBtn) {
            this.pdfDownloadModal.rangeBtn.addEventListener('click', () => this.openPdfRangeModal());
        }
        if (this.pdfRangeModal.element && this.pdfRangeModal.closeBtn) {
            this.pdfRangeModal.closeBtn.addEventListener('click', () => this.closePdfRangeModal());
        }
        if (this.pdfRangeModal.element && this.pdfRangeModal.form) {
            this.pdfRangeModal.form.addEventListener('submit', (e) => this.handlePdfDownload('rango', e));
        }
    },

    openShareModal() {
        if (this.shareWeekModal.element) {
            this.shareWeekModal.element.style.display = 'block';
            this.updateShareStatus();
        }
    },

    applyShareStatus(status) {
        if (status) {
            this.shareWeekModal.toggle.checked = status.active == 1;
            this.shareWeekModal.statusText.textContent = status.active == 1 ? 'Enlace público activado' : 'Enlace público desactivado';

            if (status.token) {
                this.shareWeekModal.tokenInput.value = status.token;
            } else {
                // If no token yet, pre-fill with something reasonable
                const userName = this.config.user_display_name || '';
                const cleanName = userName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');
                this.shareWeekModal.tokenInput.value = cleanName;
            }

            if (status.active == 1) {
                this.shareWeekModal.linkContainer.style.display = 'block';
                // Use configured share page URL if available, otherwise fallback to current page
                const baseUrl = cppFrontendData.sharePageUrl || (window.location.origin + window.location.pathname);
                const url = new URL(baseUrl);
                url.searchParams.set('shared_token', status.token);
                this.shareWeekModal.linkInput.value = url.href;
            } else {
                this.shareWeekModal.linkContainer.style.display = 'none';
            }
        } else {
            this.shareWeekModal.toggle.checked = false;
            this.shareWeekModal.statusText.textContent = 'Enlace público desactivado';
            this.shareWeekModal.linkContainer.style.display = 'none';
            this.shareWeekModal.linkInput.value = '';

            const userName = this.config.user_display_name || '';
            const cleanName = userName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');
            this.shareWeekModal.tokenInput.value = cleanName;
        }
    },

    updateShareStatus() {
        $.ajax({
            url: cppFrontendData.ajaxUrl,
            method: 'POST',
            data: {
                action: 'cpp_get_share_status',
                nonce: cppFrontendData.nonce,
                clase_id: 'all'
            },
            success: (response) => {
                if (response.success) {
                    this.applyShareStatus(response.data.status);
                } else {
                    this.applyShareStatus(null);
                }
            },
            error: () => this.applyShareStatus(null)
        });
    },

    handleToggleEvaluable(actividadId, tipo) {
        const self = this;
        const isEvaluable = tipo === 'evaluable';
        const actividad = this.currentSesion.actividades_programadas.find(a => a.id == actividadId && a.tipo === tipo);

        if (!actividad) return;

        if (isEvaluable) {
            // Convertir a NO EVALUABLE
            if (!confirm('¿Estás seguro de que quieres convertir esta actividad en una tarea no evaluable?\n\n¡Se borrarán todas las notas registradas en el cuaderno para esta actividad y no se puede deshacer!')) {
                return;
            }

            if (cpp.utils && typeof cpp.utils.showSpinner === 'function') cpp.utils.showSpinner();

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                data: {
                    action: 'cpp_toggle_actividad_evaluable',
                    nonce: cppFrontendData.nonce,
                    actividad_id: actividadId,
                    es_evaluable: 0,
                    tipo: tipo
                },
                success: (result) => {
                    if (result.success) {
                        this.showNotification('Actividad convertida en tarea.');
                        this.refreshCurrentView();
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    } else {
                        this.showNotification(result.data.message || 'Error al convertir.', 'error');
                    }
                },
                error: () => this.showNotification('Error de conexión.', 'error'),
                complete: () => {
                    if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') cpp.utils.hideSpinner();
                }
            });
        } else {
            // Convertir a EVALUABLE
            // Necesitamos pedir el criterio. Reutilizamos el modal de añadir actividad pero quizás es mejor un prompt simple o un modal pequeño si tenemos.
            // Dado que el sistema usa Criterios Globales, vamos a buscar los criterios de la evaluación actual.
            const currentEval = this.currentClase.evaluaciones.find(e => e.id == this.currentEvaluacionId);
            if (!currentEval) return;

            // Si la evaluación no es ponderada, no hace falta elegir criterio (aunque el backend asignará uno por defecto o 'No aplica')
            if (currentEval.calculo_nota === 'total') {
                this.executeToggleEvaluable(actividadId, 1, null);
                return;
            }

            // Si es ponderada, mostramos un selector simple (usando prompt para agilizar o un modal si prefieres)
            // Vamos a ver qué criterios tiene esta evaluación
            const categorias = currentEval.categorias || [];
            if (categorias.length === 0) {
                this.showNotification('Esta evaluación no tiene criterios asignados en Ponderaciones. Por favor, asigna uno primero.', 'error');
                return;
            }

            let message = 'Selecciona un criterio para esta actividad:\n\n';
            categorias.forEach((cat, index) => {
                message += `${index + 1}. ${cat.nombre_categoria}\n`;
            });

            const choice = prompt(message, "1");
            if (choice === null) return;

            const index = parseInt(choice) - 1;
            if (isNaN(index) || !categorias[index]) {
                this.showNotification('Opción no válida.', 'error');
                return;
            }

            this.executeToggleEvaluable(actividadId, 1, categorias[index].criterio_id);
        }
    },

    executeToggleEvaluable(actividadId, esEvaluable, criterioId, tipo = 'no_evaluable') {
        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') cpp.utils.showSpinner();

        $.ajax({
            url: cppFrontendData.ajaxUrl,
            type: 'POST',
            data: {
                action: 'cpp_toggle_actividad_evaluable',
                nonce: cppFrontendData.nonce,
                actividad_id: actividadId,
                es_evaluable: esEvaluable,
                criterio_id: criterioId || '',
                tipo: tipo
            },
            success: (result) => {
                if (result.success) {
                    this.showNotification(esEvaluable ? 'Tarea convertida en actividad evaluable.' : 'Actividad convertida en tarea.');
                    this.refreshCurrentView();
                    document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                } else {
                    this.showNotification(result.data.message || 'Error al actualizar.', 'error');
                }
            },
            error: () => this.showNotification('Error de conexión.', 'error'),
            complete: () => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') cpp.utils.hideSpinner();
            }
        });
    },

    handleToggleShare() {
        const active = this.shareWeekModal.toggle.checked;
        const customToken = this.shareWeekModal.tokenInput.value.trim();

        if (active && !customToken) {
            cpp.utils.showToast('Por favor, elige un nombre para el enlace.', 'error');
            this.shareWeekModal.toggle.checked = false;
            return;
        }

        // If the link was already active and the token changed, warn the user
        const oldLink = this.shareWeekModal.linkInput.value;
        if (active && oldLink) {
            const url = new URL(oldLink);
            const oldToken = url.searchParams.get('shared_token');
            if (oldToken && oldToken !== customToken) {
                if (!confirm('Si cambias el nombre del enlace, el enlace anterior dejará de funcionar. ¿Estás seguro?')) {
                    this.shareWeekModal.toggle.checked = true; // Stay active but don't change
                    this.shareWeekModal.tokenInput.value = oldToken; // Revert input
                    return;
                }
            }
        }

        $.ajax({
            url: cppFrontendData.ajaxUrl,
            method: 'POST',
            data: {
                action: 'cpp_toggle_share',
                nonce: cppFrontendData.nonce,
                clase_id: 'all',
                active: active,
                token: customToken
            },
            success: (response) => {
                if (response.success) {
                    this.applyShareStatus(response.data.status);
                    cpp.utils.showToast(response.data.message || (active ? 'Enlace activado' : 'Enlace desactivado'), 'success');
                } else {
                    this.shareWeekModal.toggle.checked = !active; // Revert switch
                    cpp.utils.showToast(response.data.message || 'Error al actualizar el estado de compartición', 'error');
                }
            },
            error: () => {
                this.shareWeekModal.toggle.checked = !active; // Revert switch
                cpp.utils.showToast('Error de conexión al servidor', 'error');
            }
        });
    },

    handleCopyShareLink() {
        this.shareWeekModal.linkInput.select();
        document.execCommand('copy');
        cpp.utils.showToast('Enlace copiado al portapapeles', 'success');
    },

    openPdfDownloadModal() {
        if (this.pdfDownloadModal.element) {
            this.pdfDownloadModal.element.style.display = 'block';
        }
    },

    closePdfDownloadModal() {
        if (this.pdfDownloadModal.element) {
            this.pdfDownloadModal.element.style.display = 'none';
        }
    },

    openPdfRangeModal() {
        this.closePdfDownloadModal();
        if (this.pdfRangeModal.element) {
            this.pdfRangeModal.element.style.display = 'block';
        }
    },

    closePdfRangeModal() {
        if (this.pdfRangeModal.element) {
            this.pdfRangeModal.element.style.display = 'none';
        }
    },

    handlePdfDownload(type, event = null) {
        if (event) {
            event.preventDefault();
        }

        let url = `${cppFrontendData.ajaxUrl}?action=cpp_download_programacion_pdf&type=${type}`;

        const urlParams = new URLSearchParams(window.location.search);
        const token = urlParams.get('shared_token');
        if (token) {
            url += `&shared_token=${token}`;
        }

        if (type === 'semana') {
            const weekDates = this.getWeekDates(this.semanaDate);
            const startOfWeek = weekDates[0].toISOString().slice(0, 10);
            url += `&start_of_week=${startOfWeek}`;
        } else if (type === 'rango') {
            const startDate = this.pdfRangeModal.startDateInput.value;
            const endDate = this.pdfRangeModal.endDateInput.value;
            if (!startDate || !endDate || new Date(startDate) > new Date(endDate)) {
                alert('Por favor, selecciona un rango de fechas válido.');
                return;
            }
            url += `&start_date=${startDate}&end_date=${endDate}`;
        }
        // No se necesitan parámetros extra para el tipo 'toda'

        window.open(url, '_blank');
        this.closePdfDownloadModal();
        this.closePdfRangeModal();
    },

    navigateToSesion(claseId, evaluacionId, sesionId) {
        if (!claseId || !evaluacionId || !sesionId) return;

        // --- FIX: Close the fullscreen tab view before navigating ---
        // This ensures the "Semana" tab closes and the "Programacion" tab is visible.
        const $closeButton = $('#cpp-close-fullscreen-tab-btn');
        if ($closeButton.length) {
            $closeButton.trigger('click');
        }

        // Check if we are already in the correct class
        if (this.currentClase && this.currentClase.id == claseId) {
            // We are in the correct class, just switch tab and load session.
            // Pass the sesionId directly to loadClass.
            this.loadClass(claseId, evaluacionId, sesionId, false); // don't render yet

            // The main app (cpp-cuaderno.js) handles the tab switching. We just need to trigger the click.
            $('.cpp-main-tab-link[data-tab="programacion"]').click();

            // After the tab is switched, we render our content.
            // A small delay might be needed for the tab switch to complete.
            setTimeout(() => {
                this.render();
            const sesionElement = document.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesionId}"]`);
            if (sesionElement) {
                sesionElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            }, 50);

        } else {
            // We need to switch to a different class.
            // Set a flag that processInitialData will use upon data loading.
            if (typeof cpp !== 'undefined') {
                cpp.pendingNavigation = {
                    target: 'programador',
                    claseId: claseId,
                    evaluacionId: evaluacionId,
                    sesionId: sesionId,
                };

                // Trigger the tab switch and class load in the main app
                $('.cpp-main-tab-link[data-tab="programacion"]').click();
                // --- FIX ---
                // Instead of calling a non-existent function, we find the corresponding
                // sidebar link for the class and trigger a click on it. This reuses
                // the existing, correct logic for switching classes.
                const sidebarLink = $(`.cpp-sidebar-clase-item[data-clase-id="${claseId}"] a`);
                if (sidebarLink.length) {
                    sidebarLink.click();
                } else {
                    console.error(`Error de navegación: No se encontró el enlace de la clase ${claseId} en la barra lateral.`);
                    // Opcional: mostrar un error al usuario
                    alert('Error: No se pudo cambiar a la clase seleccionada porque no se encontró en la lista.');
                }
            }
        }
    },

    handleDeleteSelectedSesions() {
        if (this.selectedSesiones.length === 0) {
            alert('Por favor, selecciona al menos una sesión para eliminar.');
            return;
        }

        const confirmMessage = `¿Estás seguro de que quieres eliminar ${this.selectedSesiones.length} ${this.selectedSesiones.length > 1 ? 'sesiones' : 'sesión'}? Esta acción no se puede deshacer.`;
        if (!confirm(confirmMessage)) {
            return;
        }

        let deleteActivities = false;
        const sessionsWithEvaluableActivities = this.selectedSesiones.some(sesionId => {
            const sesion = this.sesiones.find(s => s.id == sesionId);
            return sesion && sesion.actividades_programadas && sesion.actividades_programadas.some(act => act.tipo === 'evaluable');
        });

        if (sessionsWithEvaluableActivities) {
            deleteActivities = confirm("Algunas de las sesiones seleccionadas contienen actividades evaluables. ¿Deseas eliminar también estas actividades del cuaderno de notas?\n\n(Aceptar = SÍ, eliminar / Cancelar = NO, mantener y desvincular)");
        }

        if (this.isProcessing) return;
        this.isProcessing = true;

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        const idsToDelete = [...this.selectedSesiones];

        const data = new URLSearchParams({
            action: 'cpp_delete_multiple_sesiones',
            nonce: cppFrontendData.nonce,
            session_ids: JSON.stringify(idsToDelete),
            delete_activities: deleteActivities
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast(result.data.message || 'Sesiones eliminadas.');
                    } else {
                        this.showNotification(result.data.message || 'Sesiones eliminadas.');
                    }

                    // Actualizar estado local
                    this.sesiones = this.sesiones.filter(s => !idsToDelete.includes(s.id.toString()));

                    if (this.currentSesion && idsToDelete.includes(this.currentSesion.id.toString())) {
                        this.currentSesion = null;
                    }
                    this.selectedSesiones = [];

                    // Actualización selectiva del DOM
                    idsToDelete.forEach(id => {
                        const item = document.querySelector(`.cpp-sesion-list-item[data-sesion-id="${id}"]`);
                        if (item) item.remove();
                    });

                    // Re-enumerar y re-renderizar si es necesario
                    const list = document.querySelector('.cpp-sesiones-list-detailed');
                    const remainingSessions = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);

                    if (remainingSessions.length === 0) {
                        this.render();
                    } else {
                        remainingSessions.forEach((sesion, index) => {
                            const item = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesion.id}"]`);
                            if (item) {
                                item.querySelector('.cpp-sesion-number').textContent = `${index + 1}.`;
                            }
                        });

                        const rightCol = document.getElementById('cpp-programacion-right-col');
                        if (rightCol) rightCol.innerHTML = this.renderProgramacionTabRightColumn();
                    }

                    // Recalcular fechas
                    this.fetchAndApplyFechas(this.currentEvaluacionId);

                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                } else {
                    alert(result.data.message || 'Error al eliminar las sesiones.');
                }
            })
            .finally(() => {
                this.isProcessing = false;
                this.updateBulkActionsUI();
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },

    cancelSelection() {
        this.selectedSesiones = [];
        document.querySelectorAll('.cpp-sesion-checkbox:checked').forEach(cb => cb.checked = false);
        this.updateBulkActionsUI();
    },
    handleShiftSelection(endSesionId) {
        const sesionElements = Array.from(document.querySelectorAll('.cpp-sesion-list-item'));
        const allSesionIds = sesionElements.map(el => el.dataset.sesionId);

        const startIndex = allSesionIds.indexOf(this.lastClickedSesionId);
        const endIndex = allSesionIds.indexOf(endSesionId);

        if (startIndex === -1 || endIndex === -1) {
            return;
        }

        const [start, end] = [startIndex, endIndex].sort((a, b) => a - b);
        const idsToSelect = allSesionIds.slice(start, end + 1);

        // Reemplazar la selección actual con el nuevo rango
        this.selectedSesiones = idsToSelect;

        // Actualizar checkboxes
        sesionElements.forEach(el => {
            const checkbox = el.querySelector('.cpp-sesion-checkbox');
            if (checkbox) {
                checkbox.checked = this.selectedSesiones.includes(el.dataset.sesionId);
            }
        });

        this.updateBulkActionsUI();
    },

    // --- Lógica de la App ---
    handleInlineEdit(element) {
        const newContent = element.innerHTML;
        if (newContent === this.originalContent) return;

        // --- FIX: Identificar la sesión por el DOM para evitar problemas de concurrencia ---
        const detailContainer = element.closest('.cpp-sesion-detail-container');
        const sesionId = detailContainer ? detailContainer.dataset.sesionId : (this.currentSesion ? this.currentSesion.id : null);
        const sesion = this.sesiones.find(s => s.id == sesionId);
        const field = element.dataset.field;

        if (!sesion || !field) return;

        // Guardamos una copia sin las actividades para no enviar datos innecesarios
        const { actividades_programadas, ...sesionToSave } = sesion;

        this.saveSesion(null, false, { ...sesionToSave, [field]: newContent });
    },

    addInlineSesion(afterSesionId) {
        const newSession = {
            clase_id: this.currentClase.id,
            evaluacion_id: this.currentEvaluacionId,
            titulo: 'Nueva Sesión',
        };

        const data = new URLSearchParams({
            action: 'cpp_add_inline_sesion',
            nonce: cppFrontendData.nonce,
            sesion: JSON.stringify(newSession),
            after_sesion_id: afterSesionId
        });

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success && result.data.sesion) {
                    const newSesion = result.data.sesion;
                    const afterId = result.data.after_sesion_id;
                    const afterIndex = this.sesiones.findIndex(s => s.id == afterId);

                    if (afterIndex > -1) {
                        this.sesiones.splice(afterIndex + 1, 0, newSesion);
                    } else {
                        this.sesiones.push(newSesion);
                    }
                    this.currentSesion = newSesion;

                    // --- FIX: Reordenar y redibujar para asegurar orden cronológico ---
                    this.fetchAndApplyFechas(this.currentEvaluacionId).then(() => {
                        const list = document.querySelector('.cpp-sesiones-list-detailed');
                        if (list) {
                            list.innerHTML = this.renderSesionList();
                            this.makeSesionesSortable();

                             // 4. Actualizar estado y hacer scroll
                            const newActiveElement = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${newSesion.id}"]`);
                             if (newActiveElement) {
                                newActiveElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            }

                            const rightCol = document.getElementById('cpp-programacion-right-col');
                            if (rightCol) rightCol.innerHTML = this.renderProgramacionTabRightColumn();
                            this.makeActividadesSortable();

                            // --- AUTO-FOCUS Y SELECCIÓN DEL TÍTULO ---
                            const titleElement = document.querySelector(`.cpp-sesion-detail-title[data-field="titulo"]`);
                            if (titleElement) {
                                setTimeout(() => {
                                    titleElement.focus();
                                    const range = document.createRange();
                                    const sel = window.getSelection();
                                    range.selectNodeContents(titleElement);
                                    sel.removeAllRanges();
                                    sel.addRange(range);
                                }, 50);
                            }
                        }
                    });

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Sesión añadida.');
                    }

                    // --- AÑADIDO: Recargar cuaderno si es necesario ---
                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }

                } else if (result.success) { // Fallback
                    const newSesionId = result.data.new_sesion_id || null;
                    this.fetchData(this.currentClase.id, this.currentEvaluacionId, newSesionId);
                } else {
                    alert('Error al añadir la sesión en línea.');
                }
            })
            .finally(() => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },
    loadClass(claseId, evaluacionIdToSelect = null, sesionIdToSelect = null, renderAfter = true) {
        // --- FIX: Check for pending navigation when a class is loaded ---
        // La navegación pendiente tiene prioridad sobre el sesionIdToSelect pasado como argumento
        if (typeof cpp !== 'undefined' && cpp.pendingNavigation && cpp.pendingNavigation.target === 'programador' && cpp.pendingNavigation.claseId == claseId) {
            const nav = cpp.pendingNavigation;
            evaluacionIdToSelect = nav.evaluacionId;
            sesionIdToSelect = nav.sesionId;
            // Limpiar la bandera para que no se reutilice
            delete cpp.pendingNavigation;
        }

        this.currentClase = this.clases.find(c => c.id == claseId);
        if (!this.currentClase) {
            this.tabContents.programacion.innerHTML = `<p style="color:red;">Error: No se encontró la clase con ID ${claseId}.</p>`;
            return;
        }

        // Priorizar el ID de evaluación pasado explícitamente (o desde pendingNavigation)
        if (evaluacionIdToSelect && (evaluacionIdToSelect === 'final' || this.currentClase.evaluaciones.some(e => e.id == evaluacionIdToSelect))) {
            this.currentEvaluacionId = evaluacionIdToSelect;
        } else {
            // Si no hay uno explícito, usar el de localStorage
            let savedEvalId = null;
            const localStorageKey = 'cpp_last_opened_eval_clase_' + this.currentClase.id;
            try {
                savedEvalId = localStorage.getItem(localStorageKey);
            } catch (e) {
                console.warn("No se pudo acceder a localStorage:", e);
            }

            if (savedEvalId && this.currentClase.evaluaciones.some(e => e.id == savedEvalId)) {
                this.currentEvaluacionId = savedEvalId;
            } else {
                // Como último recurso, usar la primera evaluación
                this.currentEvaluacionId = this.currentClase.evaluaciones.length > 0 ? this.currentClase.evaluaciones[0].id : null;
            }
        }

        // Guardar la evaluación seleccionada (ya sea la explícita, la de storage o la primera) para consistencia
        if (this.currentEvaluacionId) {
            try {
                const localStorageKey = 'cpp_last_opened_eval_clase_' + this.currentClase.id;
                localStorage.setItem(localStorageKey, this.currentEvaluacionId);
            } catch (e) {
                console.warn("No se pudo guardar en localStorage:", e);
            }
        }

        // Sincronizar con el estado global
        if (typeof cpp !== 'undefined') {
            cpp.currentEvaluacionId = this.currentEvaluacionId;
        }

        this.selectedSesiones = [];
        if (sesionIdToSelect) {
            this.currentSesion = this.sesiones.find(s => s.id == sesionIdToSelect) || null;
        } else {
            this.currentSesion = null;
        }

        if (renderAfter) {
            this.render();
            // --- FIX: Cargar fechas en segundo plano ---
            this.fetchAndApplyFechas(this.currentEvaluacionId);

            if (sesionIdToSelect) {
                // Use a small delay to ensure the DOM is fully updated before scrolling
                setTimeout(() => {
                    const sesionElement = document.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesionIdToSelect}"]`);
                    if (sesionElement) {
                        sesionElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                }, 100);
            }
        } else {
            this.updateBulkActionsUI();
        }
    },
    // La lógica de switchTab ahora es manejada por cpp-cuaderno.js
    addTimeSlot() {
        const newSlot = prompt('Nuevo tramo horario (ej: 13:00):', '13:00');
        if (newSlot && /^\d{2}:\d{2}$/.test(newSlot) && !this.config.time_slots.includes(newSlot)) {
            this.config.time_slots.push(newSlot);
            this.config.time_slots.sort();
            this.saveHorario(true);
        } else if (newSlot) { alert('Formato no válido o el tramo ya existe. Usa HH:MM.'); }
    },
    deleteTimeSlot(slotValue) {
        if (!confirm(`¿Seguro que quieres eliminar el tramo horario de las ${slotValue}?`)) return;
        this.config.time_slots = this.config.time_slots.filter(slot => slot !== slotValue);
        Object.keys(this.config.horario).forEach(day => { if (this.config.horario[day][slotValue]) delete this.config.horario[day][slotValue]; });
        this.saveHorario(true);
    },
    handleTimeSlotEdit(element) {
        const originalValue = element.dataset.originalValue;
        const newValue = element.textContent.trim();
        const index = this.config.time_slots.indexOf(originalValue);
        if (newValue === originalValue) return;
        if (!/^\d{2}:\d{2}$/.test(newValue) || this.config.time_slots.includes(newValue)) { alert('Formato no válido o el tramo ya existe.'); element.textContent = originalValue; return; }
        if (index > -1) {
            this.config.time_slots[index] = newValue;
            Object.keys(this.config.horario).forEach(day => {
                if (this.config.horario[day][originalValue]) { this.config.horario[day][newValue] = this.config.horario[day][originalValue]; delete this.config.horario[day][originalValue]; }
            });
            this.config.time_slots.sort();
            this.saveHorario(true);
        }
    },
    openSesionModal() {
        this.sesionModal.form.reset();
        this.sesionModal.claseIdInput.value = this.currentClase.id;
        this.sesionModal.evaluacionIdInput.value = this.currentEvaluacionId;
        this.sesionModal.title.textContent = 'Nueva Sesión';
        this.sesionModal.idInput.value = '';
        this.sesionModal.element.style.display = 'block';
    },
    closeSesionModal() { this.sesionModal.element.style.display = 'none'; },

    openConfigModal() {
        this.populateConfigModal();
        this.configModal.element.style.display = 'block';
    },
    closeConfigModal() {
        this.configModal.element.style.display = 'none';
    },

    addHoliday() {
        const dateInput = document.getElementById('cpp-new-holiday-date');
        const nameInput = document.getElementById('cpp-new-holiday-name');
        const date = dateInput.value;
        const name = nameInput.value.trim();

        if (!date) {
            alert('Por favor, selecciona una fecha para el festivo.');
            return;
        }

        // Modo Añadir
        const exists = this.config.calendar_config.holidays.some(h => {
            const hDate = (typeof h === 'string') ? h : h.date;
            return hDate === date;
        });

        if (exists) {
            alert('Esa fecha ya está en la lista de festivos.');
            return;
        }
        this.config.calendar_config.holidays.push({ date, name });

        this.config.calendar_config.holidays.sort((a, b) => {
            const dateA = (typeof a === 'string') ? a : a.date;
            const dateB = (typeof b === 'string') ? b : b.date;
            return dateA.localeCompare(dateB);
        });

        this.persistConfig().then(success => {
            if (success) {
                this.renderHolidaysList();
                dateInput.value = '';
                nameInput.value = '';
            }
        });
    },

    loadHolidayForEdit(index) {
        this.editingHolidayIndex = index;
        this.renderHolidaysList();

        // Enfocar el input de nombre al entrar en modo edición
        const row = document.querySelector(`.cpp-list-item[data-index="${index}"]`);
        if (row) {
            const nameInput = row.querySelector('.cpp-inline-edit-name');
            if (nameInput) nameInput.focus();
        }
    },

    saveHolidayInline(index) {
        const list = document.getElementById('cpp-holidays-list');
        const row = list ? list.querySelector(`.cpp-list-item[data-index="${index}"]`) : null;
        if (!row) return;

        const date = row.querySelector('.cpp-inline-edit-date').value;
        const name = row.querySelector('.cpp-inline-edit-name').value.trim();

        if (!date) {
            alert('Por favor, selecciona una fecha para el festivo.');
            return;
        }

        this.config.calendar_config.holidays[index] = { date, name };

        this.config.calendar_config.holidays.sort((a, b) => {
            const dateA = (typeof a === 'string') ? a : a.date;
            const dateB = (typeof b === 'string') ? b : b.date;
            return dateA.localeCompare(dateB);
        });

        this.persistConfig().then(success => {
            if (success) {
                this.editingHolidayIndex = null;
                this.renderHolidaysList();
            }
        });
    },

    cancelHolidayEdit() {
        // Esta función ahora solo limpia el formulario inferior si existiera algún uso residual
        document.getElementById('cpp-new-holiday-date').value = '';
        document.getElementById('cpp-new-holiday-name').value = '';
    },

    removeHoliday(index) {
        if (!confirm('¿Seguro que quieres eliminar este festivo?')) return;
        if (this.editingHolidayIndex == index) {
            this.editingHolidayIndex = null;
        }
        this.config.calendar_config.holidays.splice(index, 1);
        this.persistConfig().then(() => this.renderHolidaysList());
    },

    addVacation() {
        const startInput = document.getElementById('cpp-new-vacation-start');
        const endInput = document.getElementById('cpp-new-vacation-end');
        const nameInput = document.getElementById('cpp-new-vacation-name');
        const start = startInput.value;
        const end = endInput.value;
        const name = nameInput.value.trim();

        if (start && end && new Date(start) <= new Date(end)) {
            this.config.calendar_config.vacations.push({ start, end, name });
            this.persistConfig().then(success => {
                if (success) {
                    this.renderVacationsList();
                    startInput.value = '';
                    endInput.value = '';
                    nameInput.value = '';
                }
            });
        } else {
            alert('Por favor, selecciona un periodo de vacaciones válido.');
        }
    },

    loadVacationForEdit(index) {
        this.editingVacationIndex = index;
        this.renderVacationsList();

        const row = document.querySelector(`.cpp-list-item[data-index="${index}"]`);
        if (row) {
            const nameInput = row.querySelector('.cpp-inline-edit-name');
            if (nameInput) nameInput.focus();
        }
    },

    saveVacationInline(index) {
        const list = document.getElementById('cpp-vacations-list');
        const row = list ? list.querySelector(`.cpp-list-item[data-index="${index}"]`) : null;
        if (!row) return;

        const start = row.querySelector('.cpp-inline-edit-start').value;
        const end = row.querySelector('.cpp-inline-edit-end').value;
        const name = row.querySelector('.cpp-inline-edit-name').value.trim();

        if (start && end && new Date(start) <= new Date(end)) {
            this.config.calendar_config.vacations[index] = { start, end, name };

            this.persistConfig().then(success => {
                if (success) {
                    this.editingVacationIndex = null;
                    this.renderVacationsList();
                }
            });
        } else {
            alert('Por favor, selecciona un periodo de vacaciones válido.');
        }
    },

    cancelVacationEdit() {
        document.getElementById('cpp-new-vacation-start').value = '';
        document.getElementById('cpp-new-vacation-end').value = '';
        document.getElementById('cpp-new-vacation-name').value = '';
    },

    removeVacation(index) {
        if (!confirm('¿Seguro que quieres eliminar este periodo de vacaciones?')) return;
        if (this.editingVacationIndex == index) {
            this.editingVacationIndex = null;
        }
        this.config.calendar_config.vacations.splice(index, 1);
        this.persistConfig().then(() => this.renderVacationsList());
    },

    // --- Lógica de Datos (AJAX) ---
    populateConfigModal: function() {
        const config = this.config.calendar_config;
        if (!config) return;
        const form = document.querySelector('#cpp-config-form');
        if (!form) return;

        form.querySelectorAll('input[name="working_days"]').forEach(checkbox => {
            if (config.working_days) {
                checkbox.checked = config.working_days.includes(checkbox.value);
            }
        });

        this.renderHolidaysList();
        this.renderVacationsList();
    },

    renderHolidaysList() {
        const list = document.getElementById('cpp-holidays-list');
        const holidays = this.config.calendar_config.holidays || [];
        const editSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z"/></svg>';
        const deleteSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>';
        const saveSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>';

        list.innerHTML = holidays.map((holiday, index) => {
            const isEditing = this.editingHolidayIndex == index;
            const date = (typeof holiday === 'string') ? holiday : holiday.date;
            const name = (typeof holiday === 'string') ? '' : (holiday.name || '');

            if (isEditing) {
                return `
                    <div class="cpp-list-item editing" data-index="${index}">
                        <div style="display: flex; gap: 10px; flex-grow: 1; align-items: center;">
                            <input type="date" class="cpp-inline-edit-date" value="${this.escapeHtml(date)}" style="width: auto;">
                            <input type="text" class="cpp-inline-edit-name" value="${this.escapeHtml(name)}" placeholder="Nombre..." style="flex-grow: 1;" maxlength="40">
                        </div>
                        <div class="cpp-list-item-actions">
                            <button type="button" class="cpp-btn-icon-minimal cpp-save-holiday-inline-btn" title="Guardar">${saveSVG}</button>
                            <button type="button" class="cpp-btn-icon-minimal cpp-cancel-holiday-inline-btn" title="Cancelar">${deleteSVG}</button>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="cpp-list-item" data-index="${index}">
                    <div style="display: flex; flex-direction: column; flex-grow: 1;">
                        <strong>${this.escapeHtml(date)}</strong>
                        ${name ? `<small>${this.escapeHtml(name)}</small>` : ''}
                    </div>
                    <div class="cpp-list-item-actions">
                        <button type="button" class="cpp-btn-icon-minimal cpp-edit-holiday-btn" title="Editar">${editSVG}</button>
                        <button type="button" class="cpp-remove-btn cpp-remove-holiday-btn" title="Eliminar">${deleteSVG}</button>
                    </div>
                </div>
            `;
        }).join('');
    },

    renderVacationsList() {
        const list = document.getElementById('cpp-vacations-list');
        const vacations = this.config.calendar_config.vacations || [];
        const editSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z"/></svg>';
        const deleteSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>';
        const saveSVG = '<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 0 24 24" width="20px" fill="currentColor" style="pointer-events: none;"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>';

        list.innerHTML = vacations.map((vac, index) => {
            const isEditing = this.editingVacationIndex == index;

            if (isEditing) {
                return `
                    <div class="cpp-list-item editing" data-index="${index}">
                        <div style="display: flex; flex-direction: column; gap: 5px; flex-grow: 1;">
                            <div style="display: flex; gap: 10px; align-items: center;">
                                <span>De</span> <input type="date" class="cpp-inline-edit-start" value="${this.escapeHtml(vac.start)}">
                                <span>a</span> <input type="date" class="cpp-inline-edit-end" value="${this.escapeHtml(vac.end)}">
                            </div>
                            <input type="text" class="cpp-inline-edit-name" value="${this.escapeHtml(vac.name || '')}" placeholder="Nombre del periodo..." maxlength="40">
                        </div>
                        <div class="cpp-list-item-actions">
                            <button type="button" class="cpp-btn-icon-minimal cpp-save-vacation-inline-btn" title="Guardar">${saveSVG}</button>
                            <button type="button" class="cpp-btn-icon-minimal cpp-cancel-vacation-inline-btn" title="Cancelar">${deleteSVG}</button>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="cpp-list-item" data-index="${index}">
                    <div style="display: flex; flex-direction: column; flex-grow: 1;">
                        <strong>${this.escapeHtml(vac.start)} al ${this.escapeHtml(vac.end)}</strong>
                        ${vac.name ? `<small>${this.escapeHtml(vac.name)}</small>` : ''}
                    </div>
                    <div class="cpp-list-item-actions">
                        <button type="button" class="cpp-btn-icon-minimal cpp-edit-vacation-btn" title="Editar">${editSVG}</button>
                        <button type="button" class="cpp-remove-btn cpp-remove-vacation-btn" title="Eliminar">${deleteSVG}</button>
                    </div>
                </div>
            `;
        }).join('');
    },

    saveConfig(e) {
        e.preventDefault();
        const form = e.target;
        const workingDays = Array.from(form.querySelectorAll('input[name="working_days"]:checked')).map(cb => cb.value);

        this.config.calendar_config.working_days = workingDays;

        this.persistConfig(true).then(success => {
            if (success) {
                alert('Configuración guardada.');
                this.closeConfigModal();
                this.render();
            }
        });
    },

    persistConfig(showFullOverlay = false) {
        if (this.isProcessing) return Promise.resolve(false);
        this.isProcessing = true;

        if (showFullOverlay && cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        const data = new URLSearchParams({
            action: 'cpp_save_programador_config',
            nonce: cppFrontendData.nonce,
            calendar_config: JSON.stringify(this.config.calendar_config)
        });

        return fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    return true;
                } else {
                    alert(result.data.message || 'Error al guardar la configuración.');
                    return false;
                }
            })
            .catch(err => {
                console.error('Error persisting config:', err);
                return false;
            })
            .finally(() => {
                this.isProcessing = false;
                if (showFullOverlay && cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },

    fetchDataFromServer() {
        const urlParams = new URLSearchParams(window.location.search);
        const token = urlParams.get('shared_token');

        if (token) {
            return fetch(`${cppFrontendData.ajaxUrl}?action=cpp_get_public_programador_data&token=${token}`)
                .then(res => res.json());
        }

        const data = new URLSearchParams({ action: 'cpp_get_programador_all_data', nonce: cppFrontendData.nonce });
        return fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json());
    },

    processInitialData(result, initialClaseId, evaluacionIdToSelect = null, sesionIdToSelect = null) {
        if (result.success) {
            this.clases = result.data.clases || [];
            this.config = result.data.config || { time_slots: [], horario: {} };
            this.sesiones = result.data.sesiones || [];

            if (result.data.is_public && result.data.simbolos) {
                this.simbolos = result.data.simbolos;
            } else {
                this.fetchSimbolos(); // Cargar símbolos
            }

            if (this.clases.length > 0) {
                if (initialClaseId) {
                    // La lógica de pendingNavigation ahora está en loadClass.
                    // Simplemente llamamos a loadClass y ella se encargará de todo.
                    this.loadClass(initialClaseId, evaluacionIdToSelect, sesionIdToSelect, true);
                } else if (result.data.is_public || window.isCppSharedView) {
                    // In public view, we load the first available class and render the week view
                    this.share_info = result.data.share_info;
                    const firstClaseId = (this.clases && this.clases.length > 0) ? this.clases[0].id : null;
                    if (firstClaseId) {
                        this.loadClass(firstClaseId, null, null, true);
                        this.renderSemanaTab();
                    }
                } else if (this.tabContents.programacion) {
                    this.tabContents.programacion.innerHTML = '<p>No se ha seleccionado ninguna clase.</p>';
                }
            } else {
                this.tabContents.programacion.innerHTML = '<p>No tienes clases creadas. Por favor, ve al Cuaderno y crea al menos una clase.</p>';
            }
        } else {
            const errorMsg = `<p style="color:red; text-align:center; padding: 20px;">${result.data?.message || 'Error al cargar los datos del programador.'}</p>`;
            this.tabContents.programacion.innerHTML = errorMsg;
            this.tabContents.semana.innerHTML = errorMsg;
        }
    },

    fetchData(initialClaseId, evaluacionIdToSelect = null, sesionIdToSelect = null) {
        // Solo mostramos el loader de pantalla completa si es la primera carga o cambio de clase,
        // para otras actualizaciones usamos el spinner discreto.
        const useFullLoader = !this.clases || this.clases.length === 0 || (this.currentClase && this.currentClase.id != initialClaseId);

        if (useFullLoader) {
            if (cpp.utils && typeof cpp.utils.showLoader === 'function') {
                cpp.utils.showLoader();
            }
        } else {
            if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
                cpp.utils.showSpinner();
            }
        }

        this.fetchDataFromServer().then(result => {
            this.processInitialData(result, initialClaseId, evaluacionIdToSelect, sesionIdToSelect);
        }).finally(() => {
            if (useFullLoader) {
                if (cpp.utils && typeof cpp.utils.hideLoader === 'function') {
                    cpp.utils.hideLoader();
                }
            } else {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            }
        });
    },

    fetchSimbolos() {
        const data = new URLSearchParams({
            action: 'cpp_get_programador_simbolos',
            nonce: cppFrontendData.nonce,
        });

        return fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    this.simbolos = result.data.simbolos;
                } else {
                    console.error('Error al cargar los símbolos del programador.');
                }
            });
    },

    saveActividadesOrder(sesionId, newOrder) {
        const data = new URLSearchParams({
            action: 'cpp_save_programador_actividades_order',
            nonce: cppFrontendData.nonce,
            sesion_id: sesionId,
            orden: JSON.stringify(newOrder)
        });

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Orden de actividades guardado.');
                    } else {
                        this.showNotification('Orden de actividades guardado.');
                    }

                    // Actualizar el orden localmente
                    if (this.currentSesion && this.currentSesion.id == sesionId && this.currentSesion.actividades_programadas) {
                        const actividadMap = new Map(this.currentSesion.actividades_programadas.map(a => [a.id.toString(), a]));
                        this.currentSesion.actividades_programadas = newOrder
                            .map(id => actividadMap.get(id.toString()))
                            .filter(a => a !== undefined);
                    }
                } else {
                    this.showNotification(result.data.message || 'Error al guardar el orden de las actividades.', 'error');
                    this.fetchData(this.currentClase.id, this.currentEvaluacionId);
                }
            })
            .finally(() => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },
    saveHorario(showNotification = false) {
        const newHorario = {};
        const container = this.tabContents.horario || document;
        container.querySelectorAll('#cpp-horario-table tbody tr').forEach(tr => {
            tr.querySelectorAll('td[data-day]').forEach(td => {
                const day = td.dataset.day;
                const slot = td.dataset.slot;
                const claseId = td.querySelector('.cpp-horario-clase-selector').value;
                const notas = td.querySelector('.cpp-horario-notas-input').value;

                if (claseId || notas.trim() !== '') {
                    if (!newHorario[day]) {
                        newHorario[day] = {};
                    }
                    newHorario[day][slot] = {
                        claseId: claseId,
                        notas: notas.trim()
                    };
                }
            });
        });
        this.config.horario = newHorario;
        const data = new URLSearchParams({ action: 'cpp_save_programador_horario', nonce: cppFrontendData.nonce, horario: JSON.stringify(this.config.horario), time_slots: JSON.stringify(this.config.time_slots) });
        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data }).then(res => res.json()).then(result => {
            if (result.success) {
                if (showNotification) this.showNotification('Horario guardado.');
                this.render();
            } else { this.showNotification('Error al guardar el horario.', 'error'); }
        });
    },
    saveSesion(e, fromModal = false, inlineData = null) {
        if (e) e.preventDefault();
        if (this.isProcessing) return;
        this.isProcessing = true;

        let sesionData;
        const $btn = this.sesionModal.form.querySelector('button[type="submit"]');
        const originalBtnHtml = $btn ? $btn.innerHTML : '';
        if ($btn) {
            $btn.disabled = true;
            $btn.innerHTML = '<span class="dashicons dashicons-update dashicons-spin"></span> Guardando...';
        }

        if (fromModal) {
            sesionData = { id: this.sesionModal.idInput.value, clase_id: this.sesionModal.claseIdInput.value, evaluacion_id: this.sesionModal.evaluacionIdInput.value, titulo: this.sesionModal.tituloInput.value, descripcion: this.sesionModal.descripcionInput.value };
        } else {
            sesionData = inlineData;
        }

        const data = new URLSearchParams({ action: 'cpp_save_programador_sesion', nonce: cppFrontendData.nonce, sesion: JSON.stringify(sesionData) });

        // No mostramos el spinner para ediciones inline para no bloquear la interfaz
        // y evitar que se "pierdan" los clics en botones al perder el foco.
        // La notificación toast al final es suficiente feedback.
        if (fromModal && cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    if (fromModal) this.closeSesionModal();

                    // Determinar la sesión actualizada, ya sea desde la respuesta o desde los datos enviados
                    let updatedSesion = result.data.sesion || sesionData;
                    if (result.data.sesion_id && !updatedSesion.id) {
                        updatedSesion.id = result.data.sesion_id;
                    }

                    const index = this.sesiones.findIndex(s => s.id == updatedSesion.id);
                    const isNew = index === -1;

                    if (isNew) {
                        this.sesiones.push(updatedSesion);
                    } else {
                        // Mantener las actividades que ya estaban cargadas para no perderlas en la actualización
                        updatedSesion.actividades_programadas = this.sesiones[index].actividades_programadas;
                        this.sesiones[index] = updatedSesion;
                    }

                    // Sincronizar currentSesion solo si el ID coincide (evitar sobreescribir si el usuario ha cambiado de sesión mientras se guardaba)
                    if (this.currentSesion && this.currentSesion.id == updatedSesion.id) {
                        this.currentSesion = this.sesiones[index === -1 ? this.sesiones.length - 1 : index];
                    }

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Sesión guardada.');
                    } else {
                        this.showNotification('Sesión guardada.');
                    }

                    // Lógica de renderizado selectivo para evitar recargas completas
                    if (isNew) {
                        const noSesionesContainer = document.querySelector('.cpp-no-sesiones-container');
                        if (noSesionesContainer) {
                            // Si no había sesiones, es necesario un render completo para construir la nueva estructura
                            this.render();
                        } else {
                            const list = document.querySelector('.cpp-sesiones-list-detailed');
                            const sesionesFiltradas = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);
                            const newDisplayIndex = sesionesFiltradas.length - 1;
                            const newItemHTML = this.renderSingleSesionItemHTML(updatedSesion, newDisplayIndex);
                            list.insertAdjacentHTML('beforeend', newItemHTML);

                            // SOLO marcar como activo si es realmente la sesión actual
                            if (this.currentSesion && this.currentSesion.id == updatedSesion.id) {
                                const newActiveElement = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${updatedSesion.id}"]`);
                                if (newActiveElement) {
                                    const oldActive = list.querySelector('.cpp-sesion-list-item.active');
                                    if (oldActive) oldActive.classList.remove('active');
                                    newActiveElement.classList.add('active');
                                }
                            }
                        }
                    } else {
                        const listItem = document.querySelector(`.cpp-sesion-list-item[data-sesion-id="${updatedSesion.id}"]`);
                        if (listItem) {
                            // --- Update DOM without replacing the element to preserve scroll ---
                            const s = updatedSesion; // The updated session

                            // Update Title and Date
                            const titleElement = listItem.querySelector('.cpp-sesion-title');
                            if (titleElement) {
                                const fechaMostrada = this.formatSessionDate(s.fecha_calculada, { day: 'numeric', month: 'short' });
                                const titleHTML = fechaMostrada
                                    ? `${s.titulo}<br><small class="cpp-sesion-date">${fechaMostrada}</small>`
                                    : s.titulo;
                                titleElement.innerHTML = titleHTML;
                            }

                            // Update Symbol
                            const simboloContainer = listItem.querySelector('.cpp-sesion-simbolo-container');
                            if (simboloContainer) {
                                const simboloData = (s.simbolo_id && this.simbolos && this.simbolos[s.simbolo_id]) ? this.simbolos[s.simbolo_id] : null;
                                const simboloHTML = simboloData ? `<span class="cpp-sesion-simbolo">${simboloData.simbolo}</span>` : '';
                                const simboloTitle = simboloData ? (simboloData.leyenda || '') : '';
                                simboloContainer.innerHTML = simboloHTML;
                                simboloContainer.title = simboloTitle;
                            }

                            // Update 'today' class
                            const today = new Date();
                            const todayYMD = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
                            const isToday = s.fecha_calculada === todayYMD;
                            if (isToday) {
                                listItem.classList.add('cpp-sesion-hoy');
                            } else {
                                listItem.classList.remove('cpp-sesion-hoy');
                            }

                            // SOLO asegurar que es activo si realmente lo es en el estado global
                            if (this.currentSesion && this.currentSesion.id == updatedSesion.id) {
                                listItem.classList.add('active');
                            } else {
                                listItem.classList.remove('active');
                            }
                        }
                    }

                    // Solo actualizamos la columna derecha si el guardado vino de un modal (cambio mayor)
                    // o si es una sesión nueva. Para ediciones inline del título/descripción,
                    // no redibujamos la derecha para evitar perder el foco de otras acciones concurrentes.
                    if (fromModal || isNew) {
                        const rightCol = document.getElementById('cpp-programacion-right-col');
                        if (rightCol) {
                            rightCol.innerHTML = this.renderProgramacionTabRightColumn();
                            this.makeActividadesSortable();
                        }
                    }
                    this.fetchAndApplyFechas(this.currentEvaluacionId).then(() => {
                        // --- FIX: Reordenar después de guardar para mantener el orden cronológico ---
                        if (!isNew) {
                            const list = document.querySelector('.cpp-sesiones-list-detailed');
                            if (list) {
                                list.innerHTML = this.renderSesionList();
                                this.makeSesionesSortable();
                            }
                        }
                    });

                } else {
                    alert(result.data.message || 'Error al guardar.');
                }
            })
            .finally(() => {
                this.isProcessing = false;
                if ($btn) {
                    $btn.disabled = false;
                    $btn.innerHTML = originalBtnHtml;
                }
                if (fromModal && cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },
    handleStartTypeChange(type) {
        const dateContainer = document.getElementById('cpp-start-date-input-container');
        const evalContainer = document.getElementById('cpp-start-eval-input-container');
        if (type === 'after') {
            if (dateContainer) dateContainer.style.display = 'none';
            if (evalContainer) evalContainer.style.display = 'inline-block';
        } else {
            if (dateContainer) dateContainer.style.display = 'inline-block';
            if (evalContainer) evalContainer.style.display = 'none';
            this.saveStartDate();
        }
    },

    async saveStartDate() {
        if (!this.currentEvaluacionId) return;

        const typeSelector = document.getElementById('cpp-start-type-selector');
        const startType = typeSelector ? typeSelector.value : 'date';
        let startDate = null;
        let startEvalId = null;

        if (startType === 'after') {
            const evalSelector = document.getElementById('cpp-start-eval-selector');
            startEvalId = evalSelector ? evalSelector.value : null;
            if (!startEvalId) {
                alert('Por favor, selecciona una evaluación de referencia.');
                return;
            }
        } else {
            const dateSelector = document.getElementById('cpp-start-date-selector');
            startDate = dateSelector ? dateSelector.value : null;

            if (startDate) {
                const date = new Date(`${startDate}T12:00:00Z`);
                const dayOfWeek = date.getUTCDay();
                const dayMapping = {0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat'};
                const dayKey = dayMapping[dayOfWeek];

                const isWorkingDay = this.config.calendar_config.working_days.includes(dayKey);
                const classIdInHorario = Object.values(this.config.horario[dayKey] || {}).some(slot => slot.claseId === String(this.currentClase.id));

                if (!isWorkingDay || !classIdInHorario) {
                    alert('La fecha de inicio debe ser un día lectivo en el que esta clase tenga horas asignadas en el horario.');
                    const currentEval = this.currentClase.evaluaciones.find(e => e.id == this.currentEvaluacionId);
                    if (dateSelector) dateSelector.value = currentEval ? currentEval.start_date || '' : '';
                    return;
                }
            }
        }

        // --- Client-side conflict check ---
        const checkData = new URLSearchParams({
            action: 'cpp_check_schedule_conflict',
            nonce: cppFrontendData.nonce,
            evaluacion_id: this.currentEvaluacionId,
            start_type: startType,
            start_date: startDate || '',
            start_evaluacion_id: startEvalId || ''
        });

        try {
            const response = await fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: checkData });
            const result = await response.json();

            if (result.success && result.data.conflict) {
                if (result.data.circular) {
                    alert('No se puede seleccionar esa evaluación porque crearía una dependencia circular.');
                } else {
                    alert('La fecha de inicio seleccionada crea un conflicto de horario con otra evaluación. Por favor, elige una opción diferente.');
                }
                this.renderProgramacionTab();
                return;
            }
        } catch (error) {
            console.error("Error en la verificación de conflicto de horario:", error);
        }

        const data = new URLSearchParams({
            action: 'cpp_save_start_date',
            nonce: cppFrontendData.nonce,
            evaluacion_id: this.currentEvaluacionId,
            start_type: startType,
            start_date: startDate || '',
            start_evaluacion_id: startEvalId || ''
        });

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data }).then(res => res.json()).then(result => {
            if (result.success) {
                const currentEval = this.currentClase.evaluaciones.find(e => e.id == this.currentEvaluacionId);
                if (currentEval) {
                    currentEval.start_date = startType === 'date' ? startDate : null;
                    currentEval.start_evaluacion_id = startType === 'after' ? startEvalId : null;
                }

                if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                    cpp.utils.showToast('Fecha de inicio actualizada.');
                }

                // Recargar los datos del servidor para asegurar que todas las evaluaciones de la clase con dependencias estén actualizadas
                this.fetchData(this.currentClase.id, this.currentEvaluacionId, this.currentSesion ? this.currentSesion.id : null);

                if (result.data.needs_gradebook_reload) {
                    document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                }
            } else {
                alert(result.data.message || 'Error al guardar la fecha.');
                this.renderProgramacionTab();
            }
        }).finally(() => {
            if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                cpp.utils.hideSpinner();
            }
        });
    },
    deleteSesion(sesionId) {
        const sesionToDelete = this.sesiones.find(s => s.id == sesionId);
        if (!sesionToDelete) {
            alert('Error: No se pudo encontrar la sesión a eliminar.');
            return;
        }

        const hasEvaluableActivities = sesionToDelete.actividades_programadas && sesionToDelete.actividades_programadas.some(act => act.tipo === 'evaluable');
        let deleteActivities = false;

        if (hasEvaluableActivities) {
            if (!confirm("¿Seguro que quieres eliminar esta sesión? Contiene actividades evaluables.")) {
                return; // El usuario canceló la eliminación de la sesión por completo
            }
            // Si confirma, ahora preguntamos qué hacer con las actividades
            deleteActivities = confirm("¿Deseas eliminar también las actividades evaluables asociadas del cuaderno de notas?\n\n(Aceptar = SÍ, eliminar actividades / Cancelar = NO, mantener actividades)");
        } else {
            if (!confirm('¿Seguro que quieres eliminar esta sesión?')) {
                return;
            }
        }

        if (this.isProcessing) return;
        this.isProcessing = true;

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        // --- LÓGICA PARA SELECCIONAR LA SESIÓN ANTERIOR ---
        const sesionesFiltradas = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);
        const currentIndex = sesionesFiltradas.findIndex(s => s.id == sesionId);
        let nextSesionToSelect = null;
        if (currentIndex > 0) {
            nextSesionToSelect = sesionesFiltradas[currentIndex - 1];
        } else if (sesionesFiltradas.length > 1) {
            // Si se borra la primera y hay más, seleccionar la siguiente
            nextSesionToSelect = sesionesFiltradas[1];
        }

        const data = new URLSearchParams({
            action: 'cpp_delete_programador_sesion',
            nonce: cppFrontendData.nonce,
            sesion_id: sesionId,
            delete_activities: deleteActivities
        });

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    // Actualizar el array local de sesiones
                    this.sesiones = this.sesiones.filter(s => s.id != sesionId);

                    // --- OPTIMIZACIÓN: Actualización selectiva del DOM ---
                    const listItem = document.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesionId}"]`);
                    if (listItem) {
                        listItem.remove();
                    }

                    // Re-enumerar las sesiones restantes en el DOM
                    const list = document.querySelector('.cpp-sesiones-list-detailed');
                    if (list) {
                        const remainingSessions = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);

                        if (remainingSessions.length === 0) {
                            // Si no quedan sesiones, necesitamos re-renderizar para mostrar el mensaje de bienvenida
                            this.render();
                        } else {
                            remainingSessions.forEach((sesion, index) => {
                                const item = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesion.id}"]`);
                                if (item) {
                                    item.querySelector('.cpp-sesion-number').textContent = `${index + 1}.`;
                                }
                            });

                            // Seleccionar la siguiente sesión si existe
                            if (nextSesionToSelect) {
                                const nextItem = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${nextSesionToSelect.id}"]`);
                                if (nextItem) {
                                    nextItem.click(); // Esto disparará la carga de la columna derecha
                                    nextItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                }
                            } else {
                                this.currentSesion = null;
                                const rightCol = document.getElementById('cpp-programacion-right-col');
                                if (rightCol) rightCol.innerHTML = this.renderProgramacionTabRightColumn();
                            }
                        }
                    }

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Sesión eliminada.');
                    } else {
                        this.showNotification('Sesión eliminada.');
                    }

                    // Recalcular fechas para el resto
                    this.fetchAndApplyFechas(this.currentEvaluacionId);

                    // Forzar recarga del cuaderno si es necesario
                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                }
                else { alert('Error al eliminar la sesión.'); }
            })
            .finally(() => {
                this.isProcessing = false;
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },
    saveSesionOrder(newOrder) {
        const data = new URLSearchParams({ action: 'cpp_save_sesiones_order', nonce: cppFrontendData.nonce, clase_id: this.currentClase.id, evaluacion_id: this.currentEvaluacionId, orden: JSON.stringify(newOrder) });

        if (cpp.utils && typeof cpp.utils.showSpinner === 'function') {
            cpp.utils.showSpinner();
        }

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    // Actualizar el orden local en el array de sesiones
                    const sesionMap = new Map(this.sesiones.map(s => [s.id.toString(), s]));
                    const orderedSessions = [];
                    const otherSessions = this.sesiones.filter(s => s.clase_id != this.currentClase.id || s.evaluacion_id != this.currentEvaluacionId);

                    newOrder.forEach(id => {
                        if (sesionMap.has(id.toString())) {
                            orderedSessions.push(sesionMap.get(id.toString()));
                        }
                    });

                    this.sesiones = [...orderedSessions, ...otherSessions];

                    if (cpp.utils && typeof cpp.utils.showToast === 'function') {
                        cpp.utils.showToast('Orden de sesiones guardado.');
                    } else {
                        this.showNotification('Orden guardado.');
                    }

                    // Recalcular y aplicar fechas basándose en el nuevo orden
                    this.fetchAndApplyFechas(this.currentEvaluacionId).then(() => {
                        // Actualizar los números de sesión en el DOM sin redibujar todo
                        const list = document.querySelector('.cpp-sesiones-list-detailed');
                        if (list) {
                            const currentEvalSessions = this.sesiones.filter(s => s.clase_id == this.currentClase.id && s.evaluacion_id == this.currentEvaluacionId);
                            currentEvalSessions.forEach((sesion, index) => {
                                const item = list.querySelector(`.cpp-sesion-list-item[data-sesion-id="${sesion.id}"]`);
                                if (item) {
                                    const numberElement = item.querySelector('.cpp-sesion-number');
                                    if (numberElement) {
                                        numberElement.textContent = `${index + 1}.`;
                                    }
                                }
                            });
                        }
                    });

                    if (result.data.needs_gradebook_reload) {
                        document.dispatchEvent(new CustomEvent('cpp:forceGradebookReload'));
                    }
                } else {
                    alert(result.data.message || 'Error al guardar el orden.');
                    this.fetchData(this.currentClase.id, this.currentEvaluacionId);
                }
            })
            .finally(() => {
                if (cpp.utils && typeof cpp.utils.hideSpinner === 'function') {
                    cpp.utils.hideSpinner();
                }
            });
    },

    // --- Renderizado y UI ---
    fetchAndApplyFechas(evaluacionId, providedFechas = null) {
        if (!evaluacionId || !this.currentClase) return Promise.resolve();

        const applyData = (fechas) => {
            const fetchedFechas = fechas || {};
            const changedSesiones = [];

            this.sesiones.forEach(sesion => {
                if (sesion.evaluacion_id == evaluacionId) {
                    const hasNewData = fetchedFechas.hasOwnProperty(sesion.id);
                    const newFecha = hasNewData ? fetchedFechas[sesion.id].fecha : null;
                    const newHora = hasNewData ? (fetchedFechas[sesion.id].hora || '') : '';
                    const newNotas = hasNewData ? fetchedFechas[sesion.id].notas : '';

                    if (sesion.fecha_calculada !== newFecha || sesion.hora_calculada !== newHora || sesion.notas_horario !== newNotas) {
                        sesion.fecha_calculada = newFecha;
                        sesion.hora_calculada = newHora;
                        sesion.notas_horario = newNotas;
                        changedSesiones.push(sesion);
                    }
                }
            });

            // Actualizar UI del aviso si la fecha de inicio ha cambiado
            const currentEval = this.currentClase.evaluaciones.find(e => e.id == evaluacionId);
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

            const alertSticky = document.querySelector('.cpp-programacion-alert-sticky');
            if (alertSticky) {
                if (hasStartConfig && hasSchedule) {
                    alertSticky.remove();
                } else {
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
                    alertSticky.innerHTML = alertMsg;
                }
            } else if (!hasStartConfig || !hasSchedule) {
                const controls = document.querySelector('.cpp-programacion-controls');
                if (controls) {
                    let alertMsg = startConfigWarning || ((!hasStartConfig && !hasSchedule) ? 'Es necesario establecer una <strong>fecha de inicio</strong> y configurar el <strong>horario</strong> para calcular las fechas de las sesiones.' : (!hasStartConfig ? 'Es necesario establecer una <strong>fecha de inicio</strong> para calcular las fechas de las sesiones.' : 'Es necesario configurar el <strong>horario</strong> para esta clase para calcular las fechas de las sesiones.'));
                    controls.insertAdjacentHTML('afterend', `<div class="cpp-programacion-alert-sticky">${alertMsg}</div>`);
                }
            }

            if (changedSesiones.length > 0) {
                const list = document.querySelector('.cpp-sesiones-list-detailed');
                if (list) {
                    // Re-renderizar siempre para asegurar el orden cronológico físico
                    list.innerHTML = this.renderSesionList();
                    this.makeSesionesSortable();
                }

                // Solo actualizamos la columna derecha si la sesión actual ha cambiado de fecha/notas
                // Y si NO estamos editando activamente un campo (para no perder el cursor)
                const isEditing = document.activeElement && document.activeElement.closest('.cpp-sesion-detail-container');

                if (this.currentSesion && changedSesiones.some(s => s.id == this.currentSesion.id) && !isEditing) {
                    const rightCol = document.getElementById('cpp-programacion-right-col');
                    if (rightCol) {
                        rightCol.innerHTML = this.renderProgramacionTabRightColumn();
                        this.makeActividadesSortable();
                    }
                }
            }
        };

        if (providedFechas) {
            applyData(providedFechas);
            return Promise.resolve();
        }

        const data = new URLSearchParams({
            action: 'cpp_get_fechas_evaluacion',
            nonce: cppFrontendData.nonce,
            evaluacion_id: evaluacionId,
            clase_id: this.currentClase.id
        });

        return fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data })
            .then(res => res.json())
            .then(result => {
                if (result.success) {
                    applyData(result.data.fechas);
                }
            }).catch(error => console.error('Error fetching session dates:', error));
    },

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

    renderSemanaTab(direction = null) {
        const content = this.tabContents.semana;
        if (!this.config || !this.config.calendar_config) {
            content.innerHTML = '<p>Cargando configuración...</p>';
            return;
        }
        const horario = this.config.horario;
        const calendarConfig = this.config.calendar_config;

        let schedule = [];
        this.sesiones.forEach(sesion => {
            if (sesion.fecha_calculada) {
                const date = new Date(sesion.fecha_calculada + 'T12:00:00Z');
                const dayKey = this.getDayKey(date);
                const slot = sesion.hora_calculada;
                let notas = '';

                if (dayKey && slot && horario[dayKey] && horario[dayKey][slot]) {
                    notas = horario[dayKey][slot].notas || '';
                }

                schedule.push({
                    sesion: sesion,
                    fecha: date,
                    hora: slot,
                    notas: notas
                });
            }
        });

        schedule.sort((a, b) => {
            const dateA = a.fecha.getTime();
            const dateB = b.fecha.getTime();
            if (dateA !== dateB) {
                return dateA - dateB;
            }
            return a.hora.localeCompare(b.hora);
        });

        const weekDates = this.getWeekDates(this.semanaDate);
        const allDays = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' };
        const workingDays = (calendarConfig && Array.isArray(calendarConfig.working_days)) ? calendarConfig.working_days : [];
        const daysToRender = workingDays.reduce((acc, dayKey) => {
            if (allDays[dayKey]) {
                acc[dayKey] = allDays[dayKey];
            }
            return acc;
        }, {});

        const today = new Date();
        const todayYMD = today.toISOString().slice(0, 10);
        const currentTimeVal = today.getHours() * 60 + today.getMinutes();

        // Actualizar estado del botón "Hoy"
        const currentWeekDates = this.getWeekDates(today);
        const isCurrentWeek = weekDates[0].toISOString().slice(0, 10) === currentWeekDates[0].toISOString().slice(0, 10);
        const $todayBtns = document.querySelectorAll('.cpp-semana-today-btn');
        $todayBtns.forEach(btn => {
            if (isCurrentWeek) {
                btn.setAttribute('disabled', 'disabled');
                btn.classList.add('is-disabled');
            } else {
                btn.removeAttribute('disabled');
                btn.classList.remove('is-disabled');
            }
        });

        // Sincronizar el valor de los pickers de fecha con el inicio de semana
        const $datepickers = document.querySelectorAll('#cpp-semana-datepicker, #cpp-semana-datepicker-shared');
        $datepickers.forEach(dp => {
            dp.value = weekDates[0].toISOString().slice(0, 10);
        });

        // Actualizar el título de la semana en la barra superior
        const $headerDate = document.getElementById('cpp-semana-header-date');
        if ($headerDate) {
            const weekTitle = `Semana del ${weekDates[0].toLocaleDateString('es-ES', {day:'numeric', month:'long'})}`;

            if (window.isCppSharedView && this.share_info && this.share_info.user_name) {
                $headerDate.innerHTML = `${weekTitle}<br><small style="font-size: 14px; font-weight: normal; color: #5f6368;">Programación de ${this.share_info.user_name}</small>`;
            } else {
                $headerDate.textContent = weekTitle;
            }
        }

        const animationClass = direction ? (direction === 'next' ? 'slide-in-right' : 'slide-in-left') : '';
        let tableHTML = `<div class="cpp-semana-table-container"><table class="cpp-semana-table ${animationClass}"><thead><tr class="cpp-semana-header-row"><th class="cpp-semana-th-hora"></th>`;

        const renderedHeaders = [];
        Object.keys(daysToRender).forEach((dayKey) => {
            const date = weekDates.find(d => this.getDayKey(d) === dayKey);
            if(date) {
                const ymd = date.toISOString().slice(0, 10);
                const isToday = ymd === todayYMD;
                const todayClass = isToday ? 'cpp-semana-today' : '';

                const dayEvents = schedule.filter(e => e.fecha.toISOString().slice(0, 10) === ymd);
                const classCount = dayEvents.length;
                const classCountText = classCount === 0 ? 'Sin clases' : (classCount === 1 ? '1 clase' : `${classCount} clases`);

                const formattedDate = date.toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit'});
                const dateBadgeHTML = isToday
                    ? `<span class="cpp-semana-date-badge cpp-today-pill">${formattedDate}</span><span class="cpp-semana-today-label">HOY</span>`
                    : `<span class="cpp-semana-date-badge">${formattedDate}</span>`;

                tableHTML += `<th class="cpp-semana-th-dia ${todayClass}">
                    <div class="cpp-semana-day-header-content">
                        <span class="cpp-semana-day-title">${daysToRender[dayKey]}</span>
                        ${dateBadgeHTML}
                        <span class="cpp-semana-class-summary">${classCountText}</span>
                    </div>
                </th>`;
                renderedHeaders.push({dayKey: dayKey, isToday: isToday});
            }
        });
        tableHTML += `</tr></thead><tbody>`;

        (this.config.time_slots || []).forEach((slot, slotIndex) => {
            tableHTML += `<tr><td class="cpp-semana-td-hora">${slot}</td>`;
            renderedHeaders.forEach(header => {
                const dayKey = header.dayKey;
                const todayClass = header.isToday ? 'cpp-semana-today' : '';
                const date = weekDates.find(d => this.getDayKey(d) === dayKey);
                const ymd = date.toISOString().slice(0, 10);

                let isCurrentSlot = false;
                if (header.isToday) {
                    const slotStartMin = this.parseSlotMinutes(slot);
                    if (slotStartMin !== null) {
                        let slotEndMin = null;
                        if (slotIndex < this.config.time_slots.length - 1) {
                            slotEndMin = this.parseSlotMinutes(this.config.time_slots[slotIndex + 1]);
                        }
                        if (!slotEndMin || slotEndMin <= slotStartMin) {
                            slotEndMin = slotStartMin + 55;
                        }
                        if (currentTimeVal >= slotStartMin && currentTimeVal < slotEndMin) {
                            isCurrentSlot = true;
                        }
                    }
                }

                const holiday = calendarConfig.holidays.find(h => (typeof h === 'string' ? h === ymd : h.date === ymd));
                const vacation = calendarConfig.vacations.find(v => ymd >= v.start && ymd <= v.end);

                if (holiday || vacation) {
                    if (slotIndex === 0) {
                        const name = holiday ? (typeof holiday === 'string' ? '' : (holiday.name || '')) : (vacation.name || '');
                        let fontSize = '2.2rem';
                        const nameLen = name.length;
                        if (nameLen > 35) fontSize = '1.1rem';
                        else if (nameLen > 25) fontSize = '1.3rem';
                        else if (nameLen > 15) fontSize = '1.7rem';

                        const splitNameHTML = name.split('').map(char => `<span>${this.escapeHtml(char === ' ' ? '\u00A0' : char)}</span>`).join('');

                        tableHTML += `<td class="${todayClass} cpp-semana-holiday-cell" rowspan="${this.config.time_slots.length}">
                                        <div class="cpp-vertical-text" style="font-size: ${fontSize};">
                                            ${splitNameHTML}
                                        </div>
                                      </td>`;
                    }
                    return;
                }

                const eventos = schedule.filter(e => e.fecha.toISOString().slice(0,10) === ymd && e.hora === slot);
                let cellContent = '';
                if (eventos.length > 0) {
                    eventos.forEach(evento => {
                        const clase = this.clases.find(c => c.id == evento.sesion.clase_id);
                        if (clase) {
                            const simboloData = (evento.sesion.simbolo_id && this.simbolos[evento.sesion.simbolo_id])
                                ? this.simbolos[evento.sesion.simbolo_id]
                                : null;
                            const simboloHTML = simboloData
                                ? `<span class="cpp-semana-simbolo" title="${this.escapeHtml(simboloData.leyenda || '')}">${this.escapeHtml(simboloData.simbolo)}</span>`
                                : '';

                            const fijadaIconHTML = evento.sesion.fecha_fijada ? `<span class="cpp-semana-fijada-icon" title="Fecha fijada">📌</span>` : '';

                            let actividadesHTML = '';
                            if (evento.sesion.actividades_programadas && evento.sesion.actividades_programadas.length > 0) {
                                actividadesHTML = `<ul class="cpp-semana-actividades-list">
                                    ${evento.sesion.actividades_programadas.map(act => `<li>${act.titulo}</li>`).join('')}
                                </ul>`;
                            }
                            const clickableClass = window.isCppSharedView ? 'cpp-semana-slot-non-clickable' : 'cpp-semana-slot';
                            const slotNowClass = isCurrentSlot ? 'cpp-semana-slot-now' : '';
                            const nowBadgeHTML = isCurrentSlot ? `<div class="cpp-semana-now-badge">⏱️ En curso</div>` : '';

                            cellContent += `<div class="${clickableClass} ${slotNowClass}"
                                                 data-sesion-id="${evento.sesion.id}"
                                                 data-clase-id="${evento.sesion.clase_id}"
                                                 data-evaluacion-id="${evento.sesion.evaluacion_id}"
                                                 style="border-left-color: ${clase.color} !important;">
                                ${nowBadgeHTML}
                                <strong>${clase.nombre}</strong>
                                <p>${simboloHTML} ${fijadaIconHTML} ${evento.sesion.titulo}</p>
                                ${evento.notas ? `<p class="cpp-semana-notas-horario">${evento.notas.replace(/\n/g, '<br>')}</p>` : ''}
                                ${actividadesHTML}
                            </div>`;
                        }
                    });
                }
                tableHTML += `<td class="${todayClass}">${cellContent}</td>`;
            });
            tableHTML += `</tr>`;
        });
        tableHTML += `</tbody></table></div>`;

        if (direction) {
            const oldTable = content.querySelector('.cpp-semana-table');
            if (oldTable) {
                // Prevenir múltiples clics rápidos si ya está animando
                if (oldTable.classList.contains('animating')) return;
                oldTable.classList.add('animating');

                const outClass = direction === 'next' ? 'slide-out-left' : 'slide-out-right';
                oldTable.classList.add(outClass);

                setTimeout(() => {
                    content.innerHTML = tableHTML;
                }, 300);
                return;
            }
        }

        content.innerHTML = tableHTML;
    },
    parseSlotMinutes(slotStr) {
        if (!slotStr) return null;
        const parts = slotStr.split('-')[0].trim().split(':');
        if (parts.length >= 2) {
            return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
        }
        return null;
    },
    getWeekDates(d) {
        const date = new Date(d.getTime());
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Asume que la semana empieza en Lunes
        const monday = new Date(date.setDate(diff));
        return Array.from({length: 7}, (v, i) => { const weekDay = new Date(monday.getTime()); weekDay.setDate(monday.getDate() + i); return weekDay; });
    },
    getDayKey(date) {
        const dayMapping = {0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat'};
        return dayMapping[date.getDay()];
    },

    calculateDateForSesion(sesionId) {
        const horario = this.config.horario;
        const calendarConfig = this.config.calendar_config || { working_days: ['mon', 'tue', 'wed', 'thu', 'fri'], holidays: [], vacations: [] };
        const dayMapping = {0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat'};

        const targetSesion = this.sesiones.find(s => s.id == sesionId);
        if (!targetSesion) return null;

        const targetClase = this.clases.find(c => c.id == targetSesion.clase_id);
        if (!targetClase) return null;

        const targetEvaluacion = targetClase.evaluaciones.find(e => e.id == targetSesion.evaluacion_id);
        if (!targetEvaluacion || !targetEvaluacion.start_date) return null;

        const sesionesDeLaEvaluacion = this.sesiones.filter(s => s.clase_id == targetClase.id && s.evaluacion_id == targetEvaluacion.id);
        if (sesionesDeLaEvaluacion.length === 0) return null;

        let currentDate = new Date(`${targetEvaluacion.start_date}T12:00:00Z`);
        if (isNaN(currentDate.getTime())) return null;

        let sessionIndex = 0;
        let safetyCounter = 0;
        const MAX_ITERATIONS = 50000;

        while(sessionIndex < sesionesDeLaEvaluacion.length) {
            if (++safetyCounter > MAX_ITERATIONS) {
                console.error(`Scheduler safety break for clase ${targetClase.id}, evaluacion ${targetEvaluacion.id}.`);
                return null;
            }

            const dayOfWeek = currentDate.getUTCDay();
            const dayKey = dayMapping[dayOfWeek];
            const ymd = currentDate.toISOString().slice(0, 10);

            const isWorkingDay = calendarConfig.working_days.includes(dayKey);
            const isHoliday = calendarConfig.holidays.some(h => (typeof h === 'string' ? h === ymd : h.date === ymd));
            const isVacation = calendarConfig.vacations.some(v => ymd >= v.start && ymd <= v.end);

            if (isWorkingDay && !isHoliday && !isVacation && dayKey && horario[dayKey]) {
                const sortedSlots = Object.keys(horario[dayKey]).sort();
                for (const slot of sortedSlots) {
                    if (sessionIndex < sesionesDeLaEvaluacion.length && String(horario[dayKey][slot].claseId) === String(targetClase.id)) {
                        if (sesionesDeLaEvaluacion[sessionIndex].id == sesionId) {
                            return ymd; // Found it!
                        }
                        sessionIndex++;
                    }
                }
            }
            currentDate.setUTCDate(currentDate.getUTCDate() + 1);
        }
        return null; // Not found
    },

    // --- Copy Sessions Logic ---
    handleSesionSelection(sesionId, isChecked) {
        this.lastClickedSesionId = sesionId;
        if (isChecked) {
            if (!this.selectedSesiones.includes(sesionId)) {
                this.selectedSesiones.push(sesionId);
            }
        } else {
            const index = this.selectedSesiones.indexOf(sesionId);
            if (index > -1) {
                this.selectedSesiones.splice(index, 1);
            }
        }
        this.updateBulkActionsUI();
    },

    updateBulkActionsUI() {
        const container = document.getElementById('cpp-sesion-bulk-actions');
        if (!container) return;

        if (this.selectedSesiones.length > 0) {
            const count = this.selectedSesiones.length;
            container.innerHTML = `
                <button id="cpp-copy-selected-btn" class="cpp-btn cpp-btn-primary">Copiar ${count} ${count > 1 ? 'sesiones' : 'sesión'}</button>
                <button id="cpp-delete-selected-btn" class="cpp-btn cpp-btn-danger">Eliminar ${count} ${count > 1 ? 'sesiones' : 'sesión'}</button>
                <button id="cpp-deselect-all-btn" class="cpp-btn cpp-btn-secondary">Deseleccionar todo</button>
            `;
            container.classList.remove('hidden');
        } else {
            container.innerHTML = '';
            container.classList.add('hidden');
        }
    },

    formatSessionDate(dateStr, options = { day: 'numeric', month: 'short' }) {
        if (!dateStr || dateStr === '0000-00-00' || dateStr === 'null' || dateStr === 'Invalid Date' || dateStr === 'undefined' || dateStr.includes('NaN')) return '';

        // Fix for "Year 1" (e.g., "0001-01-01") or other obviously wrong dates
        if (dateStr.startsWith('0001') || dateStr.startsWith('1970-01-01')) return '';

        const date = new Date(dateStr + 'T12:00:00Z');
        if (isNaN(date.getTime()) || date.getFullYear() < 2000) return '';
        return date.toLocaleDateString('es-ES', options);
    },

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
    };
})(jQuery);