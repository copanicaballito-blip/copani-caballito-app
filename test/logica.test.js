import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hoyISO, estadoEfectivo, pagadoDe, saldoDe, agregarPago, quitarPago, totales, ordenar,
  textoVencimiento, formatoPesos, formatoFecha, parseMonto, validarGasto, validarPago, diasHasta,
  FORMAS_PAGO, etiquetaForma, mesDe, nombreMes, mesesDisponibles, gastosDelMes, totalesDelMes,
  RUBROS, etiquetaRubro, SIN_RUBRO, coincideBusqueda, coincideRubro, rubrosOrdenados,
  siguienteMes, diasDelMes, fechaDeMes, instanciaDe, expandirRecurrentes, crearSerie, aplicarEdicion,
  conOcurrencia, dejarDeRepetir, venceHoy, importeDeTarjeta,
} from "../docs/logica.js";

const HOY = "2026-12-10";
const gasto = (extra = {}) => ({
  descripcion: "Alquiler", monto: 10000, fechaPago: "2026-12-20", estado: "a_pagar", pagos: [], ...extra,
});

test("hoyISO usa la fecha local con ceros", () => {
  assert.equal(hoyISO(new Date(2026, 10, 6)), "2026-11-06");
});

test("formatoPesos y formatoFecha", () => {
  assert.equal(formatoPesos(0), "$ 0");
  assert.equal(formatoPesos(1500), "$ 1.500");
  assert.equal(formatoPesos(1234567), "$ 1.234.567");
  assert.equal(formatoFecha("2026-12-05"), "05/12/2026");
});

test("parseMonto acepta puntos, signo $ y coma; rechaza lo que no es número", () => {
  assert.equal(parseMonto("15000"), 15000);
  assert.equal(parseMonto("15.000"), 15000);
  assert.equal(parseMonto("$ 2.500"), 2500);
  assert.equal(parseMonto("1500,50"), 1500.5);
  assert.equal(parseMonto("1.077.271,20"), 1077271.2);
  assert.equal(parseMonto("10,555"), 10.56, "más de 2 decimales se redondea a centavos");
  assert.equal(parseMonto("37912714.47"), 37912714.47, "punto decimal (teclado en inglés): 1 o 2 cifras al final");
  assert.equal(parseMonto("100.5"), 100.5);
  assert.equal(parseMonto("1.500"), 1500, "pero 3 cifras después del punto son miles");
  assert.equal(parseMonto("1.500.000"), 1500000);
  assert.equal(parseMonto(""), null);
  assert.equal(parseMonto("abc"), null);
  assert.equal(parseMonto("-5"), null);
});

test("Vencido se calcula solo: no pagado y fecha anterior a hoy", () => {
  assert.equal(estadoEfectivo(gasto({ fechaPago: "2026-12-09" }), HOY), "vencido");
  assert.equal(estadoEfectivo(gasto({ fechaPago: "2026-12-09", estado: "estimado" }), HOY), "vencido");
  assert.equal(estadoEfectivo(gasto({ fechaPago: HOY }), HOY), "a_pagar"); // el día del vencimiento aún no está vencido
  assert.equal(estadoEfectivo(gasto({ fechaPago: "2026-12-09", estado: "pagado" }), HOY), "pagado");
  assert.equal(estadoEfectivo(gasto({ estado: "estimado" }), HOY), "estimado");
});

test("pagos parciales: total pagado y saldo", () => {
  let g = gasto();
  g = agregarPago(g, { fecha: HOY, monto: 3000 });
  g = agregarPago(g, { fecha: HOY, monto: 2000 });
  assert.equal(pagadoDe(g), 5000);
  assert.equal(saldoDe(g), 5000);
  assert.equal(g.estado, "a_pagar");
});

test("el último pago que completa el monto deja el gasto en Pagado", () => {
  let g = agregarPago(gasto(), { fecha: HOY, monto: 4000 });
  g = agregarPago(g, { fecha: HOY, monto: 6000 });
  assert.equal(g.estado, "pagado");
  assert.equal(saldoDe(g), 0);
  assert.equal(pagadoDe(g), 10000);
});

