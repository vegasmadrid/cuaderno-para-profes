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
    };
})(jQuery);
