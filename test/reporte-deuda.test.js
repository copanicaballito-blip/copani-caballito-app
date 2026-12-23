import { test } from "node:test";
import assert from "node:assert/strict";
import { agregarPago, crearRemito, remitosDe } from "../docs/logica.js";
import { A4, DocumentoPdf, anchoDeTexto, recortarTexto } from "../docs/pdf.js";
import { crearReporteDeudaPdf, fechaHoraEmision, nombreArchivoReporteDeuda } from "../docs/reporte-deuda.js";

const AHORA = new Date(2026, 10, 30, 16, 53); // 30/11/2026 16:53 (hora local)
const DEUDA = { monto: 37912714.47, fecha: "2026-11-14" };

let orden = 0;
function remito(id, nro, fecha, importe, pagos = []) {
  orden += 1;
  const g = { id, ...crearRemito({ nro, fecha, importe }, `2026-11-20T10:00:${String(orden % 60).padStart(2, "0")}Z`) };
  return pagos.reduce((acc, p) => agregarPago(acc, p), g);
}

function ejemplo() {
  orden = 0;
  return remitosDe([
    remito("a", "189", "2026-11-02", 1077271.2, [
      { fecha: "2026-11-14", monto: 500000, forma: "efectivo", nota: "Entregado a Jesús en el local" },
      { fecha: "2026-11-15", monto: 577271.2, forma: "transferencia", nota: "Informado a Carolina 15/11" },
    ]),
    remito("b", "195", "2026-11-03", 404300, [{ fecha: "2026-11-15", monto: 404300, forma: "transferencia" }]),
    remito("c", "207", "2026-11-14", 98640),
  ]);
}

// En el PDF los caracteres como — “ ” … van con su código de WinAnsi (0x80 a 0x9F); el resto coincide con Latin-1.
const WINANSI = { "—": "\u0097", "“": "\u0093", "”": "\u0094", "…": "\u0085" };
const wa = (texto) => texto.replace(/[—“”…]/g, (c) => WINANSI[c]);

/** Texto de cada instrucción "(...) Tj" del PDF (el contenido va sin comprimir). */
function textos(bytes) {
  const todo = Buffer.from(bytes).toString("latin1");
  return [...todo.matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map((m) => m[1].replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, "$1"));
}

/** Revisa la estructura: cada objeto está donde dice la tabla xref y startxref apunta a la tabla. */
function revisarEstructura(bytes) {
  const texto = Buffer.from(bytes).toString("latin1");
  assert.ok(texto.startsWith("%PDF-1.7"));
  assert.ok(texto.trimEnd().endsWith("%%EOF"));
  const inicio = Number(/startxref\n(\d+)\n%%EOF/.exec(texto)[1]);
  assert.ok(texto.slice(inicio).startsWith("xref\n0 "), "startxref apunta a la tabla xref");
  const [, total] = /^xref\n0 (\d+)\n/.exec(texto.slice(inicio));
  const filas = [...texto.slice(inicio).matchAll(/^(\d{10}) (\d{5}) ([nf]) $/gm)];
  assert.equal(filas.length, Number(total));
  filas.forEach((f, id) => {
    if (f[3] === "n") assert.ok(texto.slice(Number(f[1])).startsWith(`${id} 0 obj`), `el objeto ${id} está en su lugar`);
  });
  for (const m of texto.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
    const desde = m.index + m[0].length;
    assert.equal(texto.slice(desde + Number(m[1]), desde + Number(m[1]) + 10), "\nendstream", "el largo de cada flujo es el real");
  }
  return texto;
}

test("medidas de las letras (Helvetica): el ancho sale de las métricas oficiales", () => {
  assert.equal(anchoDeTexto("Hola", 10), 20.56);
  assert.ok(anchoDeTexto("Hola", 10, true) > anchoDeTexto("Hola", 10), "la negrita es más ancha");
  assert.equal(anchoDeTexto("", 12), 0);
  assert.equal(anchoDeTexto("á", 10), anchoDeTexto("a", 10), "una letra con tilde mide lo mismo que sin tilde");
  assert.equal(recortarTexto("corto", 100, 9), "corto");
  const largo = recortarTexto("Esto es una nota bastante más larga de lo que entra", 80, 9);
  assert.ok(largo.endsWith("…") && anchoDeTexto(largo, 9) <= 80);
});

