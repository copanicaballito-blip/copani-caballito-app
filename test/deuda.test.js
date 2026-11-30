import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aCentavos, esMonto, numeroConComa, formatoPesos, formatoPesosCentavos, parseMonto, totalPagos, saldoDe, pagadoDe,
  agregarPago, quitarPago, estadoEfectivo, gastosAPagar, totalesAPagar,
  sumarDias, esRemito, descripcionDeRemito, validarRemito, crearRemito, editarRemito, detalleRemito, remitosDe, resumenRemitos,
  pagosDeRemitos, ordenDePago, coincideRemito, validarPagoDeuda, repartirPago, validarDeuda, resumenDeuda,
  eventoDePago, validarGasto,
} from "../docs/logica.js";

// Los datos del reporte de ejemplo del dueño (30/11/2026): 5 remitos, 7 pagos, deuda cargada el 14/11.
const DEUDA = { monto: 37912714.47, fecha: "2026-11-14" };
let orden = 0;
function remito(id, nro, fecha, importe, pagos = []) {
  orden += 1;
  const base = { id, ...crearRemito({ nro, fecha, importe }, `2026-11-20T10:00:0${orden}Z`) };
  return pagos.reduce((g, p) => agregarPago(g, p), base);
}
function ejemplo() {
  orden = 0;
  return [
    remito("a", "189", "2026-11-02", 1077271.2, [
      { fecha: "2026-11-14", monto: 500000, forma: "efectivo", nota: "Entregado a Jesús en el local" },
      { fecha: "2026-11-15", monto: 577271.2, forma: "transferencia", nota: "Informado a Carolina 15/11" },
    ]),
    remito("b", "195", "2026-11-03", 404300, [
      { fecha: "2026-11-15", monto: 363870, forma: "transferencia", nota: "Informado a Carolina 15/11" },
      { fecha: "2026-11-16", monto: 40430, forma: "transferencia", nota: "Por diferencia del 10%" },
    ]),
    remito("c", "207", "2026-11-14", 98640, [{ fecha: "2026-11-28", monto: 98640, forma: "transferencia" }]),
    remito("d", "200", "2026-11-14", 941889.6, [{ fecha: "2026-11-28", monto: 941889.6, forma: "transferencia" }]),
    remito("e", "N/A", "2026-11-14", 282852, [{ fecha: "2026-11-28", monto: 282852, forma: "transferencia" }]),
  ];
}

test("centavos: se redondea y se compara sin errores de coma flotante", () => {
  assert.equal(aCentavos(0.1 + 0.2), 0.3);
  assert.equal(aCentavos(1077271.2 + 404300), 1481571.2);
  assert.ok(esMonto(0) && esMonto(1077271.2) && esMonto(15000));
  assert.ok(!esMonto(-1) && !esMonto(1.555) && !esMonto(NaN) && !esMonto("5") && !esMonto(Infinity) && !esMonto(null));
  const g = { monto: 0.3, pagos: [{ fecha: "2026-11-01", monto: 0.1 }, { fecha: "2026-11-02", monto: 0.2 }] };
  assert.equal(totalPagos(g), 0.3);
  assert.equal(saldoDe({ ...g, estado: "a_pagar" }), 0);
});

test("formato: los centavos se muestran solo si hay (formatoPesos) o siempre (formatoPesosCentavos)", () => {
  assert.equal(formatoPesos(1500), "$ 1.500");
  assert.equal(formatoPesos(1077271.2), "$ 1.077.271,20");
  assert.equal(formatoPesos(0.5), "$ 0,50");
  assert.equal(formatoPesos(-2500.75), "-$ 2.500,75");
  assert.equal(formatoPesosCentavos(37912714.47), "$ 37.912.714,47");
  assert.equal(formatoPesosCentavos(98640), "$ 98.640,00");
  assert.equal(formatoPesosCentavos(0), "$ 0,00");
  assert.equal(numeroConComa(1234.5), "1.234,50");
  assert.equal(parseMonto(numeroConComa(1077271.2)), 1077271.2, "lo que se muestra se puede volver a leer");
});