test("marcar Pagado sin pagos registrados cuenta el monto completo", () => {
  const g = gasto({ estado: "pagado" });
  assert.equal(pagadoDe(g), 10000);
  assert.equal(saldoDe(g), 0);
});

test("quitar el pago que había completado el gasto lo vuelve a A pagar", () => {
  let g = agregarPago(gasto(), { fecha: HOY, monto: 10000 });
  assert.equal(g.estado, "pagado");
  g = quitarPago(g, 0);
  assert.equal(g.estado, "a_pagar");
  assert.equal(saldoDe(g), 10000);
});

test("quitar un pago de un gasto marcado Pagado a mano no cambia su estado", () => {
  const g = gasto({ estado: "pagado", pagos: [{ fecha: HOY, monto: 2000 }] });
  assert.equal(quitarPago(g, 0).estado, "pagado");
});

test("totales generales", () => {
  const gastos = [
    gasto({ monto: 10000, fechaPago: "2026-12-01", pagos: [{ fecha: HOY, monto: 4000 }] }), // vencido, saldo 6000
    gasto({ monto: 5000, fechaPago: "2026-12-30" }), // a pagar, saldo 5000
    gasto({ monto: 8000, estado: "pagado" }), // pagado 8000
  ];
  assert.deepEqual(totales(gastos, HOY), { pagado: 12000, saldo: 11000, saldoVencido: 6000, cantidadVencidos: 1 });
});

test("orden: no pagados por fecha, pagados al final", () => {
  const a = gasto({ descripcion: "A", fechaPago: "2026-12-30" });
  const b = gasto({ descripcion: "B", fechaPago: "2026-12-12" });
  const c = gasto({ descripcion: "C", estado: "pagado", fechaPago: "2026-12-01" });
  const d = gasto({ descripcion: "D", estado: "pagado", fechaPago: "2026-12-05" });
  assert.deepEqual(ordenar([a, c, d, b]).map((g) => g.descripcion), ["B", "A", "D", "C"]);
});

test("vence hoy: solo lo que vence hoy y todavía no está pagado", () => {
  assert.equal(venceHoy(gasto({ fechaPago: HOY }), HOY), true);
  assert.equal(venceHoy(gasto({ fechaPago: HOY, estado: "estimado" }), HOY), true);
  assert.equal(venceHoy(gasto({ fechaPago: HOY, pagos: [{ fecha: HOY, monto: 1000 }] }), HOY), true); // con pago parcial sigue pendiente
  assert.equal(venceHoy(gasto({ fechaPago: HOY, estado: "pagado" }), HOY), false); // ya pagado: no se resalta
  assert.equal(venceHoy(gasto({ fechaPago: "2026-12-09" }), HOY), false); // ayer (vencido)
  assert.equal(venceHoy(gasto({ fechaPago: "2026-12-11" }), HOY), false); // mañana
  assert.equal(venceHoy(gasto({ fechaPago: "2026-11-10" }), HOY), false); // mismo día de otro mes
});

test("textos de vencimiento", () => {
  assert.equal(diasHasta("2026-12-13", HOY), 3);
  assert.equal(textoVencimiento(gasto({ fechaPago: "2026-12-13" }), HOY), "Vence en 3 días");
  assert.equal(textoVencimiento(gasto({ fechaPago: "2026-12-11" }), HOY), "Vence mañana");
  assert.equal(textoVencimiento(gasto({ fechaPago: HOY }), HOY), "Vence hoy");
  assert.equal(textoVencimiento(gasto({ fechaPago: "2026-12-09" }), HOY), "Venció ayer");
  assert.equal(textoVencimiento(gasto({ fechaPago: "2026-12-05" }), HOY), "Venció hace 5 días");
  assert.equal(textoVencimiento(gasto({ estado: "pagado" }), HOY), "");
});

test("validarGasto", () => {
  const ok = { descripcion: "Luz", monto: 100, fechaPago: "2026-12-01", estado: "estimado" };
  assert.equal(validarGasto(ok), null);
  assert.match(validarGasto({ ...ok, descripcion: "  " }), /descripción/);
  assert.match(validarGasto({ ...ok, monto: null }), /monto/);
  assert.equal(validarGasto({ ...ok, monto: 1.5 }), null, "los centavos son válidos");
  assert.match(validarGasto({ ...ok, monto: 1.555 }), /monto/);
  assert.match(validarGasto({ ...ok, monto: -1 }), /monto/);
  assert.match(validarGasto({ ...ok, fechaPago: "2026-02-31" }), /fecha/);
  assert.match(validarGasto({ ...ok, estado: "vencido" }), /estado/);
});