test("el PDF mínimo tiene estructura válida, texto con tildes y paréntesis, y es idéntico si los datos son los mismos", () => {
  const armar = () => {
    const doc = new DocumentoPdf({ titulo: "Prueba", fecha: new Date(Date.UTC(2026, 10, 30, 12, 0, 0)) });
    const p = doc.nuevaPagina();
    p.rect(10, 10, 100, 40, { relleno: "#e62822", radio: 6 });
    p.linea(10, 60, 100, 60, { color: "#000000" });
    p.texto("Año (nuevo) \\ — “listo”", 20, 40, { negrita: true, color: "#ffffff" });
    return doc.bytes();
  };
  const a = armar();
  revisarEstructura(a);
  assert.deepEqual(textos(a), [wa("Año (nuevo) \\ — “listo”")]);
  assert.deepEqual(armar(), a, "mismos datos, mismo archivo");
  assert.equal(A4.ancho, 595.28);
});

test("el reporte de remitos trae lo mismo que el reporte de ejemplo: resumen, remitos, pagos y totales", () => {
  const bytes = crearReporteDeudaPdf({ deuda: DEUDA, detalles: ejemplo(), ahora: AHORA });
  const texto = revisarEstructura(bytes);
  assert.match(texto, /\/Type \/Page /);
  assert.ok(texto.includes("/Subtype /Image"), "lleva el logo");
  const t = textos(bytes);
  for (const esperado of [
    "Reporte de remitos", "Copani Caballito · Emitido el 30/11/2026 04:53 p. m.".replace("·", "·"),
    "DEUDA CON COPANI", "$ 37.912.714,47", "Cargada al 14/11/2026: $ 37.912.714,47",
    "BAJAS DE LA DEUDA", "$ 0,00", "SALDO PENDIENTE REMITOS", "98.640,00", "1 remito con saldo",
    "Remitos", "189", "195", "207", "02/11/2026", "1.077.271,20", "3 remitos", "Detalle de pagos", "Efectivo", "Transferencia",
    "Entregado a Jesús en el local".replace("ú", "ú"), "Informado a Carolina 15/11", "3 pagos", "Página 1 de 1",
  ]) {
    assert.ok(t.includes(esperado), `falta «${esperado}» en el PDF`);
  }
  assert.ok(t.includes("1.481.571,20"), "total de pagos: 500.000 + 577.271,20 + 404.300 = 1.481.571,20");
  assert.deepEqual(crearReporteDeudaPdf({ deuda: DEUDA, detalles: ejemplo(), ahora: AHORA }), bytes, "mismos datos, mismo archivo");
});

test("el reporte baja la deuda con lo que sobró de un pago y lo muestra aparte, sin ponerlo en el remito", () => {
  orden = 0;
  const g = remito("x", "400", "2026-11-20", 100000, [{ fecha: "2026-11-21", monto: 115000, forma: "transferencia", nota: "de más" }]);
  const t = textos(crearReporteDeudaPdf({ deuda: DEUDA, detalles: remitosDe([g]), ahora: AHORA }));
  assert.ok(t.includes("$ 37.897.714,47"), "la deuda baja el excedente (15.000)");
  assert.ok(t.includes("$ 15.000,00"), "bajas de la deuda");
  assert.ok(t.includes("100.000,00") && !t.includes("115.000,00"), "el remito y el detalle de pagos traen solo lo aplicado al remito (100.000)");
  assert.ok(!t.includes("Excedente"), "el remito ya no tiene columna de excedente");
  assert.ok(t.includes("Bajas de la deuda") && t.includes("1 baja") && t.includes("15.000,00"), "lo que sobró figura en su propia tabla");
  assert.ok(t.includes("de más · Parte de un pago de $ 115.000,00"), "y aclara de qué pago salió");
});

test("sin deuda cargada, sin remitos y sin pagos el reporte igual sale, con avisos", () => {
  const t = textos(crearReporteDeudaPdf({ deuda: null, detalles: [], ahora: AHORA }));
  assert.ok(t.includes(wa("—")));
  assert.ok(t.includes("Todavía no se cargó la deuda"));
  assert.ok(t.includes("Todavía no hay remitos cargados."));
  assert.ok(t.includes("Todavía no hay pagos cargados."));
  assert.ok(t.includes("0 remitos") && t.includes("0 pagos"));
});

