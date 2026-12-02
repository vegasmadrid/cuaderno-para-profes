// /assets/js/cpp-programador-semana.js
// Pestaña Semana, cálculo de fechas y selección múltiple de sesiones.
// Forma parte de CppProgramadorApp (definido en cpp-programador.js); se carga después de él.

(function($) {
    'use strict';

    Object.assign(window.CppProgramadorApp, {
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

    });
})(jQuery);
