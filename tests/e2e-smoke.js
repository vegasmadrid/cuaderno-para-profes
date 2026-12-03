/**
 * Prueba rápida en navegador de las pestañas principales del cuaderno.
 *
 * Requisitos: Node.js y Playwright (npm i -D playwright && npx playwright install chromium).
 *
 * Uso:
 *   CPP_URL="http://localhost:8080/cuaderno/" CPP_USER=profe CPP_PASS=secreto node tests/e2e-smoke.js
 *
 * Usa un WordPress de pruebas con al menos una clase creada (puedes usar
 * "Crear clase de ejemplo"). La prueba:
 *   - inicia sesión y abre la página del cuaderno,
 *   - abre cada pestaña y comprueba que no hay errores de JavaScript,
 *   - comprueba que el Resumen se puede desplazar hasta abajo,
 *   - abre la ventana de notas pendientes,
 *   - comprueba que los modales se cierran con Escape.
 */
const { chromium } = require('playwright');

const BASE_URL = process.env.CPP_URL;
const USER = process.env.CPP_USER;
const PASS = process.env.CPP_PASS;

if (!BASE_URL || !USER || !PASS) {
    console.error('Faltan variables: CPP_URL, CPP_USER y CPP_PASS.');
    process.exit(2);
}

let fallos = 0;
const ok = (cond, msg) => {
    console.log(`${cond ? '  ✔' : '  ✘'} ${msg}`);
    if (!cond) fallos++;
};

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));

    const loginUrl = new URL('/wp-login.php', BASE_URL).toString();
    await page.goto(loginUrl);
    await page.fill('#user_login', USER);
    await page.fill('#user_pass', PASS);
    await Promise.all([page.waitForNavigation(), page.click('#wp-submit')]);

    await page.goto(BASE_URL);
    await page.waitForSelector('.cpp-fixed-top-bar', { timeout: 20000 });
    await page.waitForTimeout(2000);
    ok(errores.length === 0, 'El cuaderno carga sin errores de JavaScript');

    const cerrarPantallaCompleta = async () => {
        if (await page.isVisible('#cpp-close-fullscreen-tab-btn')) {
            await page.click('#cpp-close-fullscreen-tab-btn');
            await page.waitForTimeout(500);
        }
    };

    for (const tab of ['programacion', 'actividades', 'semana', 'horario', 'alumnos', 'resumen']) {
        const antes = errores.length;
        await page.click(`.cpp-main-tab-link[data-tab="${tab}"]`);
        await page.waitForTimeout(2500);
        ok(errores.length === antes, `Pestaña "${tab}" sin errores`);

        if (tab === 'resumen') {
            await page.waitForSelector('.cpp-resumen-kpis', { timeout: 20000 });
            const scroll = await page.evaluate(() => {
                const c = document.getElementById('cpp-fullscreen-tab-content');
                c.scrollTop = c.scrollHeight;
                const info = document.querySelector('.cpp-resumen-info');
                const r = info.getBoundingClientRect();
                return r.top < window.innerHeight && r.bottom > 0;
            });
            ok(scroll, 'El Resumen se puede desplazar hasta el final');
        }
        await cerrarPantallaCompleta();
    }

    // Notas pendientes: el botón muestra un contador y la ventana se abre sin errores
    if (await page.isVisible('#cpp-a1-pending-grades-btn')) {
        const antes = errores.length;
        const contador = (await page.textContent('#cpp-a1-pending-grades-btn .cpp-btn-pendientes-badge')).trim();
        ok(/^(\d+|✓)$/.test(contador), `El botón "Pendientes" muestra un contador (${contador})`);
        await page.click('#cpp-a1-pending-grades-btn');
        await page.waitForSelector('#cpp-pending-grades-container .cpp-pend-item, #cpp-pending-grades-container .cpp-pending-empty', { timeout: 20000 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(800);
        ok(errores.length === antes, 'La ventana de notas pendientes se abre y se cierra sin errores');
    }

    // Modal: abrir "Nueva clase" y cerrarlo con Escape
    await page.click('#cpp-a1-menu-btn-toggle');
    await page.waitForTimeout(400);
    await page.click('#cpp-btn-nueva-clase-sidebar');
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    const modalAbierto = await page.evaluate(() =>
        [...document.querySelectorAll('.cpp-modal')].some((m) => getComputedStyle(m).display !== 'none')
    );
    ok(!modalAbierto, 'Los modales se cierran con Escape');

    ok(errores.length === 0, `Sin errores de JavaScript en total${errores.length ? ': ' + errores.join(' | ') : ''}`);
    await browser.close();
    console.log(fallos ? `\n${fallos} comprobaciones fallidas.` : '\nTodo correcto.');
    process.exit(fallos ? 1 : 0);
})();