test("validarPago", () => {
  const g = gasto({ pagos: [{ fecha: HOY, monto: 4000 }] }); // saldo 6000
  assert.equal(validarPago(g, { fecha: HOY, monto: 6000 }), null);
  assert.match(validarPago(g, { fecha: HOY, monto: 6001 }), /supera el saldo/);
  assert.match(validarPago(g, { fecha: HOY, monto: 0 }), /monto/);
  assert.match(validarPago(g, { fecha: "x", monto: 10 }), /fecha/);
  assert.match(validarPago(gasto({ estado: "pagado" }), { fecha: HOY, monto: 10 }), /ya está pagado/);
});

// ---- Forma de pago -------------------------------------------------------------------------

test("forma de pago: las 5 opciones con sus nombres y validación", () => {
  assert.deepEqual(FORMAS_PAGO.map(etiquetaForma), [
    "Manual - MP", "Débito Automático - MP", "Manual - Galicia", "Débito Automático - Galicia", "Efectivo",
  ]);
  assert.equal(etiquetaForma(undefined), "Sin definir");
  const ok = { descripcion: "Luz", monto: 100, fechaPago: "2026-12-01", estado: "estimado" };
  assert.equal(validarGasto({ ...ok, formaPago: "efectivo" }), null);
  assert.equal(validarGasto({ ...ok, formaPago: "" }), null); // opcional
  assert.equal(validarGasto(ok), null);
  assert.match(validarGasto({ ...ok, formaPago: "cheque" }), /forma de pago/);
});

// ---- Rubros y búsqueda ---------------------------------------------------------------------

// ---- Gastos recurrentes --------------------------------------------------------------------

// Alquiler que arranca en octubre 2026 (hoy es 2026-12-10), día 10, "A pagar".
const serieBase = (extra = {}) => ({
  id: "s1",
  ...crearSerie({
    descripcion: "Alquiler", monto: 100000, fechaPago: "2026-10-10", estado: "a_pagar",
    rubro: "alquiler", formaPago: "manual_galicia", pagos: [],
  }),
  ...extra,
});
const datosEdicion = (extra = {}) => ({
  descripcion: "Alquiler", monto: 100000, fechaPago: "2026-12-10", rubro: "alquiler",
  formaPago: "manual_galicia", estado: "a_pagar", ...extra,
});

test("recurrente: días de cada mes y día 31 en meses cortos", () => {
  assert.equal(diasDelMes("2027-02"), 28);
  assert.equal(diasDelMes("2028-02"), 29);
  assert.equal(diasDelMes("2026-12"), 31);
  assert.equal(fechaDeMes("2027-02", 31), "2027-02-28");
  assert.equal(fechaDeMes("2026-11", 31), "2026-11-30");
  assert.equal(fechaDeMes("2026-11", 5), "2026-11-05");
  assert.equal(siguienteMes("2026-12"), "2027-01");
});

test("recurrente: se repite cada mes con los mismos datos, hasta el mes siguiente al actual", () => {
  const gastos = expandirRecurrentes([serieBase()], HOY);
  assert.deepEqual(gastos.map((g) => g.fechaPago), ["2026-10-10", "2026-11-10", "2026-12-10", "2027-01-10"]);
  for (const g of gastos) {
    assert.equal(g.descripcion, "Alquiler");
    assert.equal(g.monto, 100000);
    assert.equal(g.rubro, "alquiler");
    assert.equal(g.formaPago, "manual_galicia");
    assert.equal(g.estado, "a_pagar"); // cada mes nuevo arranca con el estado inicial de la plantilla
    assert.deepEqual(g.pagos, []);
    assert.equal(g.recurrente, true);
    assert.equal(g.serieId, "s1");
  }
  assert.equal(gastos[0].id, "s1~2026-10");
});