test("con muchos remitos y pagos las tablas siguen en más páginas, con el encabezado repetido y 'Página n de N'", () => {
  orden = 0;
  const gastos = Array.from({ length: 45 }, (_, i) =>
    remito(`r${i}`, String(1000 + i), "2026-11-10", 1000 + i, [
      { fecha: "2026-11-12", monto: 500, forma: "transferencia", nota: `Nota ${i}` },
      { fecha: "2026-11-13", monto: 300, forma: "efectivo" },
    ]));
  const bytes = crearReporteDeudaPdf({ deuda: DEUDA, detalles: remitosDe(gastos), ahora: AHORA });
  const texto = revisarEstructura(bytes);
  const paginas = (texto.match(/\/Type \/Page /g) ?? []).length;
  assert.ok(paginas >= 3, `esperaba 3 páginas o más, salieron ${paginas}`);
  const t = textos(bytes);
  assert.equal(t.filter((x) => x === `Página ${paginas} de ${paginas}`).length, 1);
  assert.ok(t.includes(wa("Remitos (continuación)")) || t.includes(wa("Detalle de pagos (continuación)")));
  assert.equal(t.filter((x) => x === "Fecha de pago").length, t.filter((x) => x === "Nota").length, "el encabezado se repite completo");
  for (const i of [0, 22, 44]) assert.ok(t.includes(String(1000 + i)), `falta el remito ${1000 + i}`);
  assert.ok(t.includes("45 remitos") && t.includes("90 pagos"));
});

test("fecha de emisión y nombre del archivo", () => {
  assert.equal(fechaHoraEmision(new Date(2026, 10, 30, 16, 53)), "30/11/2026 04:53 p. m.");
  assert.equal(fechaHoraEmision(new Date(2026, 0, 5, 0, 7)), "05/01/2026 12:07 a. m.");
  assert.equal(fechaHoraEmision(new Date(2026, 0, 5, 12, 0)), "05/01/2026 12:00 p. m.");
  assert.equal(nombreArchivoReporteDeuda(new Date(2026, 10, 30, 16, 53)), "Reporte_remitos_Copani_30-11-2026.pdf");
});

test("el reporte muestra una devolución de mercadería sin sumarla como plata pagada, y lo imputado a la deuda", () => {
  orden = 0;
  const g = remito("y", "500", "2026-11-20", 300000, [{ fecha: "2026-11-21", monto: 100000, forma: "transferencia" }]);
  const dev = agregarPago(g, { fecha: "2026-11-22", monto: 435000, tipo: "devolucion", destino: "deuda", nota: "Devuelto" });
  const t = textos(crearReporteDeudaPdf({ deuda: DEUDA, detalles: remitosDe([dev]), ahora: AHORA }));
  assert.ok(t.includes("$ 37.477.714,47"), "la deuda baja 435.000");
  assert.ok(t.includes("Bajas de la deuda") && t.includes("Devolución") && t.includes("Devuelto"));
  assert.ok(t.includes("1 pago") && t.includes("1 baja"), "el pago a los remitos y la devolución a la deuda van en tablas distintas");
  assert.ok(t.includes("100.000,00") && t.includes("435.000,00"));
  assert.ok(!t.includes("535.000,00"), "la devolución no se suma al total pagado");
  assert.ok(t.includes("$ 200.000,00"), "el remito sigue con su saldo");
  assert.ok(!t.includes("Imputado a la deuda"), "ningún remito ni pago lleva la marca: la baja no es de un remito");
});

test("una devolución aplicada a los remitos figura en el detalle de pagos como Devolución y no suma en el total", () => {
  orden = 0;
  const g = remito("z", "600", "2026-11-20", 300000, []);
  const dev = agregarPago(g, { fecha: "2026-11-22", monto: 50000, tipo: "devolucion", nota: "Cajas rotas" });
  const t = textos(crearReporteDeudaPdf({ deuda: DEUDA, detalles: remitosDe([dev]), ahora: AHORA }));
  assert.ok(t.includes("Devolución") && t.includes("Cajas rotas"));
  assert.ok(t.includes("0 pagos y 1 devolución"));
  assert.ok(!t.includes("Bajas de la deuda"), "sin bajas, no hay tabla de bajas");
});