test("un gasto con centavos: saldo, pagos parciales y estado", () => {
  const g = { descripcion: "x", monto: 1077271.2, fechaPago: "2026-11-09", estado: "a_pagar", pagos: [] };
  assert.equal(validarGasto(g), null);
  const medio = agregarPago(g, { fecha: "2026-11-10", monto: 500000 });
  assert.equal(saldoDe(medio), 577271.2);
  assert.equal(medio.estado, "a_pagar");
  const completo = agregarPago(medio, { fecha: "2026-11-11", monto: 577271.2 });
  assert.equal(completo.estado, "pagado");
  assert.equal(saldoDe(completo), 0);
  assert.equal(pagadoDe(completo), 1077271.2);
  assert.equal(quitarPago(completo, 1).estado, "a_pagar");
  const e = eventoDePago(medio, { monto: 500000, saldo: saldoDe(medio), ahora: "2026-11-10T10:00:00Z" });
  assert.equal(e.saldo, 577271.2);
});

test("sumarDias pasa de mes y de año", () => {
  assert.equal(sumarDias("2026-11-02", 7), "2026-11-09");
  assert.equal(sumarDias("2026-11-28", 7), "2026-12-05");
  assert.equal(sumarDias("2026-12-28", 7), "2027-01-04");
  assert.equal(sumarDias("2028-02-25", 7), "2028-03-03");
});

test("cargar un remito crea el gasto: vence 7 días después, en A pagar, con su rubro", () => {
  const g = crearRemito({ nro: " 189 ", fecha: "2026-11-02", importe: 1077271.2 }, "2026-11-02T12:00:00Z");
  assert.deepEqual(g, {
    descripcion: "Remito 189 · Copani", monto: 1077271.2, fechaPago: "2026-11-09", estado: "a_pagar", rubro: "productos",
    pagos: [], remito: "189", fechaRemito: "2026-11-02", cargadoEn: "2026-11-02T12:00:00Z",
  });
  assert.equal(validarGasto(g), null, "lo que se guarda pasa la validación de un gasto");
  assert.ok(esRemito(g));
  assert.ok(!esRemito({ descripcion: "Luz" }));
  assert.ok(!esRemito({ remito: "1", recurrente: true }));
  assert.equal(crearRemito({ nro: "", fecha: "2026-11-02", importe: 5 }, "x").remito, "N/A", "sin número queda N/A");
  assert.equal(descripcionDeRemito("N/A"), "Remito N/A · Copani");
});

test("validarRemito: importe, fecha, número largo y número repetido", () => {
  const cargados = ejemplo();
  const ok = { nro: "300", fecha: "2026-11-30", importe: 1000 };
  assert.equal(validarRemito(ok, cargados), null);
  assert.match(validarRemito({ ...ok, importe: 0 }, cargados), /importe/);
  assert.match(validarRemito({ ...ok, importe: null }, cargados), /importe/);
  assert.match(validarRemito({ ...ok, importe: 10.555 }, cargados), /importe/);
  assert.match(validarRemito({ ...ok, fecha: "" }, cargados), /fecha/);
  assert.match(validarRemito({ ...ok, nro: "x".repeat(21) }, cargados), /muy largo/);
  assert.match(validarRemito({ ...ok, nro: "189" }, cargados), /Ya cargaste el remito 189/);
  assert.equal(validarRemito({ ...ok, nro: "189" }, cargados, "a"), null, "al editar el 189 no choca consigo mismo");
  assert.equal(validarRemito({ ...ok, nro: "N/A" }, cargados), null, "N/A puede repetirse");
  assert.equal(validarRemito({ ...ok, nro: "" }, cargados), null);
});

test("el reporte de ejemplo del dueño da los mismos totales", () => {
  const detalles = remitosDe(ejemplo());
  assert.deepEqual(detalles.map((d) => d.nro), ["189", "195", "207", "200", "N/A"], "por fecha del remito y, si es igual, por orden de carga");
  assert.ok(detalles.every((d) => d.estado === "pagado" && d.saldo === 0 && d.excedente === 0));
  const r = resumenRemitos(detalles);
  assert.deepEqual(r, { cantidad: 5, importe: 2804952.8, pago: 2804952.8, excedente: 0, saldo: 0, conSaldo: 0, pagos: 7 });
  const pagos = pagosDeRemitos(detalles);
  assert.equal(pagos.length, 7);
  assert.deepEqual(pagos.map((p) => p.nro), ["189", "189", "195", "195", "207", "200", "N/A"]);
  assert.equal(pagos[0].nota, "Entregado a Jesús en el local");
  assert.equal(aCentavos(pagos.reduce((s, p) => s + p.monto, 0)), 2804952.8);
  const deuda = resumenDeuda(DEUDA, detalles);
  assert.deepEqual(deuda, { cargada: 37912714.47, fecha: "2026-11-14", excedentes: 0, actual: 37912714.47 });
});

