import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actualizarVersion, archivosParaRefrescar, calcularVersion, fechaDeHoy, listarArchivos, numeroDeVersion } from "../scripts/version.js";
import { FECHA, NUMERO, VERSION } from "../docs/version.js";

const docs = new URL("../docs/", import.meta.url).pathname;
const MENSAJE = "Cambiaste algo en docs/ sin actualizar la versión de la app. Corré `npm run actualizar-version` y subí también docs/version.js y docs/version.json (así a los celulares les aparece el aviso de actualización).";

/** Copia docs/ a una carpeta temporal para probar cambios sin tocar los archivos reales. */
function conCopia(prueba) {
  const carpeta = mkdtempSync(join(tmpdir(), "copani-version-"));
  try {
    cpSync(docs, carpeta, { recursive: true });
    return prueba(carpeta);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
}

test("la versión guardada corresponde al contenido actual de docs/ (si falla: npm run actualizar-version)", () => {
  assert.equal(VERSION, calcularVersion(docs), MENSAJE);
  const publicada = JSON.parse(readFileSync(join(docs, "version.json"), "utf8"));
  assert.equal(publicada.version, VERSION, "version.json y version.js dicen lo mismo");
  assert.equal(publicada.numero, NUMERO);
  assert.equal(publicada.fecha, FECHA);
  assert.equal(NUMERO, numeroDeVersion(), "el número es el de package.json: si lo subiste, corré `npm run actualizar-version`");
  assert.deepEqual(publicada.archivos, archivosParaRefrescar(docs), MENSAJE);
  assert.match(publicada.fecha, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(VERSION, /^[0-9a-f]{12}$/);
});

test("la lista de archivos a refrescar incluye el código de la app y deja afuera imágenes y version.json", () => {
  const lista = archivosParaRefrescar(docs);
  for (const necesario of ["index.html", "app.js", "datos.js", "logica.js", "reporte.js", "xlsx.js", "actualizacion.js", "notificaciones.js", "sw.js", "version.js", "estilos.css", "firebase-config.js", "manifest.webmanifest"]) {
    assert.ok(lista.includes(necesario), `falta ${necesario}`);
  }
  assert.ok(!lista.some((a) => a.endsWith(".png")), "las imágenes no se vuelven a bajar");
  assert.ok(!lista.includes("version.json"), "version.json se consulta aparte, siempre sin caché");
  assert.ok(lista.every((a) => listarArchivos(docs).includes(a) || a === "version.js"), "todo lo que figura existe");
});

test("cualquier cambio en docs/ cambia la versión; los archivos de versión no cuentan", () => {
  conCopia((c) => {
    const base = calcularVersion(c);
    assert.equal(base, calcularVersion(docs), "una copia idéntica da lo mismo");

    writeFileSync(join(c, "version.json"), "{}");
    writeFileSync(join(c, "version.js"), "export const VERSION = 'x';");
    assert.equal(calcularVersion(c), base, "version.js y version.json no cuentan (si no, la versión nunca se estabilizaría)");

    writeFileSync(join(c, "app.js"), `${readFileSync(join(c, "app.js"), "utf8")}\n// cambio`);
    const cambiada = calcularVersion(c);
    assert.notEqual(cambiada, base, "cambió el contenido de un archivo");

    writeFileSync(join(c, "nuevo.js"), "export {};");
    assert.notEqual(calcularVersion(c), cambiada, "se agregó un archivo");
  });
});

test("los saltos de línea de Windows no cambian la versión (para que dé igual en cualquier computadora)", () => {
  conCopia((c) => {
    const base = calcularVersion(c);
    const ruta = join(c, "estilos.css");
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace(/\n/g, "\r\n"));
    assert.equal(calcularVersion(c), base);
  });
});

test("los archivos ocultos no cuentan", () => {
  conCopia((c) => {
    const base = calcularVersion(c);
    writeFileSync(join(c, ".DS_Store"), "basura de Mac");
    assert.equal(calcularVersion(c), base);
  });
});

test("actualizarVersion escribe version.js y version.json, y no cambia nada si ya estaba al día", () => {
  conCopia((c) => {
    writeFileSync(join(c, "app.js"), `${readFileSync(join(c, "app.js"), "utf8")}\n// cambio`);
    const a = actualizarVersion(c, { ahora: new Date("2026-12-02T15:00:00Z"), numero: "1.2.0" });
    assert.equal(a.cambio, true);
    assert.equal(a.version, calcularVersion(c));
    const json = JSON.parse(readFileSync(join(c, "version.json"), "utf8"));
    assert.deepEqual(json, { version: a.version, numero: "1.2.0", fecha: "2026-12-02", archivos: archivosParaRefrescar(c) });
    const js = readFileSync(join(c, "version.js"), "utf8");
    assert.match(js, new RegExp(`export const VERSION = "${a.version}";`));
    assert.match(js, /export const NUMERO = "1\.2\.0";/);
    assert.match(js, /export const FECHA = "2026-12-02";/);
    const antes = [readFileSync(join(c, "version.js"), "utf8"), readFileSync(join(c, "version.json"), "utf8")];

    // Otro día, pero sin cambios en docs/: nada se reescribe (ni siquiera la fecha)
    const b = actualizarVersion(c, { ahora: new Date("2026-12-09T15:00:00Z"), numero: "1.2.0" });
    assert.deepEqual(b, { version: a.version, numero: "1.2.0", cambio: false });
    assert.deepEqual([readFileSync(join(c, "version.js"), "utf8"), readFileSync(join(c, "version.json"), "utf8")], antes);

    // Si solo se sube el número (docs/ igual), la versión se vuelve a escribir con la fecha de ese día
    const n = actualizarVersion(c, { ahora: new Date("2026-12-10T15:00:00Z"), numero: "1.3.0" });
    assert.deepEqual(n, { version: a.version, numero: "1.3.0", cambio: true });
    assert.equal(JSON.parse(readFileSync(join(c, "version.json"), "utf8")).fecha, "2026-12-10");
  });
});

test("el número de versión tiene que ser x.y.z", () => {
  conCopia((c) => {
    for (const malo of ["1.2", "v1.2.0", "1.2.0-beta", "", "uno"]) {
      assert.throws(() => actualizarVersion(c, { numero: malo }), /tiene que ser como 1\.2\.0/, `"${malo}"`);
    }
  });
});

test("la fecha de la versión es la de Argentina (UTC-3), no la del servidor", () => {
  assert.equal(fechaDeHoy(new Date("2026-12-02T01:30:00Z")), "2026-12-01"); // 22:30 del 1/12 en Argentina
  assert.equal(fechaDeHoy(new Date("2026-12-02T03:00:00Z")), "2026-12-02");
});
