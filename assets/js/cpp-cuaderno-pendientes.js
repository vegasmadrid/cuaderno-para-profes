// assets/js/cpp-cuaderno-pendientes.js
//
// Notas pendientes del cuaderno:
//   - cpp.pendientes: ventana "Notas pendientes" (por alumno o por actividad,
//     en la evaluación abierta o en todas).
//   - cpp.huecos: "modo huecos" en la propia tabla (resalta celdas vacías,
//     filtra por alumno y salta de hueco en hueco con Tab / Intro).
//
// Reglas: cualquier contenido (números, ❌, texto) cuenta como nota puesta y
// las actividades con fecha futura no cuentan como pendientes.

(function ($) {
    'use strict';

    if (typeof cpp === 'undefined') {
        return;
    }

    const esc = (v) => cpp.escapeHtml(v);
    const toast = (msg, tipo) => {
        if (cpp.utils && typeof cpp.utils.showToast === 'function') {
            cpp.utils.showToast(msg, tipo);
        }
    };
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    /* ------------------------------------------------------------------
     * Utilidades compartidas
     * ------------------------------------------------------------------ */

    /** Valida una nota frente a su máximo. Devuelve el mensaje de error o ''. */
    function validarNota(valor, notaMaxima) {
        const match = String(valor).match(/[0-9,.]+/);
        const num = match ? parseFloat(match[0].replace(',', '.')) : NaN;
        if (!isNaN(num) && (num < 0 || num > notaMaxima)) {
            return `La nota debe estar entre 0 y ${notaMaxima}.`;
        }
        return '';
    }

    function esVistaFinal() {
        return String(cpp.currentEvaluacionId) === 'final';
    }

    /** Actualiza el contador del botón "Pendientes" de la tabla. */
    function pintarBotonPendientes(total) {
        const $btn = $('#cpp-a1-pending-grades-btn');
        if (!$btn.length) return;
        total = Math.max(0, parseInt(total, 10) || 0);
        $btn.attr('data-total', total).toggleClass('is-completo', total === 0);
        $btn.find('.cpp-btn-pendientes-badge')
            .text(total === 0 ? '✓' : total)
            .attr('aria-label', `${total} notas pendientes`);
    }

    /* ------------------------------------------------------------------
     * Ventana "Notas pendientes"
     * ------------------------------------------------------------------ */

    cpp.pendientes = {
        datos: null,
        vista: 'alumnos',        // 'alumnos' | 'actividades'
        alcance: 'evaluacion',   // 'evaluacion' | 'todas'
        huboCambios: false,
        detalle: null,           // {tipo: 'alumno'|'actividad', id}

        $modal: () => $('#cpp-modal-pending-grades'),
        $container: () => $('#cpp-pending-grades-container'),

        init: function () {
            const self = this;
            const $doc = $(document);

            $doc.on('click', '#cpp-a1-pending-grades-btn', function (e) {
                e.preventDefault();
                e.stopPropagation();
                self.abrir();
            });

            $doc.on('click', '#cpp-modal-pending-grades .cpp-modal-close', function () {
                self.$modal().hide();
                self.alCerrar();
            });

            $doc.on('click', '#cpp-pending-toolbar .cpp-pend-tab', function () {
                self.vista = $(this).data('vista');
                self.detalle = null;
                self.render();
            });

            $doc.on('change', '#cpp-pend-alcance', function () {
                self.alcance = $(this).val() === 'todas' ? 'todas' : 'evaluacion';
                self.detalle = null;
                self.cargar();
            });

            $doc.on('click', '#cpp-pending-back-btn', function () {
                self.detalle = null;
                self.render();
            });

            $doc.on('click', '.cpp-pend-item', function () {
                self.detalle = { tipo: $(this).data('tipo'), id: parseInt($(this).data('id'), 10) };
                self.render();
            });

            $doc.on('keydown', '.cpp-pend-item', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    $(this).trigger('click');
                }
            });

            $doc.on('keydown', '#cpp-pending-grades-container .cpp-pending-input', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    self.guardarFila(this);
                }
            });

            $doc.on('focus', '#cpp-pending-grades-container .cpp-pending-input', function () {
                self.ultimoInput = this;
                $(this).closest('.cpp-pending-activity-row').find('.cpp-pend-error').text('');
            });

            $doc.on('click', '#cpp-pending-direct-absence-btn', function (e) {
                e.preventDefault();
                self.ausenciaDirecta();
            });

            $doc.on('click', '#cpp-pend-ver-tabla', function () {
                const alumnoId = parseInt($(this).data('alumno-id'), 10);
                cpp.huecos.pedirActivacion(alumnoId);
                self.$modal().find('.cpp-modal-close').first().trigger('click');
            });

            $doc.on('click', '#cpp-pend-volver-lista', function () {
                self.detalle = null;
                self.render();
            });
        },

        abrirAlCargar: null,   // petición desde el Resumen: abrir al cargar el cuaderno

        /** Abre la ventana para una clase concreta (p. ej. desde el Resumen). */
        abrirParaClase: function (claseId, evaluacionId) {
            const peticion = { evaluacionId: evaluacionId || null };
            const yaCargada = String(cpp.currentClaseIdCuaderno) === String(claseId) && $('#cpp-a1-pending-grades-btn').length;
            if (yaCargada) {
                const mismaEvaluacion = !!peticion.evaluacionId && String(peticion.evaluacionId) === String(cpp.currentEvaluacionId);
                setTimeout(() => this.abrir({ alcance: mismaEvaluacion ? 'evaluacion' : 'todas' }), 300);
            } else {
                this.abrirAlCargar = peticion;
            }
        },

        /** @param {Object} [opciones] {alcance: 'evaluacion'|'todas'} */
        abrir: function (opciones) {
            opciones = opciones || {};
            this.vista = 'alumnos';
            this.detalle = null;
            this.huboCambios = false;
            this.alcance = (esVistaFinal() || opciones.alcance === 'todas') ? 'todas' : 'evaluacion';
            this.asegurarToolbar();
            this.$modal().css('display', 'flex');
            this.cargar();
        },

        alCerrar: function () {
            const huecosPendientes = cpp.huecos.solicitud !== null;
            if (this.huboCambios && cpp.currentClaseIdCuaderno && cpp.cuaderno) {
                const claseNombre = $('#cpp-cuaderno-nombre-clase-activa-a1').text();
                cpp.cuaderno.cargarContenidoCuaderno(cpp.currentClaseIdCuaderno, claseNombre, cpp.currentEvaluacionId, null, false, false);
            } else if (huecosPendientes) {
                cpp.huecos.aplicarSolicitud();
            }
            this.huboCambios = false;
        },

        asegurarToolbar: function () {
            if (!$('#cpp-pending-toolbar').length) {
                this.$container().before('<div id="cpp-pending-toolbar" class="cpp-pend-toolbar"></div>');
            }
        },

        cargar: function () {
            const self = this;
            self.$container().html('<p class="cpp-cuaderno-cargando">Buscando huecos vacíos...</p>');
            $('#cpp-pending-back-btn').hide();
            $('#cpp-modal-pending-grades-titulo').text('Notas pendientes');

            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_get_pending_grades',
                    nonce: cppFrontendData.nonce,
                    clase_id: cpp.currentClaseIdCuaderno,
                    evaluacion_id: cpp.currentEvaluacionId,
                    alcance: self.alcance
                },
                success: function (response) {
                    if (response && response.success) {
                        self.datos = response.data;
                        self.alcance = response.data.alcance;
                        self.actualizarBotonTabla();
                        self.render();
                    } else {
                        const msg = response && response.data && response.data.message ? response.data.message : 'Error al cargar los datos.';
                        self.$container().html(`<p class="cpp-error-message">${esc(msg)}</p>`);
                    }
                },
                error: function () {
                    self.$container().html('<p class="cpp-error-message">Error de conexión.</p>');
                }
            });
        },

        /** El botón de la tabla refleja el mismo alcance que la tabla (evaluación abierta o todas en la vista final). */
        actualizarBotonTabla: function () {
            if (!this.datos) return;
            const alcanceTabla = esVistaFinal() ? 'todas' : 'evaluacion';
            if (this.alcance === alcanceTabla) {
                pintarBotonPendientes(this.datos.total_pendientes);
            }
        },

        // --- Ayudas sobre los datos ---
        actividad: function (id) { return this.datos.actividades.find((a) => a.id === id); },
        alumno: function (id) { return this.datos.alumnos.find((a) => a.id === id); },
        nombreEvaluacion: function (id) {
            const ev = this.datos.evaluaciones.find((e) => e.id === id);
            return ev ? ev.nombre : '';
        },

        /** Quita un hueco de los datos en memoria tras guardarlo. */
        marcarRellenado: function (alumnoId, actividadId) {
            const act = this.actividad(actividadId);
            const alu = this.alumno(alumnoId);
            if (!act || !alu) return;
            act.faltan = act.faltan.filter((id) => id !== alumnoId);
            if (act.futura) {
                alu.proximas = alu.proximas.filter((id) => id !== actividadId);
                this.datos.total_proximas = Math.max(0, this.datos.total_proximas - 1);
            } else {
                alu.pendientes = alu.pendientes.filter((id) => id !== actividadId);
                this.datos.total_pendientes = Math.max(0, this.datos.total_pendientes - 1);
            }
            this.actualizarBotonTabla();
        },

        // --- Render ---
        render: function () {
            if (!this.datos) return;
            this.renderToolbar();
            if (this.detalle && this.detalle.tipo === 'alumno') {
                this.renderDetalleAlumno(this.alumno(this.detalle.id));
            } else if (this.detalle && this.detalle.tipo === 'actividad') {
                this.renderDetalleActividad(this.actividad(this.detalle.id));
            } else if (this.vista === 'actividades') {
                this.renderListaActividades();
            } else {
                this.renderListaAlumnos();
            }
        },

        renderToolbar: function () {
            const enDetalle = !!this.detalle;
            const mostrarAlcance = this.datos.hay_varias_evaluaciones && !esVistaFinal();
            let html = '';
            if (!enDetalle) {
                html += `<div class="cpp-pend-tabs" role="tablist" aria-label="Agrupar notas pendientes">
                    <button type="button" class="cpp-pend-tab${this.vista === 'alumnos' ? ' is-active' : ''}" role="tab" aria-selected="${this.vista === 'alumnos'}" data-vista="alumnos">Por alumno</button>
                    <button type="button" class="cpp-pend-tab${this.vista === 'actividades' ? ' is-active' : ''}" role="tab" aria-selected="${this.vista === 'actividades'}" data-vista="actividades">Por actividad</button>
                </div>`;
                if (mostrarAlcance) {
                    html += `<label class="cpp-pend-alcance"><span>Ver</span>
                        <select id="cpp-pend-alcance">
                            <option value="evaluacion"${this.alcance === 'evaluacion' ? ' selected' : ''}>Esta evaluación</option>
                            <option value="todas"${this.alcance === 'todas' ? ' selected' : ''}>Todas las evaluaciones</option>
                        </select></label>`;
                } else if (esVistaFinal()) {
                    html += '<span class="cpp-pend-alcance-texto">Todas las evaluaciones</span>';
                }
            }
            $('#cpp-pending-toolbar').html(html).toggle(!enDetalle);
            $('#cpp-pending-back-btn').toggle(enDetalle);
            if (!enDetalle) {
                $('#cpp-modal-pending-grades-titulo').text('Notas pendientes');
            }
        },

        resumenTexto: function () {
            const d = this.datos;
            const conHuecos = d.alumnos.filter((a) => a.pendientes.length > 0).length;
            let texto = d.total_pendientes > 0
                ? `Faltan <strong>${plural(d.total_pendientes, 'nota', 'notas')}</strong> en ${plural(conHuecos, 'alumno', 'alumnos')}.`
                : '';
            if (d.total_proximas > 0) {
                texto += ` <span class="cpp-pend-nota-futuras">Las ${plural(d.total_proximas, 'nota', 'notas')} de actividades con fecha futura no cuentan.</span>`;
            }
            return texto ? `<p class="cpp-pend-resumen">${texto}</p>` : '';
        },

        htmlVacio: function () {
            const extra = this.datos.total_proximas > 0
                ? `<p class="cpp-pend-nota-futuras">Quedan ${plural(this.datos.total_proximas, 'nota', 'notas')} de actividades con fecha futura.</p>`
                : '';
            return `<div class="cpp-pending-empty"><span class="dashicons dashicons-smiley" aria-hidden="true"></span><p>¡Buen trabajo! No falta ninguna nota${this.alcance === 'todas' ? '' : ' en esta evaluación'}.</p>${extra}</div>`;
        },

        renderListaAlumnos: function () {
            const d = this.datos;
            const conAlgo = d.alumnos.filter((a) => a.pendientes.length || a.proximas.length);
            if (d.total_pendientes === 0 && d.total_proximas === 0) {
                this.$container().html(this.htmlVacio());
                return;
            }
            const conPendientes = conAlgo.filter((a) => a.pendientes.length);
            const soloProximas = conAlgo.filter((a) => !a.pendientes.length);

            const item = (a) => `
                <li class="cpp-pending-student-item cpp-pend-item" data-tipo="alumno" data-id="${a.id}" tabindex="0" role="button">
                    <div class="cpp-pending-student-info">
                        ${a.avatar ? `<img src="${esc(a.avatar)}" class="cpp-pending-student-avatar" alt="">` : ''}
                        <span class="cpp-pending-student-name">${esc(a.apellidos)}, ${esc(a.nombre)}</span>
                    </div>
                    <span class="cpp-pend-item-meta">
                        ${a.proximas.length ? `<span class="cpp-pend-proximas-count">${plural(a.proximas.length, 'próxima', 'próximas')}</span>` : ''}
                        ${a.pendientes.length ? `<span class="cpp-pending-count-badge" title="Notas pendientes">${a.pendientes.length}</span>` : ''}
                    </span>
                </li>`;

            let html = this.resumenTexto();
            if (conPendientes.length) {
                html += `<ul class="cpp-pending-students-list">${conPendientes.map(item).join('')}</ul>`;
            } else {
                html += this.htmlVacio();
            }
            if (soloProximas.length) {
                html += `<details class="cpp-pend-proximas"><summary>Solo con actividades próximas (${soloProximas.length})</summary>
                    <ul class="cpp-pending-students-list">${soloProximas.map(item).join('')}</ul></details>`;
            }
            this.$container().html(html);
        },

        renderListaActividades: function () {
            const d = this.datos;
            const pasadas = d.actividades.filter((a) => !a.futura && a.faltan.length);
            const futuras = d.actividades.filter((a) => a.futura && a.faltan.length);
            if (!pasadas.length && !futuras.length) {
                this.$container().html(this.htmlVacio());
                return;
            }
            const varias = this.alcance === 'todas';
            const item = (a) => `
                <li class="cpp-pending-student-item cpp-pend-item" data-tipo="actividad" data-id="${a.id}" tabindex="0" role="button">
                    <div class="cpp-pend-actividad-info">
                        <span class="cpp-pending-student-name">${esc(a.nombre)}</span>
                        <span class="cpp-pending-activity-meta">${[varias ? esc(this.nombreEvaluacion(a.evaluacion_id)) : '', a.fecha_display || 'Sin fecha'].filter(Boolean).join(' · ')}</span>
                    </div>
                    <span class="cpp-pending-count-badge" title="Alumnos sin nota">${a.faltan.length}</span>
                </li>`;

            let html = this.resumenTexto();
            html += pasadas.length
                ? `<p class="cpp-pending-subtitle">Pulsa una actividad para ver a quién le falta la nota.</p><ul class="cpp-pending-students-list">${pasadas.map(item).join('')}</ul>`
                : this.htmlVacio();
            if (futuras.length) {
                html += `<details class="cpp-pend-proximas"><summary>Actividades próximas (${futuras.length})</summary>
                    <ul class="cpp-pending-students-list">${futuras.map(item).join('')}</ul></details>`;
            }
            this.$container().html(html);
        },

        filaInput: function (alumno, actividad, titulo, meta, avatar) {
            return `
                <li class="cpp-pending-activity-row" data-alumno-id="${alumno.id}" data-actividad-id="${actividad.id}">
                    <div class="cpp-pending-activity-info">
                        ${avatar ? `<img src="${esc(avatar)}" class="cpp-pending-student-avatar" alt="">` : ''}
                        <div>
                            <span class="cpp-pending-activity-name">${titulo}</span>
                            <span class="cpp-pending-activity-meta">${meta}</span>
                        </div>
                    </div>
                    <div class="cpp-pending-activity-input-wrapper">
                        <input type="text" class="cpp-pending-input" placeholder="-"
                            aria-label="Nota de ${esc(alumno.nombre)} ${esc(alumno.apellidos)} en ${esc(actividad.nombre)}"
                            data-alumno-id="${alumno.id}"
                            data-actividad-id="${actividad.id}"
                            data-evaluacion-id="${actividad.evaluacion_id}"
                            data-fecha="${esc(actividad.fecha)}"
                            data-nota-maxima="${actividad.nota_maxima}">
                        <span class="cpp-pend-error cpp-error-message" role="alert"></span>
                    </div>
                </li>`;
        },

        botonAusencia: function () {
            return `<button type="button" class="cpp-btn-icon" id="cpp-pending-direct-absence-btn" title="Ausencia: pone ❌ en la nota seleccionada y registra la falta en asistencia" aria-label="Poner ausencia en la nota seleccionada">
                <svg xmlns="http://www.w3.org/2000/svg" height="22" viewBox="0 0 24 24" width="22" fill="currentColor" aria-hidden="true"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>
            </button>`;
        },

        renderDetalleAlumno: function (alumno) {
            if (!alumno) { this.detalle = null; this.render(); return; }
            $('#cpp-modal-pending-grades-titulo').text(`${alumno.nombre} ${alumno.apellidos}`);
            const varias = this.alcance === 'todas';
            const meta = (a) => [a.fecha_display || 'Sin fecha', `sobre ${a.nota_maxima}`].join(' · ');

            let html = `<div class="cpp-pending-activities-wrapper">
                <div class="cpp-pending-student-header">
                    <div class="cpp-pending-student-header-left">
                        <p class="cpp-pending-subtitle">Escribe la nota y pulsa <kbd>Intro</kbd> para guardar y pasar a la siguiente.</p>
                        ${this.botonAusencia()}
                    </div>
                    ${!varias && alumno.nota_actual !== undefined ? `<div class="cpp-pending-final-grade-badge"><span class="label">Nota actual:</span><span class="value" id="cpp-pending-current-final-grade">${esc(alumno.nota_actual)}</span></div>` : ''}
                </div>`;

            if (!varias && !esVistaFinal() && alumno.pendientes.length) {
                html += `<button type="button" class="cpp-btn cpp-btn-secondary cpp-pend-ver-tabla" id="cpp-pend-ver-tabla" data-alumno-id="${alumno.id}">
                    <span class="dashicons dashicons-search" aria-hidden="true"></span> Ver sus huecos en la tabla</button>`;
            }

            const pendientes = alumno.pendientes.map((id) => this.actividad(id)).filter(Boolean);
            if (pendientes.length) {
                const grupos = {};
                pendientes.forEach((a) => { (grupos[a.evaluacion_id] = grupos[a.evaluacion_id] || []).push(a); });
                Object.keys(grupos).forEach((evId) => {
                    if (varias) html += `<h4 class="cpp-pend-grupo">${esc(this.nombreEvaluacion(parseInt(evId, 10)))}</h4>`;
                    html += `<ul class="cpp-pending-activities-list">${grupos[evId].map((a) => this.filaInput(alumno, a, esc(a.nombre), meta(a))).join('')}</ul>`;
                });
            } else {
                html += '<p class="cpp-pend-ok">No le falta ninguna nota.</p>';
            }

            const proximas = alumno.proximas.map((id) => this.actividad(id)).filter(Boolean);
            if (proximas.length) {
                html += `<details class="cpp-pend-proximas"><summary>Próximas (${proximas.length}): con fecha futura, no cuentan como pendientes</summary>
                    <ul class="cpp-pending-activities-list">${proximas.map((a) => this.filaInput(alumno, a, esc(a.nombre), meta(a) + (varias ? ' · ' + esc(this.nombreEvaluacion(a.evaluacion_id)) : ''))).join('')}</ul></details>`;
            }
            html += '</div>';
            this.$container().html(html);
            this.enfocarPrimero();
        },

        renderDetalleActividad: function (actividad) {
            if (!actividad) { this.detalle = null; this.render(); return; }
            $('#cpp-modal-pending-grades-titulo').text(actividad.nombre);
            const alumnos = actividad.faltan.map((id) => this.alumno(id)).filter(Boolean);
            const info = [this.alcance === 'todas' ? this.nombreEvaluacion(actividad.evaluacion_id) : '', actividad.fecha_display || 'Sin fecha', `sobre ${actividad.nota_maxima}`]
                .filter(Boolean).map(esc).join(' · ');

            let html = `<div class="cpp-pending-activities-wrapper">
                <div class="cpp-pending-student-header">
                    <div class="cpp-pending-student-header-left">
                        <p class="cpp-pending-subtitle">${info}${actividad.futura ? ' · <strong>Fecha futura</strong>' : ''}<br>
                        ${alumnos.length ? `A ${plural(alumnos.length, 'alumno', 'alumnos')} les falta esta nota. Pulsa <kbd>Intro</kbd> para guardar y pasar al siguiente.` : ''}</p>
                        ${alumnos.length ? this.botonAusencia() : ''}
                    </div>
                </div>`;
            html += alumnos.length
                ? `<ul class="cpp-pending-activities-list">${alumnos.map((al) => this.filaInput(al, actividad, `${esc(al.apellidos)}, ${esc(al.nombre)}`, '', al.avatar)).join('')}</ul>`
                : '<p class="cpp-pend-ok">Todos los alumnos tienen nota.</p>';
            html += '</div>';
            this.$container().html(html);
            this.enfocarPrimero();
        },

        enfocarPrimero: function () {
            const $first = this.$container().find('.cpp-pending-activities-list:visible .cpp-pending-input').first();
            if ($first.length) {
                $first.trigger('focus');
                this.ultimoInput = $first[0];
            }
        },

        // --- Guardado ---
        guardar: function (input, valorForzado) {
            const $input = $(input);
            const $error = $input.closest('.cpp-pending-activity-row').find('.cpp-pend-error');
            if (typeof valorForzado === 'string') $input.val(valorForzado);
            const valor = $input.val().trim();
            const deferred = $.Deferred();

            if (valor === '') {
                return deferred.reject().promise();
            }
            const error = validarNota(valor, parseFloat($input.data('nota-maxima')));
            if (error) {
                $error.text(error);
                $input.addClass('cpp-nota-error');
                return deferred.reject().promise();
            }

            $input.prop('disabled', true).removeClass('cpp-nota-error');
            $error.text('');
            $.ajax({
                url: cppFrontendData.ajaxUrl,
                type: 'POST',
                dataType: 'json',
                data: {
                    action: 'cpp_guardar_calificacion_alumno',
                    nonce: cppFrontendData.nonce,
                    alumno_id: $input.data('alumno-id'),
                    actividad_id: $input.data('actividad-id'),
                    evaluacion_id: $input.data('evaluacion-id'),
                    nota: valor
                }
            }).done((response) => {
                if (response && response.success) {
                    this.huboCambios = true;
                    deferred.resolve(response.data || {});
                } else {
                    const d = response && response.data ? response.data : {};
                    $error.text((d.data && d.data.message) || d.message || 'No se pudo guardar.');
                    $input.prop('disabled', false).trigger('focus');
                    deferred.reject();
                }
            }).fail(() => {
                $error.text('Error de conexión. Inténtalo de nuevo.');
                $input.prop('disabled', false).trigger('focus');
                deferred.reject();
            });
            return deferred.promise();
        },

        /** Guarda la fila, la quita de la lista y pasa a la siguiente. */
        guardarFila: function (input, valorForzado) {
            const self = this;
            const $input = $(input);
            const $row = $input.closest('.cpp-pending-activity-row');
            const alumnoId = parseInt($input.data('alumno-id'), 10);
            const actividadId = parseInt($input.data('actividad-id'), 10);

            return this.guardar(input, valorForzado).done(function (data) {
                self.marcarRellenado(alumnoId, actividadId);
                if (data && data.nota_final_alumno_display) {
                    $('#cpp-pending-current-final-grade').html(data.nota_final_alumno_display);
                }
                const $lista = $row.closest('.cpp-pending-activities-list');
                const $siguiente = $row.nextAll('.cpp-pending-activity-row').first().find('.cpp-pending-input');
                $row.remove();
                $lista.filter(function () { return !$(this).children().length; }).prev('h4.cpp-pend-grupo').remove().end().remove();

                const $destino = $siguiente.length ? $siguiente : self.$container().find('.cpp-pending-activities-list:visible .cpp-pending-input').first();
                if ($destino.length) {
                    $destino.trigger('focus');
                    self.ultimoInput = $destino[0];
                } else {
                    self.mostrarCompletado();
                }
            });
        },

        mostrarCompletado: function () {
            const quedanProximas = this.$container().find('.cpp-pend-proximas .cpp-pending-input').length;
            const texto = this.detalle && this.detalle.tipo === 'actividad'
                ? '¡Listo! Todos los alumnos tienen nota en esta actividad.'
                : '¡Listo! Has completado todas las notas pendientes de este alumno.';
            const $msg = $(`<div class="cpp-pending-success-msg"><span class="dashicons dashicons-yes-alt" aria-hidden="true"></span><p>${texto}</p><button type="button" class="cpp-btn cpp-btn-primary" id="cpp-pend-volver-lista">Volver a la lista</button></div>`);
            if (quedanProximas) {
                this.$container().find('.cpp-pending-student-header').after($msg);
                this.$container().find('#cpp-pend-ver-tabla').remove();
            } else {
                this.$container().html($msg);
            }
            $msg.find('button').trigger('focus');
        },

        ausenciaDirecta: function () {
            const self = this;
            const input = self.ultimoInput;
            if (!input || !$.contains(self.$container()[0], input)) {
                toast('Selecciona primero la nota en la que quieres poner la ausencia.', 'error');
                return;
            }
            const $input = $(input);
            const fecha = String($input.data('fecha') || '').split(' ')[0];
            if (!fecha) {
                toast('Pon una fecha a la actividad para poder registrar la falta.', 'error');
                return;
            }
            const alumnoId = $input.data('alumno-id');
            self.guardarFila(input, '❌').done(function () {
                $.ajax({
                    url: cppFrontendData.ajaxUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: {
                        action: 'cpp_guardar_asistencia_clase',
                        nonce: cppFrontendData.nonce,
                        clase_id: cpp.currentClaseIdCuaderno,
                        fecha_asistencia: fecha,
                        asistencias: [{ alumno_id: alumnoId, estado: 'ausente' }]
                    }
                });
            });
        }
    };

    /* ------------------------------------------------------------------
     * Modo huecos en la tabla
     * ------------------------------------------------------------------ */

    cpp.huecos = {
        activo: false,
        claseId: null,
        filtroAlumno: '',      // '' = todos, 'con' = solo con huecos, o id de alumno
        soloColumnas: false,
        solicitud: null,       // alumno pedido desde la ventana de pendientes
        _timer: null,

        $tabla: () => $('#cpp-cuaderno-contenido .cpp-cuaderno-tabla'),

        init: function () {
            const self = this;
            const $doc = $(document);

            $doc.on('click', '#cpp-a1-huecos-btn', function (e) {
                e.preventDefault();
                e.stopPropagation();
                self.activo ? self.desactivar() : self.activar();
            });
            $doc.on('change', '#cpp-huecos-alumno', function () {
                self.filtroAlumno = $(this).val();
                self.aplicarFiltros();
                setTimeout(() => self.irAlSiguiente(null, false), 0);
            });
            $doc.on('change', '#cpp-huecos-columnas', function () {
                self.soloColumnas = this.checked;
                self.aplicarFiltros();
                setTimeout(() => self.irAlSiguiente(null, false), 0);
            });
            $doc.on('click', '#cpp-huecos-siguiente', function () {
                self.irAlSiguiente(document.activeElement, false);
            });
            $doc.on('click', '#cpp-huecos-salir', function () {
                self.desactivar();
            });
            // Contadores en vivo al escribir notas
            $doc.on('input focusout', '#cpp-cuaderno-contenido .cpp-cuaderno-tabla .cpp-input-nota', function () {
                clearTimeout(self._timer);
                self._timer = setTimeout(() => self.refrescar(), 150);
            });
        },

        /** Llamado cada vez que se pinta la tabla del cuaderno. */
        onTablaCargada: function () {
            const peticion = cpp.pendientes.abrirAlCargar;
            if (peticion) {
                cpp.pendientes.abrirAlCargar = null;
                const mismaEvaluacion = !!peticion.evaluacionId && String(peticion.evaluacionId) === String(cpp.currentEvaluacionId);
                setTimeout(() => cpp.pendientes.abrir({ alcance: mismaEvaluacion ? 'evaluacion' : 'todas' }), 0);
            }
            const claseActual = String(cpp.currentClaseIdCuaderno);
            if (this.claseId !== claseActual) {
                this.activo = false;
                this.filtroAlumno = '';
                this.soloColumnas = false;
                this.claseId = claseActual;
            }
            if (this.solicitud !== null) {
                this.aplicarSolicitud();
            } else if (this.activo && $('#cpp-a1-huecos-btn').length) {
                this.activar(true);
            } else {
                this.activo = false;
                this.refrescar();
            }
        },

        pedirActivacion: function (alumnoId) {
            this.solicitud = alumnoId;
        },

        aplicarSolicitud: function () {
            const alumnoId = this.solicitud;
            this.solicitud = null;
            if (!$('#cpp-a1-huecos-btn').length) return;
            this.filtroAlumno = String(alumnoId);
            this.activar(true);
            this.irAlSiguiente(null, false);
        },

        celdasHueco: function () {
            return this.$tabla().find('tbody td.cpp-cuaderno-td-nota').filter(function () {
                if (this.hasAttribute('data-futura')) return false;
                const input = this.querySelector('.cpp-input-nota');
                return input && input.value.trim() === '';
            });
        },

        /** Recalcula resaltado, contadores y el botón "Pendientes". */
        refrescar: function () {
            const $tabla = this.$tabla();
            // En la vista final la tabla muestra medias, no notas editables: el contador viene del servidor.
            if (!$tabla.length || esVistaFinal() || !$tabla.find('td.cpp-cuaderno-td-nota .cpp-input-nota').length) return;

            const $huecos = this.celdasHueco();
            pintarBotonPendientes($huecos.length);
            if (!this.activo) return;

            $tabla.find('td.cpp-td-hueco').removeClass('cpp-td-hueco');
            $huecos.addClass('cpp-td-hueco');

            const porAlumno = {};
            const porActividad = {};
            $huecos.each(function () {
                const alumnoId = $(this).closest('tr').data('alumno-id');
                const actId = $(this).data('actividad-id');
                porAlumno[alumnoId] = (porAlumno[alumnoId] || 0) + 1;
                porActividad[actId] = (porActividad[actId] || 0) + 1;
            });

            $tabla.find('tbody tr[data-alumno-id]').each(function () {
                const n = porAlumno[$(this).data('alumno-id')] || 0;
                const $celda = $(this).children('td.cpp-cuaderno-td-alumno');
                let $badge = $celda.children('.cpp-huecos-fila-badge');
                if (!$badge.length) $badge = $('<span class="cpp-huecos-fila-badge"></span>').appendTo($celda);
                $badge.text(n).attr('title', n ? `${plural(n, 'nota pendiente', 'notas pendientes')}` : 'Sin notas pendientes').toggleClass('is-cero', n === 0);
            });

            $tabla.find('thead th.cpp-cuaderno-th-actividad[data-actividad-id]').each(function () {
                const futura = this.hasAttribute('data-futura');
                const n = porActividad[$(this).data('actividad-id')] || 0;
                let $badge = $(this).children('.cpp-huecos-col-badge');
                if (!$badge.length) $badge = $('<div class="cpp-huecos-col-badge"></div>').appendTo(this);
                $badge.text(futura ? 'Fecha futura' : (n ? `Faltan ${n}` : 'Completa ✓'))
                    .toggleClass('is-cero', !futura && n === 0)
                    .toggleClass('is-futura', futura);
            });

            const nAlumnos = Object.keys(porAlumno).length;
            const nFuturas = $tabla.find('thead th[data-futura]').length;
            let resumen = $huecos.length
                ? `<strong>${plural($huecos.length, 'hueco', 'huecos')}</strong> en ${plural(nAlumnos, 'alumno', 'alumnos')}`
                : '<strong>No hay huecos</strong> en esta evaluación';
            if (nFuturas) resumen += ` · ${plural(nFuturas, 'actividad futura no cuenta', 'actividades futuras no cuentan')}`;
            $('#cpp-huecos-resumen').html(resumen);
            this.actualizarSelectAlumnos(porAlumno);
        },

        actualizarSelectAlumnos: function (porAlumno) {
            const $select = $('#cpp-huecos-alumno');
            if (!$select.length || $select.is(':focus')) return;
            const actual = this.filtroAlumno;
            let html = '<option value="">Todos los alumnos</option><option value="con">Solo alumnos con huecos</option>';
            let grupoCon = '';
            let grupoSin = '';
            this.$tabla().find('tbody tr[data-alumno-id]').each(function () {
                const id = String($(this).data('alumno-id'));
                const nombre = $(this).find('.cpp-alumno-nombre-cuaderno').text().replace(/^\d+\.\s*/, '');
                const n = porAlumno[id] || 0;
                const opt = `<option value="${esc(id)}">${esc(nombre)}${n ? ` (${n})` : ''}</option>`;
                if (n) grupoCon += opt; else grupoSin += opt;
            });
            if (grupoCon) html += `<optgroup label="Con huecos">${grupoCon}</optgroup>`;
            if (grupoSin) html += `<optgroup label="Sin huecos">${grupoSin}</optgroup>`;
            $select.html(html).val(actual);
            if ($select.val() !== actual) {
                $select.val('');
                this.filtroAlumno = '';
            }
        },

        activar: function (silencioso) {
            const $tabla = this.$tabla();
            if (!$tabla.length) return;
            this.activo = true;
            this.claseId = String(cpp.currentClaseIdCuaderno);
            $tabla.addClass('cpp-modo-huecos');
            $('#cpp-a1-huecos-btn').addClass('active').attr('aria-pressed', 'true');

            if (!$('#cpp-huecos-bar').length) {
                $('#cpp-cuaderno-contenido .cpp-cuaderno-tabla-wrapper').before(`
                    <div id="cpp-huecos-bar" class="cpp-huecos-bar" role="region" aria-label="Modo huecos">
                        <span class="cpp-huecos-titulo"><span class="dashicons dashicons-search" aria-hidden="true"></span> Modo huecos</span>
                        <span id="cpp-huecos-resumen" class="cpp-huecos-resumen" aria-live="polite"></span>
                        <label class="cpp-huecos-control"><span>Ver</span><select id="cpp-huecos-alumno"></select></label>
                        <label class="cpp-huecos-control cpp-huecos-check"><input type="checkbox" id="cpp-huecos-columnas"> Solo actividades con huecos</label>
                        <button type="button" class="cpp-btn cpp-btn-primary cpp-huecos-btn" id="cpp-huecos-siguiente">Ir al siguiente hueco</button>
                        <button type="button" class="cpp-btn cpp-btn-secondary cpp-huecos-btn" id="cpp-huecos-salir">Salir</button>
                        <span class="cpp-huecos-ayuda">Con <kbd>Tab</kbd> o <kbd>Intro</kbd> saltas al siguiente hueco.</span>
                    </div>`);
            }
            $('#cpp-huecos-columnas').prop('checked', this.soloColumnas);
            this.refrescar();
            this.aplicarFiltros();
            if (!silencioso) this.irAlSiguiente(null, false);
        },

        desactivar: function () {
            this.activo = false;
            const $tabla = this.$tabla();
            $tabla.removeClass('cpp-modo-huecos');
            $tabla.find('.cpp-td-hueco').removeClass('cpp-td-hueco');
            $tabla.find('.cpp-huecos-oculta').removeClass('cpp-huecos-oculta');
            $tabla.find('.cpp-huecos-fila-badge, .cpp-huecos-col-badge').remove();
            $('#cpp-huecos-bar').remove();
            $('#cpp-a1-huecos-btn').removeClass('active').attr('aria-pressed', 'false');
        },

        /** Oculta filas y columnas según los filtros (solo cuando cambian, no al escribir). */
        aplicarFiltros: function () {
            const $tabla = this.$tabla();
            if (!this.activo || !$tabla.length) return;
            const filtro = this.filtroAlumno;

            $tabla.find('tbody tr[data-alumno-id]').each(function () {
                const $tr = $(this);
                let visible = true;
                if (filtro === 'con') visible = $tr.find('td.cpp-td-hueco').length > 0;
                else if (filtro) visible = String($tr.data('alumno-id')) === filtro;
                $tr.toggleClass('cpp-huecos-oculta', !visible);
            });

            const $filasVisibles = $tabla.find('tbody tr[data-alumno-id]').not('.cpp-huecos-oculta');
            const soloColumnas = this.soloColumnas;
            $tabla.find('thead th.cpp-cuaderno-th-actividad[data-actividad-id]').each(function () {
                const actId = String($(this).data('actividad-id'));
                let visible = true;
                if (soloColumnas) {
                    visible = $filasVisibles.find(`td.cpp-td-hueco[data-actividad-id="${actId}"]`).length > 0;
                }
                $(this).toggleClass('cpp-huecos-oculta', !visible);
                $tabla.find(`tbody td.cpp-cuaderno-td-nota[data-actividad-id="${actId}"]`).toggleClass('cpp-huecos-oculta', !visible);
            });
        },

        /** Lista de inputs vacíos visibles, en orden de lectura (fila a fila). */
        inputsHueco: function () {
            return this.$tabla().find('tbody tr[data-alumno-id]').not('.cpp-huecos-oculta')
                .find('td.cpp-cuaderno-td-nota').not('.cpp-huecos-oculta').not('[data-futura]')
                .find('.cpp-input-nota').filter(function () { return this.value.trim() === ''; }).toArray();
        },

        /**
         * Enfoca el siguiente hueco.
         * @param {Element|null} desde   Input de partida (null = primer hueco).
         * @param {boolean} enColumna     true: primero busca hacia abajo en la misma columna (Intro).
         * @param {boolean} haciaAtras    true: hueco anterior (Mayús + Tab).
         */
        irAlSiguiente: function (desde, enColumna, haciaAtras) {
            const huecos = this.inputsHueco().filter((el) => el !== desde);
            if (!huecos.length) {
                toast('¡No quedan huecos por rellenar!');
                if (desde && document.body.contains(desde)) $(desde).trigger('focus');
                return false;
            }
            let destino = null;
            const esInputTabla = desde && $(desde).hasClass('cpp-input-nota') && $.contains(this.$tabla()[0] || document, desde);
            if (esInputTabla) {
                const todos = this.$tabla().find('tbody .cpp-input-nota').toArray();
                const pos = todos.indexOf(desde);
                if (enColumna) {
                    const actId = $(desde).data('actividad-id');
                    destino = huecos.find((el) => todos.indexOf(el) > pos && $(el).data('actividad-id') === actId) || null;
                }
                if (!destino) {
                    destino = haciaAtras
                        ? huecos.slice().reverse().find((el) => todos.indexOf(el) < pos) || huecos[huecos.length - 1]
                        : huecos.find((el) => todos.indexOf(el) > pos) || huecos[0];
                }
            } else {
                destino = huecos[0];
            }
            const enfocar = (intentos) => {
                // Si la celda se está guardando (deshabilitada un instante), esperar a que se libere.
                if (destino.disabled && intentos > 0) {
                    setTimeout(() => enfocar(intentos - 1), 50);
                    return;
                }
                $(destino).trigger('focus').trigger('select');
                if (cpp.cuaderno && cpp.cuaderno.asegurarCeldaVisible) {
                    cpp.cuaderno.asegurarCeldaVisible(destino, true);
                } else {
                    destino.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }
            };
            enfocar(40);
            return true;
        },

        /** Navegación con Tab / Intro en modo huecos. Devuelve true si se ha encargado de la tecla. */
        manejarTecla: function (input, e) {
            if (!this.activo || (e.key !== 'Enter' && e.key !== 'Tab')) return false;
            if (!$.contains(this.$tabla()[0] || document, input)) return false;
            e.preventDefault();
            const self = this;
            cpp.cuaderno.guardarNotaDesdeInput.call(input, e, function (isValid) {
                if (isValid) {
                    // Evita que el "blur" al cambiar de celda vuelva a guardar la misma nota
                    $(input).data('original-nota', $(input).val().trim());
                    self.refrescar();
                    self.irAlSiguiente(input, e.key === 'Enter', e.key === 'Tab' && e.shiftKey);
                }
            });
            return true;
        }
    };

    /* ------------------------------------------------------------------
     * Menú "Más" de la barra del cuaderno (celda A1)
     * ------------------------------------------------------------------ */

    cpp.cuadernoToolbar = {
        $menu: () => $('#cpp-cuaderno-contenido .cpp-a1-menu'),
        $boton: () => $('#cpp-a1-menu-mas'),

        init: function () {
            const self = this;
            const $doc = $(document);

            $doc.on('click', '#cpp-a1-menu-mas', function (e) {
                e.preventDefault();
                e.stopPropagation();
                self.$menu().is('[hidden]') ? self.abrir() : self.cerrar();
            });

            // Las entradas que repiten una herramienta pulsan el botón original.
            $doc.on('click', '.cpp-a1-menu-item[data-accion]', function (e) {
                e.preventDefault();
                e.stopPropagation();
                const destino = $(this).data('accion');
                self.cerrar(false);
                $(destino).first().trigger('click');
            });
            // Fijar columna y Excel tienen sus propios manejadores: solo cerramos el menú.
            $doc.on('click', '.cpp-a1-menu-item[id]', function () {
                setTimeout(() => self.cerrar(false), 0);
            });

            $doc.on('click', function (e) {
                if (!$(e.target).closest('.cpp-a1-menu, #cpp-a1-menu-mas').length) self.cerrar(false);
            });
            $doc.on('keydown', '.cpp-a1-menu', function (e) {
                const $items = self.$menu().find('.cpp-a1-menu-item');
                const i = $items.index(document.activeElement);
                if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    self.cerrar(true);
                } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    const n = $items.length;
                    $items.eq(((i < 0 ? -1 : i) + (e.key === 'ArrowDown' ? 1 : -1) + n) % n).trigger('focus');
                } else if (e.key === 'Tab') {
                    self.cerrar(false);
                }
            });
            $(window).on('resize', () => self.cerrar(false));
            // Al desplazar la tabla o la página el menú se quedaría descolocado: se cierra (salvo si se desplaza el propio menú).
            document.addEventListener('scroll', (e) => {
                if (e.target instanceof Element && e.target.closest('.cpp-a1-menu')) return;
                self.cerrar(false);
            }, true);
        },

        abrir: function () {
            const $menu = this.$menu();
            const $btn = this.$boton();
            if (!$menu.length || !$btn.length) return;
            $menu.prop('hidden', false);
            // Posición fija bajo el botón, sin salirse de la pantalla
            const r = $btn[0].getBoundingClientRect();
            const ancho = $menu.outerWidth();
            const alto = $menu.outerHeight();
            let left = Math.min(r.left, window.innerWidth - ancho - 8);
            let top = r.bottom + 6;
            if (top + alto > window.innerHeight - 8) top = Math.max(8, r.top - alto - 6);
            $menu.css({ left: Math.max(8, left) + 'px', top: top + 'px' });
            $btn.attr('aria-expanded', 'true');
            $menu.find('.cpp-a1-menu-item').first().trigger('focus');
        },

        cerrar: function (devolverFoco) {
            const $menu = this.$menu();
            if (!$menu.length || $menu.is('[hidden]')) return;
            $menu.prop('hidden', true);
            this.$boton().attr('aria-expanded', 'false');
            if (devolverFoco) this.$boton().trigger('focus');
        }
    };

    $(function () {
        cpp.pendientes.init();
        cpp.huecos.init();
        cpp.cuadernoToolbar.init();
    });
})(jQuery);