test("un remito sin pagos es Pendiente y vence a los 7 días; con los pagos completos pasa a Pagado", () => {
  const g = ejemplo()[0];
  const sinPagos = { ...g, pagos: [], estado: "a_pagar" };
  const d = detalleRemito(sinPagos);
  assert.equal(d.estado, "pendiente");
  assert.equal(d.saldo, 1077271.2);
  assert.equal(d.vence, "2026-11-09");
  assert.equal(estadoEfectivo(sinPagos, "2026-11-09"), "a_pagar");
  assert.equal(estadoEfectivo(sinPagos, "2026-11-10"), "vencido");
  const parcial = agregarPago(sinPagos, { fecha: "2026-11-14", monto: 500000 });
  assert.deepEqual(
    [detalleRemito(parcial).estado, detalleRemito(parcial).saldo, detalleRemito(parcial).pago],
    ["pendiente", 577271.2, 500000],
  );
});

test("un remito es un gasto más: entra en lo que hay que pagar hoy", () => {
  const sinPagos = { ...ejemplo()[2], pagos: [], estado: "a_pagar", fechaPago: "2026-11-21" };
  const t = totalesAPagar([sinPagos], "2026-11-30");
  assert.equal(t.total, 98640);
  assert.equal(gastosAPagar([sinPagos], "2026-11-21").length, 1);
});

test("EXCEDENTE: con un solo remito pendiente, lo que sobra del pago baja la deuda congelada", () => {
  const g = remito("x", "400", "2026-11-20", 100000, [{ fecha: "2026-11-21", monto: 60000 }]);
  const detalles = remitosDe([g]);
  const pago = { monto: 55000, fecha: "2026-11-22", forma: "transferencia", nota: "  de más  " };
  assert.equal(validarPagoDeuda(pago, detalles), null, "pagar más que el saldo se permite");
  const r = repartirPago(detalles, pago);
  assert.equal(r.partes.length, 1);
  assert.deepEqual([r.aplicado, r.excedente], [40000, 15000]);
  const p = r.partes[0];
  assert.deepEqual([p.aplicado, p.excedente, p.parte, p.saldoAntes, p.saldo], [40000, 15000, 55000, 40000, 0]);
  assert.equal(p.gasto.estado, "pagado");
  assert.deepEqual(p.gasto.pagos.at(-1), { fecha: "2026-11-22", monto: 55000, forma: "transferencia", nota: "de más" });
  const d = detalleRemito(p.gasto);
  assert.equal(d.pago, 115000);
  assert.equal(d.excedente, 15000);
  assert.deepEqual(d.pagos.map((x) => x.excedente), [0, 15000]);
  assert.equal(resumenDeuda(DEUDA, [d]).actual, aCentavos(37912714.47 - 15000));
  assert.equal(resumenDeuda(DEUDA, [d]).excedentes, 15000);
});

// Tres remitos que vencieron juntos (el 3 es el más nuevo): 100, 200 y 300 de saldo.
function tres() {
  orden = 0;
  return remitosDe([
    remito("a", "1", "2026-11-10", 100),
    remito("b", "2", "2026-11-10", 200),
    remito("c", "3", "2026-11-10", 300),
  ]);
}

test("REPARTO EN CASCADA: el pago cubre cada remito completo, del más antiguo al más reciente, y pasa al siguiente", () => {
  const detalles = tres();
  assert.deepEqual(ordenDePago(detalles).map((d) => d.nro), ["1", "2", "3"]);
  const r = repartirPago(detalles, { monto: 450, fecha: "2026-11-22", forma: "transferencia", nota: "Informado" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte, p.aplicado, p.excedente, p.saldo]), [["1", 100, 100, 0, 0], ["2", 200, 200, 0, 0], ["3", 150, 150, 0, 150]], "cubre el 1 y el 2 completos y 150 del 3");
  assert.deepEqual([r.aplicado, r.excedente], [450, 0]);
  assert.deepEqual(r.partes.map((p) => p.gasto.estado), ["pagado", "pagado", "a_pagar"]);
  assert.deepEqual(r.partes[2].gasto.pagos, [{ fecha: "2026-11-22", monto: 150, forma: "transferencia", nota: "Informado" }], "cada remito recibe su parte, con la misma forma y nota");
  assert.equal(aCentavos(r.partes.reduce((s, p) => s + p.parte, 0)), 450, "el total repartido es lo que se pagó");
  // un pago chico cubre solo el más antiguo
  assert.deepEqual(repartirPago(detalles, { monto: 60, fecha: "2026-11-22" }).partes.map((p) => [p.nro, p.parte, p.saldo]), [["1", 60, 40]]);
});

