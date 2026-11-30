import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aCentavos, esMonto, numeroConComa, formatoPesos, formatoPesosCentavos, parseMonto, totalPagos, saldoDe, pagadoDe,
  agregarPago, quitarPago, estadoEfectivo, gastosAPagar, totalesAPagar,
  sumarDias, esRemito, descripcionDeRemito, validarRemito, crearRemito, editarRemito, detalleRemito, remitosDe, resumenRemitos,
  pagosDeRemitos, remitoParaPagar, coincideRemito, validarPagoRemito, pagoDeRemito, validarDeuda, resumenDeuda,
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

test("EXCEDENTE: lo que sobra de un pago sobre el remito baja la deuda congelada", () => {
  const g = remito("x", "400", "2026-11-20", 100000, [{ fecha: "2026-11-21", monto: 60000 }]);
  const v = validarPagoRemito(g, { monto: 55000, fecha: "2026-11-22" });
  assert.equal(v, null, "pagar más que el saldo se permite en un remito");
  const r = pagoDeRemito(g, { monto: 55000, fecha: "2026-11-22", forma: "transferencia", nota: "  de más  " });
  assert.equal(r.aplicado, 40000);
  assert.equal(r.excedente, 15000);
  assert.equal(r.saldo, 0);
  assert.equal(r.gasto.estado, "pagado");
  assert.deepEqual(r.gasto.pagos.at(-1), { fecha: "2026-11-22", monto: 55000, forma: "transferencia", nota: "de más" });
  const d = detalleRemito(r.gasto);
  assert.equal(d.pago, 115000);
  assert.equal(d.excedente, 15000);
  assert.deepEqual(d.pagos.map((p) => p.excedente), [0, 15000]);
  assert.equal(resumenDeuda(DEUDA, [d]).actual, aCentavos(37912714.47 - 15000));
  assert.equal(resumenDeuda(DEUDA, [d]).excedentes, 15000);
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

test("remitoParaPagar: el más reciente con saldo; si todos están pagados, el más reciente", () => {
  orden = 0;
  const viejo = remito("v", "1", "2026-11-01", 100);
  const medio = remito("m", "2", "2026-11-10", 100, [{ fecha: "2026-11-11", monto: 100 }]);
  const nuevo = remito("n", "3", "2026-11-20", 100);
  const mismoDia = remito("o", "4", "2026-11-20", 100); // cargado después que el 3
  assert.equal(remitoParaPagar(remitosDe([viejo, medio, nuevo, mismoDia])).nro, "4");
  assert.equal(remitoParaPagar(remitosDe([viejo, medio, { ...nuevo, estado: "pagado" }, { ...mismoDia, estado: "pagado" }])).nro, "1");
  assert.equal(remitoParaPagar(remitosDe([{ ...viejo, estado: "pagado" }, { ...medio }])).nro, "2");
  assert.equal(remitoParaPagar([]), null);
});

test("validarPagoRemito: monto, fecha, forma, nota y remitos marcados Pagado a mano", () => {
  const g = remito("x", "400", "2026-11-20", 100);
  const ok = { monto: 50, fecha: "2026-11-21", forma: "efectivo", nota: "" };
  assert.equal(validarPagoRemito(g, ok), null);
  assert.equal(validarPagoRemito(g, { ...ok, monto: 500 }), null);
  assert.match(validarPagoRemito(g, { ...ok, monto: 0 }), /monto/);
  assert.match(validarPagoRemito(g, { ...ok, monto: 1.234 }), /monto/);
  assert.match(validarPagoRemito(g, { ...ok, fecha: "" }), /fecha/);
  assert.match(validarPagoRemito(g, { ...ok, forma: "bitcoin" }), /cómo se pagó/);
  assert.match(validarPagoRemito(g, { ...ok, nota: "x".repeat(121) }), /nota/);
  const aMano = { ...g, estado: "pagado" };
  assert.match(validarPagoRemito(aMano, ok), /marcado como Pagado/);
  const completo = remito("y", "401", "2026-11-20", 100, [{ fecha: "2026-11-21", monto: 100 }]);
  assert.equal(validarPagoRemito(completo, ok), null, "uno pagado con pagos cargados admite más pagos: todo es excedente");
  const r = pagoDeRemito(completo, ok);
  assert.deepEqual([r.aplicado, r.excedente, r.saldo], [0, 50, 0]);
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