test("recurrente: una serie futura muestra su primer mes y `hasta` la corta", () => {
  const futura = serieBase(crearSerie({ descripcion: "Seguro", monto: 5, fechaPago: "2027-03-05", estado: "estimado", pagos: [] }));
  assert.deepEqual(expandirRecurrentes([futura], HOY).map((g) => g.mes), ["2027-03"]);
  assert.equal(instanciaDe(futura, "2027-03").estado, "estimado");
  const cortada = dejarDeRepetir(serieBase(), "2026-11");
  assert.deepEqual(expandirRecurrentes([cortada], HOY).map((g) => g.mes), ["2026-10", "2026-11"]);
});

test("recurrente: un gasto del día 31 cae el último día de los meses cortos", () => {
  const s = serieBase(crearSerie({ descripcion: "Cierre", monto: 1, fechaPago: "2026-12-31", estado: "estimado", pagos: [] }));
  assert.equal(instanciaDe(s, "2027-02").fechaPago, "2027-02-28");
  assert.equal(instanciaDe(s, "2027-03").fechaPago, "2027-03-31");
});

test("recurrente: editar un mes cambia ese mes y los siguientes, no los anteriores", () => {
  let s = serieBase();
  s = aplicarEdicion(s, "2026-12", datosEdicion({ descripcion: "Alquiler local", monto: 120000, fechaPago: "2026-12-15" }));
  assert.equal(instanciaDe(s, "2026-10").monto, 100000);
  assert.equal(instanciaDe(s, "2026-11").monto, 100000);
  assert.equal(instanciaDe(s, "2026-11").descripcion, "Alquiler");
  assert.equal(instanciaDe(s, "2026-12").monto, 120000);
  assert.equal(instanciaDe(s, "2027-01").monto, 120000);
  assert.equal(instanciaDe(s, "2027-01").descripcion, "Alquiler local");
  assert.equal(instanciaDe(s, "2027-01").fechaPago, "2027-01-15");
  // y así sucesivamente: una edición posterior sigue cambiando lo que viene
  s = aplicarEdicion(s, "2027-01", datosEdicion({ descripcion: "Alquiler local", monto: 130000, fechaPago: "2027-01-15" }));
  assert.equal(instanciaDe(s, "2026-12").monto, 120000);
  assert.equal(instanciaDe(s, "2027-01").monto, 130000);
  assert.equal(instanciaDe(s, "2027-06").monto, 130000);
});

test("recurrente: editar un mes anterior reemplaza los cambios que había más adelante", () => {
  let s = serieBase();
  s = aplicarEdicion(s, "2027-02", datosEdicion({ monto: 150000, fechaPago: "2027-02-10" }));
  assert.equal(instanciaDe(s, "2027-03").monto, 150000);
  s = aplicarEdicion(s, "2026-11", datosEdicion({ monto: 90000, fechaPago: "2026-11-10" }));
  assert.equal(instanciaDe(s, "2026-10").monto, 100000);
  assert.equal(instanciaDe(s, "2026-11").monto, 90000);
  assert.equal(instanciaDe(s, "2027-03").monto, 90000);
});

test("recurrente: el estado inicial de los meses siguientes se puede cambiar; 'Pagado' no es un estado inicial", () => {
  let s = serieBase();
  s = aplicarEdicion(s, "2026-12", datosEdicion({ estado: "estimado" }));
  assert.equal(instanciaDe(s, "2027-01").estado, "estimado");
  assert.equal(instanciaDe(s, "2026-12").estado, "estimado");
  s = aplicarEdicion(s, "2027-01", datosEdicion({ fechaPago: "2027-01-10", estado: "pagado" }));
  assert.equal(instanciaDe(s, "2027-01").estado, "pagado");
  assert.equal(instanciaDe(s, "2027-02").estado, "estimado"); // el mes siguiente no nace pagado
});