test("REPARTO: si el pago alcanza para todos, los más antiguos quedan saldados y el remanente baja la deuda, anotado en el remito más nuevo", () => {
  const detalles = tres();
  const r = repartirPago(detalles, { monto: 700, fecha: "2026-11-22" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte, p.aplicado, p.excedente]), [["1", 100, 100, 0], ["2", 200, 200, 0], ["3", 400, 300, 100]]);
  assert.deepEqual([r.aplicado, r.excedente], [600, 100], "se saldan los tres (600) y sobran 100");
  assert.ok(r.partes.every((p) => p.saldo === 0 && p.gasto.estado === "pagado"));
  const finales = remitosDe(r.partes.map((p) => p.gasto));
  assert.deepEqual(finales.map((d) => [d.nro, d.excedente]), [["1", 0], ["2", 0], ["3", 100]], "el remanente figura en el más nuevo");
  assert.equal(resumenRemitos(finales).excedente, 100);
  assert.equal(resumenDeuda({ monto: 1000, fecha: "2026-11-01" }, finales).actual, 900);
  // sin pagos de más, la deuda no cambia
  const justo = repartirPago(detalles, { monto: 600, fecha: "2026-11-22" });
  assert.equal(justo.excedente, 0);
  assert.equal(justo.partes.at(-1).parte, 300);
});

test("REPARTO: el remanente va al remito más nuevo aunque ese ya esté pagado (los pendientes más antiguos se saldan primero)", () => {
  orden = 0;
  const detalles = remitosDe([
    remito("a", "1", "2026-11-10", 100),
    remito("b", "2", "2026-11-11", 100, [{ fecha: "2026-11-12", monto: 100 }]),
    remito("c", "3", "2026-11-12", 100, [{ fecha: "2026-11-13", monto: 100 }]),
  ]);
  const r = repartirPago(detalles, { monto: 130, fecha: "2026-11-22" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte, p.aplicado, p.excedente]), [["1", 100, 100, 0], ["3", 30, 0, 30]], "el 1 (el único pendiente) se salda y los 30 de más figuran en el 3, el más nuevo");
  const finales = remitosDe(detalles.map((d) => r.partes.find((p) => p.id === d.id)?.gasto ?? d.gasto));
  assert.deepEqual(finales.map((d) => [d.nro, d.estado, d.excedente]), [["1", "pagado", 0], ["2", "pagado", 0], ["3", "pagado", 30]]);
});

test("REPARTO: hoy con todos los remitos pagados, un pago nuevo es todo excedente y figura en el remito más nuevo", () => {
  orden = 0;
  const todos = remitosDe([
    remito("x", "1", "2026-11-10", 100, [{ fecha: "2026-11-11", monto: 100 }]),
    remito("y", "2", "2026-11-12", 100, [{ fecha: "2026-11-13", monto: 100 }]),
  ]);
  assert.deepEqual(ordenDePago(todos), []);
  const r = repartirPago(todos, { monto: 50, fecha: "2026-11-22" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte, p.aplicado, p.excedente]), [["2", 50, 0, 50]]);
  assert.deepEqual([r.aplicado, r.excedente], [0, 50]);
  assert.equal(repartirPago(todos, { monto: 50, fecha: "2026-11-22" }, todos[0].id).partes[0].nro, "2", "'Empezar por' no cambia dónde figura el remanente");
});

test("REPARTO: con centavos no se pierde ni se inventa nada", () => {
  orden = 0;
  const detalles = remitosDe([remito("a", "1", "2026-11-10", 1077271.2), remito("b", "2", "2026-11-11", 404300), remito("c", "3", "2026-11-12", 98640)]);
  const r = repartirPago(detalles, { monto: 1200000.55, fecha: "2026-11-22" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte]), [["1", 1077271.2], ["2", 122729.35]], "primero el más antiguo completo y el resto al siguiente");
  assert.equal(aCentavos(r.partes.reduce((s, p) => s + p.parte, 0)), 1200000.55);
  assert.equal(r.partes[1].saldo, aCentavos(404300 - 122729.35));
});

