// /assets/js/cpp-programador-config.js
// Configuración: tramos horarios, festivos, vacaciones y modal de ajustes.
// Forma parte de CppProgramadorApp (definido en cpp-programador.js); se carga después de él.

(function($) {
    'use strict';

    Object.assign(window.CppProgramadorApp, {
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

    });
})(jQuery);
