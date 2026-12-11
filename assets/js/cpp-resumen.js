// assets/js/cpp-resumen.js
//
// Pestaña "Resumen": visión global del rendimiento de las clases.
// - Filtros por clase y evaluación.
// - Indicadores clave, tabla por clase, distribución de notas y alumnos en riesgo.
// - Las notas se muestran en la escala de cada clase (p. ej. sobre 10).

class CppResumenApp {
    constructor() {
        this.container = document.getElementById('cpp-main-tab-resumen');
        this.charts = [];
        this.filters = { claseId: 'all', evaluacion: 'actual' };
        try {
            const saved = JSON.parse(localStorage.getItem('cpp_resumen_filters') || 'null');
            if (saved && typeof saved === 'object') {
                this.filters = Object.assign(this.filters, saved);
            }
        } catch (e) { /* almacenamiento no disponible */ }

        this.requestSeq = 0;
        this.eventsBound = false;
        this.bindEvents();
    }

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------

    esc(value) {
        if (typeof cpp !== 'undefined' && typeof cpp.escapeHtml === 'function') {
            return cpp.escapeHtml(value);
        }
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(value == null ? '' : String(value)));
        return p.innerHTML;
    }

    /** Formatea un número al estilo español (coma decimal, sin ceros sobrantes). */
    num(value, maxDecimals = 2) {
        if (value === null || value === undefined || isNaN(value)) return '—';
        return Number(value).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
    }

    nota(value, base) {
        if (value === null || value === undefined) return '—';
        const n = Number(value);
        const txt = Number.isInteger(n) ? this.num(n, 0) : n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return `${txt}<span class="cpp-resumen-base">/${this.num(base)}</span>`;
    }

    saveFilters() {
        try { localStorage.setItem('cpp_resumen_filters', JSON.stringify(this.filters)); } catch (e) { /* noop */ }
    }

    destroyCharts() {
        this.charts.forEach(ch => { try { ch.destroy(); } catch (e) { /* noop */ } });
        this.charts = [];
    }

    // ------------------------------------------------------------------
    // Carga de datos
    // ------------------------------------------------------------------

    render() {
        // El panel se mueve entre el cuaderno y la vista a pantalla completa. Si en algún
        // momento se ha vuelto a crear o se ha quedado fuera del documento, recuperarlo
        // (si no, la pestaña "no se abre" hasta recargar la página).
        const actual = document.getElementById('cpp-main-tab-resumen');
        if (actual && actual !== this.container) {
            this.container = actual;
            this.eventsBound = false;
        }
        if (!this.container) {
            console.error('El contenedor para la pestaña de resumen no se ha encontrado.');
            return;
        }
        if (!this.eventsBound) {
            this.bindEvents();
        }
        this.fetchResumenData();
    }

    fetchResumenData() {
        if (typeof cppFrontendData === 'undefined' || !cppFrontendData.ajaxUrl || !cppFrontendData.nonce) {
            this.container.innerHTML = '<p class="cpp-error-message">Error de configuración. No se pueden cargar los datos.</p>';
            return;
        }

        this.container.setAttribute('aria-busy', 'true');
        if (!this.container.querySelector('.cpp-resumen-container')) {
            this.container.innerHTML = '<div class="cpp-resumen-container"><p class="cpp-resumen-loading">Calculando el resumen…</p></div>';
        } else {
            this.container.querySelector('.cpp-resumen-container').classList.add('is-loading');
        }

        const data = new URLSearchParams();
        data.append('action', 'cpp_get_resumen_data');
        data.append('nonce', cppFrontendData.nonce);
        data.append('clase_id', this.filters.claseId);
        data.append('evaluacion', this.filters.evaluacion);

        // Si se cambian los filtros rápido, solo vale la última respuesta.
        const seq = ++this.requestSeq;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeout = controller ? setTimeout(() => controller.abort(), 60000) : null;

        fetch(cppFrontendData.ajaxUrl, { method: 'POST', body: data, credentials: 'same-origin', signal: controller ? controller.signal : undefined })
            .then(response => response.text().then(text => {
                try {
                    return JSON.parse(text);
                } catch (e) {
                    if (text.trim() === '-1' || text.trim() === '0' || response.status === 403) {
                        throw new Error('La sesión ha caducado. Recarga la página para volver a entrar.');
                    }
                    throw new Error(`El servidor no ha respondido bien (código ${response.status}).`);
                }
            }))
            .then(result => {
                if (seq !== this.requestSeq) return;
                if (result.success) {
                    this.filters.claseId = String(result.data.filtros.claseId);
                    this.filters.evaluacion = result.data.filtros.evaluacion;
                    this.saveFilters();
                    this.renderContent(result.data);
                } else {
                    throw new Error((result.data && result.data.message) || 'Error desconocido al cargar el resumen.');
                }
            })
            .catch(error => {
                if (seq !== this.requestSeq) return;
                console.error('Error al cargar el resumen:', error);
                const msg = error && error.name === 'AbortError'
                    ? 'El cálculo está tardando demasiado.'
                    : (error && error.message) || 'Error desconocido.';
                this.container.innerHTML = `
                    <div class="cpp-resumen-container">
                        <p class="cpp-error-message">No se pudo cargar el resumen: ${this.esc(msg)}</p>
                        <button type="button" class="cpp-btn cpp-btn-primary cpp-resumen-reintentar">Reintentar</button>
                    </div>`;
            })
            .finally(() => {
                if (timeout) clearTimeout(timeout);
                if (seq !== this.requestSeq) return;
                this.container.removeAttribute('aria-busy');
            });
    }

    // ------------------------------------------------------------------
    // Pintado
    // ------------------------------------------------------------------

    renderContent(data) {
        this.destroyCharts();
        const { filtros, kpis, clases, riesgo, distribucion } = data;

        if (!filtros.clases.length) {
            this.container.innerHTML = `
                <div class="cpp-resumen-container">
                    <div class="cpp-resumen-empty">
                        <span class="dashicons dashicons-chart-bar" aria-hidden="true"></span>
                        <h3>Todavía no hay clases</h3>
                        <p>Crea tu primera clase y empieza a poner notas para ver aquí el resumen.</p>
                    </div>
                </div>`;
            return;
        }

        const evalLabel = (filtros.evaluaciones.find(e => e.value === filtros.evaluacion) || {}).label || '';
        const hayNotas = kpis.notasComputadas > 0;

        this.container.innerHTML = `
            <div class="cpp-resumen-container">
                ${this.renderFiltros(filtros)}
                ${this.renderEvaluacionesUsadas(filtros, clases)}
                ${this.renderKpis(kpis)}
                ${hayNotas ? '' : `
                    <div class="cpp-resumen-empty cpp-resumen-empty-inline">
                        <span class="dashicons dashicons-info-outline" aria-hidden="true"></span>
                        <p><strong>Aún no hay notas para «${this.esc(evalLabel)}».</strong> Cuando califiques actividades en el cuaderno, verás aquí las medias, los aprobados y los alumnos que necesitan refuerzo.</p>
                    </div>`}
                <section class="cpp-resumen-card">
                    <div class="cpp-resumen-card-header">
                        <h3>Rendimiento por clase</h3>
                        <span class="cpp-resumen-hint">Pulsa una clase para abrir su cuaderno</span>
                    </div>
                    ${this.renderTablaClases(clases)}
                </section>
                ${hayNotas ? `
                <div class="cpp-resumen-grid">
                    <section class="cpp-resumen-card cpp-resumen-card-riesgo">
                        <div class="cpp-resumen-card-header">
                            <h3>Alumnos que necesitan refuerzo <span class="cpp-resumen-count">${riesgo.length}</span></h3>
                        </div>
                        ${this.renderRiesgo(riesgo)}
                    </section>
                    <section class="cpp-resumen-card">
                        <div class="cpp-resumen-card-header">
                            <h3>Distribución de notas</h3>
                        </div>
                        ${this.renderDistribucionLeyenda(distribucion)}
                        <div class="cpp-resumen-chart-wrap" style="height:${Math.max(140, clases.length * 44 + 40)}px">
                            <canvas id="cpp-resumen-chart-distribucion" role="img" aria-label="Distribución de notas por clase"></canvas>
                        </div>
                    </section>
                </div>` : ''}
                <details class="cpp-resumen-info">
                    <summary><span class="dashicons dashicons-editor-help" aria-hidden="true"></span> ¿Cómo se calcula este resumen?</summary>
                    <ul>
                        <li><strong>Evaluación en curso:</strong> en cada clase, la evaluación con notas cuyas actividades calificadas son más recientes (por su fecha). Junto al nombre de cada clase verás qué evaluación se está usando; si quieres otra, elígela en el filtro «Evaluación».</li>
                        <li><strong>Nota final:</strong> media de las evaluaciones elegidas para la nota final de la clase, igual que la columna «Nota final» del cuaderno. Las evaluaciones que todavía no tienen ninguna nota numérica no cuentan (los símbolos como ❌ o ✅ no son notas), y si un alumno no tiene notas en una evaluación, esa evaluación no le cuenta a él salvo que en Ajustes hayas elegido «notas vacías = 0».</li>
                        <li><strong>Alumnos que necesitan refuerzo:</strong> los que están por debajo del aprobado en lo que estás viendo. «A punto» = les falta medio punto o menos (sobre 10). «⚠️ Incompleta» = en una evaluación ponderada hay criterios sin ninguna nota, así que su nota puede subir al calificarlos.</li>
                        <li>Las notas se muestran en la escala de cada clase (por ejemplo, sobre 10). Si comparas clases con escalas distintas, la media global se da sobre 10.</li>
                        <li>El aprobado es el que tiene configurado cada clase. Los alumnos sin ninguna nota no cuentan como suspensos; aparecen como «sin notas».</li>
                        <li>Un alumno que está en varias clases cuenta una sola vez en «Alumnos».</li>
                        <li><strong>Notas pendientes:</strong> huecos vacíos en las actividades de lo que estás viendo. Cualquier cosa escrita (también ❌) cuenta como nota, y las actividades con fecha futura no cuentan.</li>
                    </ul>
                </details>
            </div>
        `;

        if (hayNotas) {
            this.initChart(clases);
        }
    }

    renderFiltros(filtros) {
        const optClases = [`<option value="all" ${filtros.claseId === 'all' ? 'selected' : ''}>Todas mis clases</option>`]
            .concat(filtros.clases.map(c => `<option value="${c.id}" ${String(filtros.claseId) === String(c.id) ? 'selected' : ''}>${this.esc(c.nombre)}</option>`))
            .join('');
        const optEval = filtros.evaluaciones
            .map(e => `<option value="${this.esc(e.value)}" ${filtros.evaluacion === e.value ? 'selected' : ''}>${this.esc(e.label)}</option>`)
            .join('');
        return `
            <div class="cpp-resumen-filtros" role="group" aria-label="Filtros del resumen">
                <label class="cpp-resumen-filtro">
                    <span>Clase</span>
                    <select id="cpp-resumen-filtro-clase">${optClases}</select>
                </label>
                <label class="cpp-resumen-filtro">
                    <span>Evaluación</span>
                    <select id="cpp-resumen-filtro-evaluacion">${optEval}</select>
                </label>
            </div>`;
    }

    /** Deja claro qué evaluación se está usando en cada clase (para comparar con el cuaderno). */
    renderEvaluacionesUsadas(filtros, clases) {
        if (filtros.evaluacion !== 'actual') return '';
        const items = clases
            .filter(c => c.evaluacion)
            .map(c => `<span class="cpp-resumen-eval-usada"><span class="cpp-resumen-clase-dot" style="background:${this.esc(c.color)}" aria-hidden="true"></span><strong>${this.esc(c.nombre)}:</strong> ${this.esc(c.evaluacion)}</span>`);
        if (!items.length) return '';
        return `<p class="cpp-resumen-evals-usadas"><span class="dashicons dashicons-info-outline" aria-hidden="true"></span> Mostrando ${items.join(' ')}</p>`;
    }

    renderKpis(k) {
        const tile = (valor, etiqueta, extra = '', mod = '') => `
            <div class="cpp-resumen-kpi ${mod}">
                <div class="cpp-resumen-kpi-value">${valor}</div>
                <div class="cpp-resumen-kpi-label">${etiqueta}</div>
                ${extra ? `<div class="cpp-resumen-kpi-extra">${extra}</div>` : ''}
            </div>`;
        return `
            <div class="cpp-resumen-kpis">
                ${tile(this.num(k.alumnos, 0), 'Alumnos', k.alumnosConNotas !== k.alumnos ? `${this.num(k.alumnosConNotas, 0)} con notas` : '')}
                ${tile(k.media === null ? '—' : this.nota(k.media, k.escala), 'Nota media')}
                ${tile(k.tasaAprobados === null ? '—' : `${this.num(k.tasaAprobados, 1)}%`, 'Aprobados', k.suspensos > 0 ? `${this.num(k.suspensos, 0)} suspensos` : '', k.tasaAprobados !== null && k.tasaAprobados < 50 ? 'is-warning' : '')}
                ${tile(this.num(k.sinNotas, 0), 'Sin notas', k.sinNotas > 0 ? 'No cuentan en las medias' : '', k.sinNotas > 0 ? 'is-muted' : '')}
            </div>`;
    }

    renderTablaClases(clases) {
        if (!clases.length) {
            return '<p class="cpp-resumen-muted">No hay clases para mostrar.</p>';
        }
        const filas = clases.map(c => {
            const tasa = c.tasaAprobados;
            const barra = tasa === null ? '' : `
                <div class="cpp-resumen-bar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, tasa))}%"></span></div>`;
            return `
                <tr class="cpp-resumen-clase-row" data-clase-id="${c.id}" tabindex="0" title="Abrir el cuaderno de ${this.esc(c.nombre)}">
                    <th scope="row">
                        <span class="cpp-resumen-clase-dot" style="background:${this.esc(c.color)}" aria-hidden="true"></span>
                        <span class="cpp-resumen-clase-nombre">${this.esc(c.nombre)}</span>
                        ${c.evaluacion ? `<span class="cpp-resumen-clase-eval">${this.esc(c.evaluacion)}</span>` : ''}
                        ${c.aviso ? `<span class="cpp-resumen-clase-eval is-muted">${this.esc(c.aviso)}</span>` : ''}
                    </th>
                    <td data-label="Media" class="cpp-resumen-num ${c.media !== null && c.media < c.aprobado ? 'is-suspenso' : ''}"><span>${this.nota(c.media, c.base)}</span></td>
                    <td data-label="Aprobados" class="cpp-resumen-num">
                        <span>${tasa === null ? '—' : `${this.num(c.aprobados, 0)} <span class="cpp-resumen-muted">(${this.num(tasa, 0)}%)</span>`}${barra}</span>
                    </td>
                    <td data-label="Suspensos" class="cpp-resumen-num ${c.suspensos > 0 ? 'is-suspenso' : ''}"><span>${c.conNotas ? this.num(c.suspensos, 0) : '—'}</span></td>
                    <td data-label="Sin notas" class="cpp-resumen-num"><span>${this.num(c.sinNotas, 0)} <span class="cpp-resumen-muted">de ${this.num(c.alumnos, 0)}</span></span></td>
                    <td data-label="Actividades calificadas" class="cpp-resumen-num"><span>${this.num(c.actividadesEvaluadas, 0)}</span></td>
                    <td data-label="Notas pendientes" class="cpp-resumen-num">${c.pendientes > 0
                        ? `<button type="button" class="cpp-resumen-pendientes-btn" data-clase-id="${c.id}" data-evaluacion-id="${c.evaluacionId || ''}" title="Ver las notas que faltan en ${this.esc(c.nombre)}">${this.num(c.pendientes, 0)}</button>`
                        : '<span class="cpp-resumen-pendientes-ok" title="No falta ninguna nota">✓</span>'}</td>
                </tr>`;
        }).join('');
        return `
            <div class="cpp-table-responsive-wrapper">
                <table class="cpp-resumen-table cpp-resumen-table-clases">
                    <thead>
                        <tr>
                            <th scope="col">Clase</th>
                            <th scope="col" class="cpp-resumen-num">Media</th>
                            <th scope="col" class="cpp-resumen-num">Aprobados</th>
                            <th scope="col" class="cpp-resumen-num">Suspensos</th>
                            <th scope="col" class="cpp-resumen-num">Sin notas</th>
                            <th scope="col" class="cpp-resumen-num">Actividades calificadas</th>
                            <th scope="col" class="cpp-resumen-num">Notas pendientes</th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>`;
    }

    renderRiesgo(riesgo) {
        if (!riesgo.length) {
            return `<div class="cpp-resumen-ok"><span class="dashicons dashicons-yes-alt" aria-hidden="true"></span> ¡Todos los alumnos con notas están aprobados!</div>`;
        }
        // Agrupar por clase manteniendo el orden (más alejados del aprobado primero)
        const grupos = new Map();
        riesgo.forEach(r => {
            if (!grupos.has(r.claseId)) grupos.set(r.claseId, { clase: r.clase, color: r.color, evaluacion: r.evaluacion, alumnos: [] });
            grupos.get(r.claseId).alumnos.push(r);
        });
        const chip = (d) => d.sinNotas
            ? `<span class="cpp-resumen-chip is-muted" title="No tiene notas en esta evaluación: no cuenta en su media">${this.esc(d.label)}: sin notas</span>`
            : `<span class="cpp-resumen-chip ${d.suspenso ? 'is-suspenso' : ''}">${this.esc(d.label)}: ${this.num(d.nota)}</span>`;
        let html = '<div class="cpp-resumen-riesgo">';
        grupos.forEach(g => {
            html += `
                <div class="cpp-resumen-riesgo-grupo">
                    <h4><span class="cpp-resumen-clase-dot" style="background:${this.esc(g.color)}" aria-hidden="true"></span>${this.esc(g.clase)} <span class="cpp-resumen-muted">(${g.alumnos.length})</span>
                        ${g.evaluacion ? `<span class="cpp-resumen-clase-eval">${this.esc(g.evaluacion)}</span>` : ''}</h4>
                    <ul>
                        ${g.alumnos.map(a => `
                            <li>
                                <button type="button" class="cpp-resumen-alumno-btn" data-alumno-id="${a.alumnoId}" title="Ver la ficha de ${this.esc(a.nombre)}">
                                    <span class="cpp-resumen-alumno-nombre">${this.esc(a.apellidos)}, ${this.esc(a.nombre)}</span>
                                    ${a.cerca ? '<span class="cpp-resumen-badge is-cerca" title="Le falta medio punto o menos (sobre 10) para aprobar">A punto</span>' : ''}
                                    ${a.incompleta ? '<span class="cpp-resumen-badge is-incompleta" title="Hay criterios sin ninguna nota: la nota puede subir al calificarlos">⚠️ Incompleta</span>' : ''}
                                    <span class="cpp-resumen-alumno-nota is-suspenso">${this.nota(a.nota, a.base)}</span>
                                </button>
                                ${(a.detalle && a.detalle.length) || (a.faltan && a.faltan.length) ? `
                                    <div class="cpp-resumen-alumno-detalle">
                                        ${(a.detalle || []).map(chip).join('')}
                                        ${(a.faltan || []).map(f => `<span class="cpp-resumen-chip is-muted" title="Criterio todavía sin notas">Falta: ${this.esc(f)}</span>`).join('')}
                                    </div>` : ''}
                            </li>`).join('')}
                    </ul>
                </div>`;
        });
        html += '</div>';
        return html;
    }

    renderDistribucionLeyenda(d) {
        const total = Object.values(d).reduce((a, b) => a + b, 0);
        const items = CppResumenApp.TRAMOS.map(t => {
            const n = d[t.key] || 0;
            const pct = total ? Math.round((n / total) * 100) : 0;
            return `<li><span class="cpp-resumen-swatch" style="background:${t.color}" aria-hidden="true"></span>${t.label}<strong>${n}</strong><span class="cpp-resumen-muted">${pct}%</span></li>`;
        }).join('');
        return `<ul class="cpp-resumen-leyenda">${items}</ul>`;
    }

    initChart(clases) {
        const canvas = document.getElementById('cpp-resumen-chart-distribucion');
        if (!canvas || typeof Chart === 'undefined') return;

        const conNotas = clases.filter(c => c.conNotas > 0);
        const chart = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: conNotas.map(c => c.nombre),
                datasets: CppResumenApp.TRAMOS.map(t => ({
                    label: t.label,
                    data: conNotas.map(c => c.distribucion[t.key] || 0),
                    backgroundColor: t.color,
                    borderWidth: 0,
                    barThickness: 22,
                })),
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Nº de alumnos' } },
                    y: { stacked: true, grid: { display: false } },
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.x} alumno${ctx.parsed.x === 1 ? '' : 's'}`,
                        },
                    },
                },
            },
        });
        this.charts.push(chart);
    }

    // ------------------------------------------------------------------
    // Eventos
    // ------------------------------------------------------------------

    bindEvents() {
        if (!this.container || this.eventsBound) return;
        this.eventsBound = true;

        this.container.addEventListener('change', (e) => {
            if (e.target.id === 'cpp-resumen-filtro-clase') {
                this.filters.claseId = e.target.value;
                // Las evaluaciones disponibles cambian con la clase: mantener solo las comunes.
                if (!['actual', 'final'].includes(this.filters.evaluacion)) {
                    this.filters.evaluacion = 'actual';
                }
                this.fetchResumenData();
            } else if (e.target.id === 'cpp-resumen-filtro-evaluacion') {
                this.filters.evaluacion = e.target.value;
                this.fetchResumenData();
            }
        });

        this.container.addEventListener('click', (e) => {
            if (e.target.closest('.cpp-resumen-reintentar')) {
                this.fetchResumenData();
                return;
            }
            const pendBtn = e.target.closest('.cpp-resumen-pendientes-btn');
            if (pendBtn) {
                const claseId = pendBtn.dataset.claseId;
                const evaluacionId = pendBtn.dataset.evaluacionId || null;
                if (typeof cpp !== 'undefined' && cpp.pendientes) {
                    cpp.pendientes.abrirParaClase(claseId, evaluacionId);
                }
                this.abrirClase(claseId);
                return;
            }
            const row = e.target.closest('.cpp-resumen-clase-row');
            if (row) {
                this.abrirClase(row.dataset.claseId);
                return;
            }
            const alumnoBtn = e.target.closest('.cpp-resumen-alumno-btn');
            if (alumnoBtn) {
                this.abrirAlumno(alumnoBtn.dataset.alumnoId);
            }
        });

        this.container.addEventListener('keydown', (e) => {
            const row = e.target.closest && e.target.closest('.cpp-resumen-clase-row');
            if (e.target.closest && e.target.closest('.cpp-resumen-pendientes-btn')) return;
            if (row && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                this.abrirClase(row.dataset.claseId);
            }
        });
    }

    abrirClase(claseId) {
        if (typeof jQuery === 'undefined') return;
        const $ = jQuery;
        $('#cpp-close-fullscreen-tab-btn').trigger('click');
        const $link = $(`.cpp-sidebar-clases-list .cpp-sidebar-clase-item[data-clase-id="${parseInt(claseId, 10)}"] > a`);
        if ($link.length) {
            $link.trigger('click');
        }
    }

    abrirAlumno(alumnoId) {
        if (typeof jQuery === 'undefined') return;
        const $ = jQuery;
        $('.cpp-main-tab-link[data-tab="alumnos"]').first().trigger('click');
        setTimeout(() => {
            if (typeof cpp !== 'undefined' && cpp.alumnos && typeof cpp.alumnos.displayAlumnoFicha === 'function') {
                cpp.alumnos.displayAlumnoFicha(parseInt(alumnoId, 10));
            }
        }, 150);
    }
}

CppResumenApp.TRAMOS = [
    { key: 'insuficiente', label: 'Insuficiente', color: '#e53935' },
    { key: 'suficiente', label: 'Suficiente', color: '#fb8c00' },
    { key: 'bien', label: 'Bien', color: '#fdd835' },
    { key: 'notable', label: 'Notable', color: '#7cb342' },
    { key: 'sobresaliente', label: 'Sobresaliente', color: '#2e7d32' },
];

document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('cpp-main-tab-resumen')) {
        // El gestor de pestañas llama a window.cppResumenApp.render() al abrir la pestaña.
        window.cppResumenApp = new CppResumenApp();
    }
});