test("recurrente: el estado y los pagos parciales son de cada mes", () => {
  let s = serieBase();
  s = conOcurrencia(s, "2026-11", { estado: "a_pagar", pagos: [{ fecha: "2026-11-12", monto: 40000 }] });
  const nov = instanciaDe(s, "2026-11");
  const dic = instanciaDe(s, "2026-12");
  assert.equal(saldoDe(nov), 60000);
  assert.equal(pagadoDe(nov), 40000);
  assert.equal(saldoDe(dic), 100000);
  assert.deepEqual(dic.pagos, []);
  // completar el pago deja pagado solo ese mes
  s = conOcurrencia(s, "2026-11", agregarPago(nov, { fecha: "2026-11-20", monto: 60000 }));
  assert.equal(instanciaDe(s, "2026-11").estado, "pagado");
  assert.equal(instanciaDe(s, "2026-12").estado, "a_pagar");
});

test("recurrente: los meses ya pagados no cambian si se edita un mes anterior", () => {
  let s = serieBase();
  s = conOcurrencia(s, "2026-12", { estado: "pagado", pagos: [] }); // diciembre pagado a 100.000
  s = aplicarEdicion(s, "2026-11", datosEdicion({ monto: 90000, fechaPago: "2026-11-10" }));
  assert.equal(instanciaDe(s, "2026-11").monto, 90000);
  assert.equal(instanciaDe(s, "2026-12").monto, 100000); // lo pagado se conserva
  assert.equal(instanciaDe(s, "2026-12").estado, "pagado");
  assert.equal(instanciaDe(s, "2027-01").monto, 90000); // lo que falta pagar sí sigue el cambio
  // si diciembre vuelve a quedar impago, pasa a seguir la plantilla
  s = conOcurrencia(s, "2026-12", { estado: "a_pagar", pagos: [] });
  assert.equal(instanciaDe(s, "2026-12").monto, 90000);
});

test("recurrente: editar un mes ya pagado conserva lo nuevo aunque después se edite un mes anterior", () => {
  let s = serieBase();
  s = conOcurrencia(s, "2026-12", { estado: "pagado", pagos: [] });
  s = aplicarEdicion(s, "2026-12", datosEdicion({ monto: 111000, estado: "pagado" }));
  assert.equal(instanciaDe(s, "2026-12").monto, 111000);
  s = aplicarEdicion(s, "2026-11", datosEdicion({ monto: 90000, fechaPago: "2026-11-10" }));
  assert.equal(instanciaDe(s, "2026-12").monto, 111000);
});

test("recurrente: el impago de un mes pasa al siguiente en rojo, junto con el gasto nuevo de ese mes", () => {
  const s = conOcurrencia(serieBase(), "2026-10", { estado: "pagado", pagos: [] }); // octubre pagado
  const gastos = expandirRecurrentes([s], HOY);
  const diciembre = gastosDelMes(gastos, "2026-12", HOY).map((x) => [x.gasto.mes, x.arrastradoDe]);
  assert.deepEqual(diciembre, [["2026-11", "2026-11"], ["2026-12", null]]); // noviembre impago pasa; octubre pagado no
  assert.equal(estadoEfectivo(gastos[1], HOY), "vencido");
});

test("rubros: las 10 opciones con sus nombres y validación", () => {
  assert.deepEqual(RUBROS.map(etiquetaRubro), [
    "Productos", "Servicios", "Alquiler", "Compra insumos", "Tarjeta", "Gastos Bancarios", "Impuesto",
    "Socios", "Préstamos", "Empleados",
  ]);
  // Los gastos ya guardados con las claves de antes siguen teniendo rubro (solo cambió el nombre que se ve)
  assert.equal(etiquetaRubro("servicio"), "Servicios");
  assert.equal(etiquetaRubro("gasto_bancario"), "Gastos Bancarios");
  assert.equal(validarGasto({ descripcion: "Luz", monto: 1, fechaPago: "2026-12-01", estado: "estimado", rubro: "servicio" }), null);
  assert.equal(validarGasto({ descripcion: "Cuota", monto: 1, fechaPago: "2026-12-01", estado: "estimado", rubro: "prestamos" }), null);
  assert.ok(coincideBusqueda({ descripcion: "Cuota", monto: 1, rubro: "prestamos" }, "prestamos")); // sin tilde también
  assert.equal(etiquetaRubro(undefined), "Sin rubro");
  const ok = { descripcion: "Luz", monto: 100, fechaPago: "2026-12-01", estado: "estimado" };
  assert.equal(validarGasto({ ...ok, rubro: "impuesto" }), null);
  assert.equal(validarGasto({ ...ok, rubro: "" }), null); // opcional
  assert.equal(validarGasto(ok), null);
  assert.match(validarGasto({ ...ok, rubro: "otro" }), /rubro/);
});

