// /assets/js/cpp-programador-datos.js
// Datos: guardar/cargar configuración, sesiones, horario y cálculo de fechas.
// Forma parte de CppProgramadorApp (definido en cpp-programador.js); se carga después de él.

(function($) {
    'use strict';

    Object.assign(window.CppProgramadorApp, {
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

    });
})(jQuery);