test("REPARTO: 'Empezar por' arranca con el remito elegido y sigue con los demás del más antiguo al más reciente", () => {
  const detalles = tres();
  assert.deepEqual(ordenDePago(detalles, "c").map((d) => d.nro), ["3", "1", "2"]);
  const r = repartirPago(detalles, { monto: 350, fecha: "2026-11-22" }, "c");
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte]), [["3", 300], ["1", 50]]);
  // elegir uno que ya está pagado no cambia nada: va al más antiguo con saldo
  const pagados = remitosDe([{ ...tres()[0].gasto, estado: "pagado" }, tres()[1].gasto, tres()[2].gasto]);
  assert.deepEqual(ordenDePago(pagados, pagados[0].id).map((d) => d.nro), ["2", "3"]);
});

test("el reparto no toca los remitos marcados 'Pagado' a mano sin pagos cargados", () => {
  orden = 0;
  const aMano = { ...remito("x", "1", "2026-11-10", 100), estado: "pagado" };
  const detalles = remitosDe([aMano]);
  assert.match(validarPagoDeuda({ monto: 10, fecha: "2026-11-22" }, detalles), /Cargar deuda/);
  const conOtro = remitosDe([aMano, remito("y", "2", "2026-11-11", 100)]);
  assert.equal(validarPagoDeuda({ monto: 10, fecha: "2026-11-22" }, conOtro), null);
  assert.deepEqual(repartirPago(conOtro, { monto: 150, fecha: "2026-11-22" }).partes.map((p) => [p.nro, p.parte, p.excedente]), [["2", 150, 50]], "el sobrante va al más nuevo que no esté marcado a mano");
  // si el más nuevo está marcado a mano, el remanente va al más nuevo que no lo esté
  const nuevoAMano = remitosDe([remito("p", "1", "2026-11-10", 100), { ...remito("q", "2", "2026-11-11", 100), estado: "pagado" }]);
  assert.deepEqual(repartirPago(nuevoAMano, { monto: 130, fecha: "2026-11-22" }).partes.map((p) => [p.nro, p.parte, p.excedente]), [["1", 130, 30]]);
});

test("el excedente se asigna por fecha de pago, sin importar el orden en que se cargaron", () => {
  const g = remito("x", "400", "2026-11-20", 100, [
    { fecha: "2026-11-25", monto: 70 },
    { fecha: "2026-11-23", monto: 60 }, // se cargó después pero es más vieja: se aplica primero (faltan 40 y sobran 30 del de 25)
  ]);
  const d = detalleRemito(g);
  assert.deepEqual(d.pagos.map((p) => [p.fecha, p.excedente]), [["2026-11-23", 0], ["2026-11-25", 30]]);
  assert.equal(d.excedente, 30);
  assert.deepEqual(d.pagos.map((p) => p.indice), [1, 0], "cada pago conserva su lugar para poder quitarlo");
});

test("los excedentes de pagos ANTERIORES a la fecha de la deuda cargada no la modifican (ya estaban incluidos)", () => {
  const g = remito("x", "400", "2026-11-01", 100, [{ fecha: "2026-11-10", monto: 130 }]);
  const d = detalleRemito(g);
  assert.equal(d.excedente, 30);
  assert.equal(resumenDeuda({ monto: 1000, fecha: "2026-11-14" }, [d]).actual, 1000, "pago del 10/11, deuda del 14/11");
  assert.equal(resumenDeuda({ monto: 1000, fecha: "2026-11-10" }, [d]).actual, 970, "el mismo día cuenta");
  assert.equal(resumenDeuda({ monto: 1000, fecha: "2026-11-09" }, [d]).actual, 970);
  assert.deepEqual(resumenDeuda(null, [d]), { cargada: null, fecha: null, excedentes: 30, actual: null }, "sin deuda cargada");
  assert.equal(resumenDeuda({ monto: 20, fecha: "2026-11-01" }, [d]).actual, -10, "si se paga de más queda a favor");
});

test("validarPagoDeuda: monto, fecha, forma, nota y que haya remitos", () => {
  const detalles = remitosDe([remito("x", "400", "2026-11-20", 100)]);
  const ok = { monto: 50, fecha: "2026-11-21", forma: "efectivo", nota: "" };
  assert.equal(validarPagoDeuda(ok, detalles), null);
  assert.equal(validarPagoDeuda({ ...ok, monto: 500 }, detalles), null, "de más se permite");
  assert.match(validarPagoDeuda({ ...ok, monto: 0 }, detalles), /monto/);
  assert.match(validarPagoDeuda({ ...ok, monto: 1.234 }, detalles), /monto/);
  assert.match(validarPagoDeuda({ ...ok, monto: null }, detalles), /monto/);
  assert.match(validarPagoDeuda({ ...ok, fecha: "" }, detalles), /fecha/);
  assert.match(validarPagoDeuda({ ...ok, forma: "bitcoin" }, detalles), /cómo se pagó/);
  assert.match(validarPagoDeuda({ ...ok, nota: "x".repeat(121) }, detalles), /nota/);
  assert.match(validarPagoDeuda(ok, []), /Primero cargá un remito/);
});