test("rubrosOrdenados: orden alfabético por nombre, sin importar tildes", () => {
  const antes = [...RUBROS];
  assert.deepEqual(rubrosOrdenados().map(etiquetaRubro), [
    "Alquiler", "Compra insumos", "Empleados", "Gastos Bancarios", "Impuesto",
    "Préstamos", "Productos", "Servicios", "Socios", "Tarjeta",
  ]);
  assert.deepEqual([...rubrosOrdenados()].sort(), [...RUBROS].sort()); // son los mismos rubros, solo reordenados
  assert.deepEqual(RUBROS, antes); // no se modifica la lista original
});

test("filtro por rubro: todos, sin rubro o uno en particular", () => {
  const a = gasto({ rubro: "alquiler" });
  const s = gasto({});
  assert.ok(coincideRubro(a, "") && coincideRubro(s, ""));
  assert.ok(coincideRubro(a, "alquiler") && !coincideRubro(s, "alquiler"));
  assert.ok(coincideRubro(s, SIN_RUBRO) && !coincideRubro(a, SIN_RUBRO));
});

test("búsqueda: sin tildes ni mayúsculas, varias palabras, y por rubro, forma de pago o monto", () => {
  const g = gasto({ descripcion: "Alquiler Local Córdoba", monto: 450000, rubro: "gasto_bancario", formaPago: "debito_galicia" });
  assert.ok(coincideBusqueda(g, ""));
  assert.ok(coincideBusqueda(g, "   "));
  assert.ok(coincideBusqueda(g, "cordoba"));
  assert.ok(coincideBusqueda(g, "CÓRDOBA"));
  assert.ok(coincideBusqueda(g, "local alquiler")); // en cualquier orden
  assert.ok(coincideBusqueda(g, "bancario")); // por rubro
  assert.ok(coincideBusqueda(g, "debito")); // por forma de pago
  assert.ok(coincideBusqueda(g, "galicia"));
  assert.ok(coincideBusqueda(g, "450000")); // por monto
  assert.ok(coincideBusqueda(g, "450.000"));
  assert.ok(!coincideBusqueda(g, "luz"));
  assert.ok(!coincideBusqueda(g, "cordoba luz")); // todas las palabras deben estar
  assert.ok(coincideBusqueda(gasto({ descripcion: "X" }), "sin rubro")); // sin rubro también se puede buscar
});

// ---- Filtro por mes ------------------------------------------------------------------------

test("meses: clave y nombre", () => {
  assert.equal(mesDe("2026-12-20"), "2026-12");
  assert.equal(nombreMes("2026-12"), "Diciembre 2026");
  assert.equal(nombreMes("2027-01"), "Enero 2027");
});

