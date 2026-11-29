import { test } from "node:test";
import assert from "node:assert/strict";
import { INTERVALO_MS, actualizarAhora, consultarVersion, hayVersionNueva } from "../docs/actualizacion.js";

const BASE = "https://copanicaballito-blip.github.io/copani-caballito-app/";
const respuesta = (cuerpo, { ok = true, estado = 200 } = {}) => ({ ok, status: estado, json: async () => (typeof cuerpo === "function" ? cuerpo() : cuerpo) });

test("hay versión nueva solo si la publicada existe y es distinta de la cargada", () => {
  assert.equal(hayVersionNueva("aaa111", { version: "bbb222" }), true);
  assert.equal(hayVersionNueva("aaa111", { version: "aaa111" }), false);
  assert.equal(hayVersionNueva("aaa111", null), false); // no se pudo consultar
  assert.equal(hayVersionNueva("aaa111", { version: "" }), false);
  assert.equal(hayVersionNueva("aaa111", {}), false);
});

test("se revisa cada 10 minutos", () => {
  assert.equal(INTERVALO_MS, 600000);
});

test("consultarVersion: pide version.json saltando la caché y devuelve lo publicado", async () => {
  const pedidos = [];
  const fetchFn = async (url, opciones) => {
    pedidos.push({ url, opciones });
    return respuesta({ version: "abc123def456", numero: "1.2.0", fecha: "2026-12-01", archivos: ["app.js", "index.html"] });
  };
  const r = await consultarVersion({ fetchFn, base: `${BASE}index.html`, ahora: () => 1234 });
  assert.deepEqual(r, { version: "abc123def456", numero: "1.2.0", fecha: "2026-12-01", archivos: ["app.js", "index.html"] });
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].url, `${BASE}version.json?t=1234`, "relativo a la carpeta de la app, con un número distinto cada vez");
  assert.deepEqual(pedidos[0].opciones, { cache: "no-store" });
});

test("consultarVersion: ante cualquier problema devuelve null y no rompe", async () => {
  const caso = async (fetchFn) => consultarVersion({ fetchFn, base: BASE });
  assert.equal(await caso(async () => { throw new TypeError("Failed to fetch"); }), null, "sin conexión");
  assert.equal(await caso(async () => respuesta({}, { ok: false, estado: 404 })), null, "404");
  assert.equal(await caso(async () => respuesta(() => { throw new SyntaxError("no es JSON"); })), null, "JSON roto");
  assert.equal(await caso(async () => respuesta({ fecha: "2026-12-01" })), null, "sin versión");
  assert.equal(await caso(async () => respuesta({ version: 123456789 })), null, "versión que no es texto");
  assert.equal(await caso(async () => respuesta({ version: "<script>alert(1)</script>" })), null, "versión con caracteres raros");
  assert.equal(await caso(async () => null), null, "respuesta vacía");
});

test("consultarVersion: los datos opcionales mal formados se descartan sin invalidar la versión", async () => {
  const r = await consultarVersion({ fetchFn: async () => respuesta({ version: "abc123", numero: "uno", fecha: "ayer", archivos: "app.js" }), base: BASE });
  assert.deepEqual(r, { version: "abc123", numero: "", fecha: "", archivos: [] });
  const s = await consultarVersion({ fetchFn: async () => respuesta({ version: "abc123", archivos: ["app.js", 7, null, "logica.js"] }), base: BASE });
  assert.deepEqual(s.archivos, ["app.js", "logica.js"]);
});

test("actualizarAhora: baja cada archivo saltando la caché y recién después recarga", async () => {
  const orden = [];
  const fetchFn = async (url, opciones) => {
    orden.push(["fetch", url.replace(BASE, ""), opciones.cache]);
    return respuesta({});
  };
  const recargar = () => orden.push(["recargar"]);
  const r = await actualizarAhora({ archivos: ["index.html", "app.js", "logica.js", "app.js"], fetchFn, base: `${BASE}index.html`, recargar });
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(orden.filter((o) => o[0] === "fetch").map((o) => o[1]).sort(), ["app.js", "index.html", "logica.js"], "cada archivo una vez");
  assert.ok(orden.filter((o) => o[0] === "fetch").every((o) => o[2] === "reload"), "todos con cache: reload");
  assert.deepEqual(orden.at(-1), ["recargar"], "la recarga es lo último");
  assert.equal(orden.filter((o) => o[0] === "recargar").length, 1);
});

test("actualizarAhora: si un archivo no se puede bajar NO recarga (no se mezclan archivos nuevos y viejos)", async () => {
  let recargas = 0;
  const recargar = () => { recargas += 1; };
  const sinRed = async (url) => { if (url.endsWith("logica.js")) throw new TypeError("Failed to fetch"); return respuesta({}); };
  const r1 = await actualizarAhora({ archivos: ["app.js", "logica.js"], fetchFn: sinRed, base: BASE, recargar });
  assert.deepEqual(r1, { ok: false, motivo: "descarga", fallaron: 1 });
  const e404 = async (url) => (url.endsWith("app.js") ? respuesta({}, { ok: false, estado: 404 }) : respuesta({}));
  const r2 = await actualizarAhora({ archivos: ["app.js", "logica.js"], fetchFn: e404, base: BASE, recargar });
  assert.deepEqual(r2, { ok: false, motivo: "descarga", fallaron: 1 });
  assert.equal(recargas, 0);
});

test("actualizarAhora: solo baja archivos del mismo sitio y no hace nada si no hay lista", async () => {
  const pedidos = [];
  const fetchFn = async (url) => { pedidos.push(url); return respuesta({}); };
  let recargas = 0;
  const recargar = () => { recargas += 1; };
  const r = await actualizarAhora({
    archivos: ["app.js", "https://sitio-malo.example/virus.js", "//otro.example/x.js", "http://localhost:1/y.js"], fetchFn, base: BASE, recargar,
  });
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(pedidos, [`${BASE}app.js`], "lo de otros sitios se ignora");
  assert.equal(recargas, 1);

  for (const vacia of [[], undefined, ["https://sitio-malo.example/virus.js"]]) {
    const v = await actualizarAhora({ archivos: vacia, fetchFn, base: BASE, recargar });
    assert.deepEqual(v, { ok: false, motivo: "sin-archivos" });
  }
  assert.equal(recargas, 1, "sin archivos válidos no recarga");
});
