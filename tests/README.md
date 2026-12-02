# Pruebas del Cuaderno de profe

Ejecútalas **solo en un WordPress de pruebas o local** (por ejemplo, LocalWP), nunca en la web real.

## 1. Cálculo de notas y Resumen (PHP)

Crea un usuario temporal con clases, alumnos y notas, comprueba los resultados y lo borra todo al terminar.
El plugin tiene que estar activado en ese WordPress.

```bash
php tests/test-calculos.php /ruta/a/wordpress
```

Comprueba, entre otras cosas, que:
- las evaluaciones sin ninguna nota no cuentan en la nota final;
- los alumnos sin notas no aparecen como suspensos;
- la media simple, la ponderada por criterios, las notas vacías como 0 y el aprobado por gracia dan lo esperado;
- el Resumen devuelve las cifras correctas.

## 2. Prueba rápida en navegador

Necesita Node.js y Playwright (`npm i -D playwright && npx playwright install chromium`)
y al menos una clase creada (puedes usar «Crear clase de ejemplo»).

```bash
CPP_URL="http://localhost:8080/cuaderno/" CPP_USER=profe CPP_PASS=secreto node tests/e2e-smoke.js
```

Abre todas las pestañas, comprueba que no hay errores de JavaScript, que el Resumen se puede
desplazar hasta abajo y que los modales se cierran con Escape.