test("mesesDisponibles: rango sin huecos, con el mes actual y el siguiente", () => {
  assert.deepEqual(mesesDisponibles([], HOY), ["2026-12", "2027-01"]);
  const gastos = [gasto({ fechaPago: "2026-10-05" }), gasto({ fechaPago: "2027-02-01" })];
  assert.deepEqual(mesesDisponibles(gastos, HOY), ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.ok(mesesDisponibles([], HOY, ["2026-09"]).includes("2026-09"));
});

test("gastosDelMes: lo que vence ese mes + lo impago de meses anteriores (arrastrado)", () => {
  const dic = gasto({ descripcion: "Dic", fechaPago: "2026-12-20" });
  const nov = gasto({ descripcion: "Nov", fechaPago: "2026-11-15" }); // impago -> vencido
  const novPago = gasto({ descripcion: "NovPago", fechaPago: "2026-11-10", estado: "pagado" });
  const ene = gasto({ descripcion: "Ene", fechaPago: "2027-01-05" });
  const todos = [dic, nov, novPago, ene];
  const resumen = (mes) => gastosDelMes(todos, mes, HOY).map((x) => [x.gasto.descripcion, x.arrastradoDe]);

  // Mes actual: lo propio + el impago de noviembre arrastrado; lo pagado no pasa
  assert.deepEqual(resumen("2026-12"), [["Nov", "2026-11"], ["Dic", null]]);
  // Mes pasado: solo lo que vencía entonces (impago primero)
  assert.deepEqual(resumen("2026-11"), [["Nov", null], ["NovPago", null]]);
  // Mes futuro: solo lo que vence en ese mes, sin arrastre
  assert.deepEqual(resumen("2027-01"), [["Ene", null]]);
});

test("un impago pasa mes a mes hasta el mes actual", () => {
  const oct = gasto({ descripcion: "Oct", fechaPago: "2026-10-03" });
  const en = (mes) => gastosDelMes([oct], mes, HOY).map((x) => x.arrastradoDe);
  assert.deepEqual(en("2026-10"), [null]);
  assert.deepEqual(en("2026-11"), ["2026-10"]);
  assert.deepEqual(en("2026-12"), ["2026-10"]);
  assert.deepEqual(en("2027-01"), []);
  // Todo lo arrastrado ya está vencido (se muestra en rojo)
  assert.equal(estadoEfectivo(oct, HOY), "vencido");
});

test("totalesDelMes: lo arrastrado suma su saldo, no lo que ya se pagó antes", () => {
  const nov = gasto({ monto: 10000, fechaPago: "2026-11-15", pagos: [{ fecha: "2026-11-20", monto: 4000 }] });
  const dic = gasto({ monto: 5000, fechaPago: "2026-12-20" });
  const dicPago = gasto({ monto: 8000, estado: "pagado", fechaPago: "2026-12-02" });
  const items = gastosDelMes([nov, dic, dicPago], "2026-12", HOY);
  assert.deepEqual(totalesDelMes(items, HOY), { pagado: 8000, saldo: 11000, saldoVencido: 6000, cantidadVencidos: 1 });
});

test("importeDeTarjeta: el número grande de la tarjeta es lo que falta pagar", () => {
  // sin pagos: el monto completo (es el saldo) y no hay nada que aclarar
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 100000 })), { importe: 100000, esSaldo: false });
  // con un pago parcial: el saldo
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 100000, pagos: [{ fecha: "2026-12-01", monto: 40000 }] })), { importe: 60000, esSaldo: true });
  // con varios pagos parciales y centavos
  assert.deepEqual(
    importeDeTarjeta(gasto({ monto: 1000.5, pagos: [{ fecha: "2026-12-01", monto: 300.25 }, { fecha: "2026-12-02", monto: 100 }] })),
    { importe: 600.25, esSaldo: true },
  );
  // pagado (completo por pagos o marcado a mano): no queda nada por pagar, se sigue viendo el monto
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 100000, estado: "pagado", pagos: [{ fecha: "2026-12-01", monto: 100000 }] })), { importe: 100000, esSaldo: false });
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 25982, estado: "pagado", pagos: [{ fecha: "2026-12-08", monto: 25982, manual: true }] })), { importe: 25982, esSaldo: false });
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 5000, estado: "pagado" })), { importe: 5000, esSaldo: false });
  // un gasto estimado con un parcial también muestra el saldo
  assert.deepEqual(importeDeTarjeta(gasto({ monto: 8000, estado: "estimado", pagos: [{ fecha: "2026-12-01", monto: 3000 }] })), { importe: 5000, esSaldo: true });
});

test("la lupa encuentra un gasto por el monto total y, con pagos parciales, también por el saldo que muestra la tarjeta", () => {
  const g = gasto({ monto: 100000, pagos: [{ fecha: "2026-12-01", monto: 40000 }] });
  assert.ok(coincideBusqueda(g, "100000"), "por el total");
  assert.ok(coincideBusqueda(g, "100.000"));
  assert.ok(coincideBusqueda(g, "60000"), "por el saldo");
  assert.ok(coincideBusqueda(g, "60.000"));
  assert.ok(!coincideBusqueda(g, "40000"), "lo pagado no es ni el total ni lo que se ve");
  const sinPagos = gasto({ monto: 25000 });
  assert.ok(coincideBusqueda(sinPagos, "25000") && !coincideBusqueda(sinPagos, "60000"));
});