test("un remito marcado Pagado a mano cuenta completo y aparece como 'Marcado como pagado' en el detalle de pagos", () => {
  const g = { ...remito("x", "400", "2026-11-20", 100, [{ fecha: "2026-11-21", monto: 30 }]), estado: "pagado" };
  const d = detalleRemito(g);
  assert.deepEqual([d.pago, d.manual, d.saldo, d.estado, d.excedente], [100, 70, 0, "pagado", 0]);
  const filas = pagosDeRemitos([d]);
  assert.deepEqual(filas.map((p) => [p.manual, p.monto]), [[true, 70], [false, 30]]);
  assert.equal(aCentavos(filas.reduce((s, p) => s + p.monto, 0)), d.pago);
  assert.equal(resumenRemitos([d]).pagos, 2);
});

test("editarRemito: recalcula el vencimiento solo si cambia la fecha y reacomoda el estado si cambia el importe", () => {
  const g = remito("x", "400", "2026-11-02", 100, [{ fecha: "2026-11-03", monto: 100 }]);
  assert.equal(g.estado, "pagado");
  const masGrande = editarRemito(g, { nro: "400", fecha: "2026-11-02", importe: 150 });
  assert.equal(masGrande.estado, "a_pagar", "ya no alcanza con lo pagado");
  assert.equal(saldoDe(masGrande), 50);
  const igual = editarRemito(masGrande, { nro: "400", fecha: "2026-11-02", importe: 100 });
  assert.equal(igual.estado, "pagado", "vuelve a alcanzar");
  const otraFecha = editarRemito(g, { nro: "401", fecha: "2026-11-10", importe: 100 });
  assert.equal(otraFecha.fechaPago, "2026-11-17");
  assert.equal(otraFecha.fechaRemito, "2026-11-10");
  assert.equal(otraFecha.descripcion, "Remito 401 · Copani");
  assert.equal(otraFecha.cargadoEn, g.cargadoEn);
  assert.deepEqual(otraFecha.pagos, g.pagos);
  // Vencimiento cambiado a mano en Gastos: si la fecha del remito no cambia, se respeta
  const aMano = { ...g, fechaPago: "2026-12-31" };
  assert.equal(editarRemito(aMano, { nro: "400", fecha: "2026-11-02", importe: 100 }).fechaPago, "2026-12-31");
  // Descripción cambiada a mano: no se pisa
  assert.equal(editarRemito({ ...g, descripcion: "Chocolates grandes" }, { nro: "999", fecha: "2026-11-02", importe: 100 }).descripcion, "Chocolates grandes");
  // Sin número queda N/A
  assert.equal(editarRemito(g, { nro: " ", fecha: "2026-11-02", importe: 100 }).remito, "N/A");
});

test("buscador de remitos: por número, fecha o importe (con o sin puntos)", () => {
  const [d189, , , d200] = remitosDe(ejemplo());
  assert.ok(coincideRemito(d189, ""));
  assert.ok(coincideRemito(d189, "189"));
  assert.ok(!coincideRemito(d189, "195"));
  assert.ok(coincideRemito(d189, "02/11"));
  assert.ok(coincideRemito(d189, "1.077.271"));
  assert.ok(coincideRemito(d189, "1077271,2"));
  assert.ok(coincideRemito(d200, "941.889,60"));
  assert.ok(coincideRemito(d200, "200 pagado"));
  assert.ok(!coincideRemito(d200, "200 pendiente"));
});

test("validarDeuda", () => {
  assert.equal(validarDeuda({ monto: 37912714.47, fecha: "2026-11-14" }), null);
  assert.equal(validarDeuda({ monto: 0, fecha: "2026-11-14" }), null);
  assert.match(validarDeuda({ monto: null, fecha: "2026-11-14" }), /monto/);
  assert.match(validarDeuda({ monto: -5, fecha: "2026-11-14" }), /monto/);
  assert.match(validarDeuda({ monto: 10, fecha: "2026-02-31" }), /fecha/);
});
