import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agregarPago, crearRemito, detalleRemito, remitosDe, repartirPago, resumenDeuda, resumenRemitos, validarPagoDeuda, totalPagos, saldoDe,
  esPagoEnEfectivo, pagosEnEfectivo, resumenEfectivo, formaDelPago, filasDePagos, totalesDePagos, pagosDeRemitos, agruparRemitos, eventoDePago,
  claveDePagoRemito, pagoDeRemitos, remitosSinPago, eliminarPagoDeRemitos, editarPagoDeRemitos, bajasDeLaDeuda, eliminarRemitoConservandoBajas,
  TIPOS_PAGO_DEUDA, DESTINOS_PAGO_DEUDA, ETIQUETAS_TIPO_PAGO, ETIQUETAS_DESTINO_PAGO,
} from "../docs/logica.js";

// El caso real (22/12/2026): tres remitos pendientes que vencen el 31/12 y una devolución de $ 435.000 que se cargó como un pago
// y se repartió entre los remitos, cuando tenía que bajar la deuda y dejar los remitos pendientes.
const DEUDA = { monto: 1000000, fecha: "2026-12-01" };
let orden = 0;
const remito = (id, nro, fecha, importe, vence = "2026-12-31") => {
  orden += 1;
  return { id, ...crearRemito({ nro, fecha, importe, vence }, `2026-12-10T10:00:0${orden}Z`) };
};
const remitos = () => {
  orden = 0;
  return [remito("a", "301", "2026-12-10", 300000), remito("b", "302", "2026-12-11", 400000), remito("c", "303", "2026-12-12", 200000)];
};
/** Aplica lo que devuelve repartirPago o editarPagoDeRemitos a la lista (como lo guardaría la base). */
const guardar = (lista, cambiados) => lista.map((g) => cambiados.find((c) => c.id === g.id) ?? g);
const saldoTotal = (lista) => resumenRemitos(remitosDe(lista)).saldo;

test("las listas de tipos e imputaciones tienen su etiqueta", () => {
  assert.deepEqual(TIPOS_PAGO_DEUDA, ["pago", "devolucion"]);
  assert.deepEqual(DESTINOS_PAGO_DEUDA, ["remitos", "deuda"]);
  for (const k of TIPOS_PAGO_DEUDA) assert.ok(ETIQUETAS_TIPO_PAGO[k]);
  for (const k of DESTINOS_PAGO_DEUDA) assert.ok(ETIQUETAS_DESTINO_PAGO[k]);
  assert.equal(ETIQUETAS_TIPO_PAGO.devolucion, "Devolución de mercadería");
});

test("validarPagoDeuda: acepta tipo e imputación de las listas y rechaza otros; sin ellos vale como antes (pago a los remitos)", () => {
  const d = remitosDe(remitos());
  const base = { monto: 1000, fecha: "2026-12-21" };
  assert.equal(validarPagoDeuda(base, d), null);
  assert.equal(validarPagoDeuda({ ...base, tipo: "devolucion", destino: "deuda" }, d), null);
  assert.equal(validarPagoDeuda({ ...base, tipo: "pago", destino: "remitos" }, d), null);
  assert.match(validarPagoDeuda({ ...base, tipo: "regalo" }, d), /pago o una devolución/);
  assert.match(validarPagoDeuda({ ...base, destino: "otro" }, d), /remitos o a la deuda/);
  assert.match(validarPagoDeuda({ ...base, tipo: "devolucion", destino: "deuda", monto: 0 }, d), /monto/);
});

test("imputar a la deuda: los remitos quedan como están y todo el monto baja la deuda (anotado en el remito más nuevo)", () => {
  const lista = remitos();
  const saldoAntes = saldoTotal(lista);
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "p1" });
  assert.equal(r.partes.length, 1, "una sola parte, en un solo remito");
  assert.equal(r.partes[0].nro, "303", "el remito más nuevo");
  assert.deepEqual([r.aplicado, r.excedente], [0, 435000]);
  assert.deepEqual(r.partes[0].gasto.pagos, [{ fecha: "2026-12-21", monto: 435000, pagoId: "p1", tipo: "devolucion", destino: "deuda" }], "sin forma de pago");
  const despues = guardar(lista, r.partes.map((p) => p.gasto));
  assert.equal(saldoTotal(despues), saldoAntes, "los remitos siguen debiendo lo mismo");
  assert.deepEqual(remitosDe(despues).map((d) => [d.nro, d.saldo, d.estado, d.pago, d.excedente]), [
    ["301", 300000, "pendiente", 0, 0], ["302", 400000, "pendiente", 0, 0], ["303", 200000, "pendiente", 0, 435000],
  ]);
  assert.equal(despues[2].estado, "a_pagar", "el remito no pasa a Pagado");
  assert.equal(totalPagos(despues[2]), 0, "lo imputado a la deuda no es un pago del remito");
  assert.equal(saldoDe(despues[2]), 200000);
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, 565000, "la deuda baja 435.000");
});

test("imputar a la deuda también aunque el remito más nuevo esté pagado: no se toca su estado", () => {
  orden = 0;
  const lista = [remito("a", "1", "2026-12-10", 1000), agregarPago(remito("b", "2", "2026-12-11", 500), { fecha: "2026-12-11", monto: 500, forma: "efectivo" })];
  assert.equal(lista[1].estado, "pagado");
  const r = repartirPago(remitosDe(lista), { monto: 300, fecha: "2026-12-21", destino: "deuda" });
  const despues = guardar(lista, r.partes.map((p) => p.gasto));
  assert.equal(despues[1].estado, "pagado");
  assert.equal(detalleRemito(despues[1]).saldo, 0);
  assert.equal(saldoDe(despues[0]), 1000);
  assert.equal(resumenDeuda({ monto: 10000, fecha: "2026-12-01" }, remitosDe(despues)).actual, 9700);
});

test("una devolución imputada a los remitos se reparte como un pago (sin forma) y lo que sobra baja la deuda", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", forma: "efectivo", fuente: "mp", pagoId: "p2" });
  assert.deepEqual(r.partes.map((p) => [p.nro, p.parte]), [["301", 300000], ["302", 135000]], "del más antiguo al más nuevo");
  for (const p of r.partes) {
    const ultimo = p.gasto.pagos.at(-1);
    assert.equal(ultimo.tipo, "devolucion");
    assert.ok(!("forma" in ultimo) && !("fuente" in ultimo), "una devolución no lleva forma de pago ni lugar");
    assert.ok(!("destino" in ultimo));
  }
  const grande = repartirPago(remitosDe(lista), { monto: 1000000, fecha: "2026-12-21", tipo: "devolucion", destino: "remitos" });
  assert.equal(grande.excedente, 100000, "pasa de los 900.000 de los remitos: 100.000 bajan la deuda");
});

test("un pago (no devolución) imputado a la deuda lleva su forma de pago", () => {
  const r = repartirPago(remitosDe(remitos()), { monto: 50000, fecha: "2026-12-21", forma: "transferencia", destino: "deuda", nota: "Adelanto" });
  assert.deepEqual(r.partes[0].gasto.pagos.at(-1), { fecha: "2026-12-21", monto: 50000, forma: "transferencia", destino: "deuda", nota: "Adelanto" });
});

test("una devolución no mueve plata: no cuenta como efectivo aunque tenga la forma Efectivo", () => {
  assert.equal(esPagoEnEfectivo({ forma: "efectivo" }, {}), true);
  assert.equal(esPagoEnEfectivo({ forma: "efectivo", tipo: "devolucion" }, {}), false);
  assert.equal(esPagoEnEfectivo({ tipo: "devolucion" }, { formaPago: "efectivo" }), false);
  const lista = remitos();
  const dev = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d" });
  const pago = repartirPago(remitosDe(lista), { monto: 100000, fecha: "2026-12-21", forma: "efectivo", destino: "deuda", pagoId: "e" });
  const todo = guardar(lista, [...dev.partes, ...pago.partes].map((p) => p.gasto));
  // (los dos se anotaron sobre el mismo remito: los juntamos a mano para el ejemplo)
  const juntos = [{ ...todo[2], pagos: [...dev.partes[0].gasto.pagos, ...pago.partes[0].gasto.pagos] }];
  const en = pagosEnEfectivo(juntos);
  assert.deepEqual(en.map((f) => f.monto), [100000], "solo el pago en efectivo");
  assert.equal(resumenEfectivo([], juntos).saldo, 1000000 - 100000);
  assert.equal(formaDelPago({ tipo: "devolucion" }, { formaPago: "efectivo" }), "Devolución de mercadería");
});

test("el detalle de pagos: una devolución figura con su tipo, no suma en 'Total pagado' y baja la deuda", () => {
  const lista = remitos();
  const dev = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d" });
  const pago = repartirPago(remitosDe(guardar(lista, dev.partes.map((p) => p.gasto))), { monto: 50000, fecha: "2026-12-20", forma: "transferencia", pagoId: "t" });
  const despues = guardar(guardar(lista, dev.partes.map((p) => p.gasto)), pago.partes.map((p) => p.gasto));
  const filas = filasDePagos(despues, { soloRemitos: true });
  assert.deepEqual(filas.map((f) => [f.fecha, f.monto, f.forma, f.devolucion, f.aDeuda, f.efectivo, f.editable]), [
    ["2026-12-21", 435000, "Devolución de mercadería", true, 435000, false, true],
    ["2026-12-20", 50000, "Transferencia", false, 0, false, true],
  ]);
  assert.deepEqual(filas[0].destinos, [], "no se aplicó a ningún remito: todo fue a la deuda");
  assert.equal(filas[0].clave, "id:d");
  assert.deepEqual(totalesDePagos(filas), { cantidad: 1, total: 50000, aDeuda: 435000, devoluciones: 1, totalDevoluciones: 435000 });
  const rep = pagosDeRemitos(remitosDe(despues));
  assert.deepEqual(rep.map((p) => [p.tipo, p.monto]), [["pago", 50000]], "el reporte de pagos trae solo lo aplicado a remitos: lo que bajó la deuda no es de ningún remito");
});

test("remitos unificados en Gastos: lo imputado a la deuda no cambia el gasto del día ni lo pagado", () => {
  const lista = remitos();
  const antes = agruparRemitos(lista);
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda" });
  const despues = agruparRemitos(guardar(lista, r.partes.map((p) => p.gasto)));
  assert.deepEqual(despues.map((g) => [g.descripcion, g.monto, g.estado, g.pagos.length]), antes.map((g) => [g.descripcion, g.monto, g.estado, g.pagos.length]));
});

test("una devolución no avisa como pago: el evento de pago es solo de pagos (lo decide la app); el saldo no cambia", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda" });
  const p = r.partes[0];
  assert.equal(p.saldo, p.saldoAntes, "el remito no cambia de saldo");
  assert.equal(eventoDePago(p.antes, { monto: p.parte, saldo: p.saldo, saldoAntes: p.saldoAntes, ahora: "x" }).tipo, "pago", "(un pago de más no es 'saldada')");
});

// ---- Corregir el error: editar y eliminar un pago repartido ------------------------------------

/** Lo que pasó: la devolución de 435.000 se cargó como un pago normal y se repartió entre los remitos. */
function conElErrorCometido() {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", forma: "transferencia", pagoId: "x1" });
  return { original: lista, mal: guardar(lista, r.partes.map((p) => p.gasto)) };
}

test("el error real: tal como se cargó, los remitos quedaron pagados (301) y con saldo menor (302)", () => {
  const { original, mal } = conElErrorCometido();
  assert.equal(saldoTotal(mal), saldoTotal(original) - 435000);
  assert.deepEqual(mal.map((g) => g.estado), ["pagado", "a_pagar", "a_pagar"]);
  assert.equal(resumenDeuda(DEUDA, remitosDe(mal)).actual, 1000000);
});

test("pagoDeRemitos junta las partes del pago: monto total, tipo, imputación y datos", () => {
  const { mal } = conElErrorCometido();
  const p = pagoDeRemitos(mal, "id:x1");
  assert.deepEqual(p, { clave: "id:x1", pagoId: "x1", fecha: "2026-12-21", monto: 435000, tipo: "pago", destino: "remitos", forma: "transferencia", fuente: "", nota: "", remitos: ["301", "302"], juntados: false });
  assert.equal(pagoDeRemitos(mal, "id:no-existe"), null);
});

test("EDITAR el error: pasa a devolución imputada a la deuda; los remitos vuelven a estar pendientes y la deuda baja", () => {
  const { original, mal } = conElErrorCometido();
  const r = editarPagoDeRemitos(mal, "id:x1", { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", forma: "transferencia", nota: "Devolución de mercadería" });
  assert.equal(r.error, null);
  const despues = guardar(mal, r.gastos);
  assert.deepEqual(despues.map((g) => g.estado), ["a_pagar", "a_pagar", "a_pagar"], "el remito 301 vuelve a A pagar");
  assert.equal(saldoTotal(despues), saldoTotal(original), "los remitos deben lo mismo que antes del pago");
  assert.deepEqual(remitosDe(despues).map((d) => [d.nro, d.saldo]), [["301", 300000], ["302", 400000], ["303", 200000]]);
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, 565000);
  const parte = despues[2].pagos.at(-1);
  assert.deepEqual(parte, { fecha: "2026-12-21", monto: 435000, pagoId: "x1", tipo: "devolucion", destino: "deuda", nota: "Devolución de mercadería" }, "conserva el identificador y no deja forma de pago");
  assert.deepEqual(despues[0].pagos, [], "se sacó la parte del remito 301");
  assert.deepEqual(despues[1].pagos, [], "y la del remito 302");
  assert.equal(filasDePagos(despues, { soloRemitos: true }).length, 1, "sigue siendo un solo pago");
  assert.deepEqual(r.anterior.remitos, ["301", "302"]);
  assert.deepEqual(r.reparto.partes.map((p) => p.nro), ["303"]);
});

test("editar solo guarda lo que cambia: los remitos que no tenían partes del pago ni reciben nada no se tocan", () => {
  const { mal } = conElErrorCometido();
  const r = editarPagoDeRemitos(mal, "id:x1", { monto: 300000, fecha: "2026-12-21", tipo: "pago", destino: "remitos", forma: "transferencia" });
  assert.equal(r.error, null);
  assert.deepEqual(r.gastos.map((g) => g.id).sort(), ["a", "b"], "el 303 no se toca");
  const despues = guardar(mal, r.gastos);
  assert.deepEqual(despues.map((g) => g.estado), ["pagado", "a_pagar", "a_pagar"]);
  assert.equal(saldoTotal(despues), 900000 - 300000);
});

test("editar el monto, la fecha, la forma o la imputación vuelve a repartir sobre los remitos sin ese pago", () => {
  const { mal } = conElErrorCometido();
  // más plata: 950.000 cubre los 900.000 de los remitos y 50.000 bajan la deuda
  const r = editarPagoDeRemitos(mal, "id:x1", { monto: 950000, fecha: "2026-12-22", tipo: "pago", destino: "remitos", forma: "efectivo" });
  assert.equal(r.error, null);
  assert.equal(r.reparto.excedente, 50000);
  const despues = guardar(mal, r.gastos);
  assert.equal(saldoTotal(despues), 0);
  assert.deepEqual(despues.map((g) => g.estado), ["pagado", "pagado", "pagado"]);
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, 950000);
  assert.deepEqual(filasDePagos(despues, { soloRemitos: true }).map((f) => [f.fecha, f.monto, f.forma, f.aDeuda]), [["2026-12-22", 950000, "Efectivo", 50000]]);
});

test("'Empezar por' al editar: arranca por el remito elegido", () => {
  const { mal } = conElErrorCometido();
  const r = editarPagoDeRemitos(mal, "id:x1", { monto: 100000, fecha: "2026-12-21", tipo: "pago", destino: "remitos" }, { empezarPor: "c" });
  assert.deepEqual(r.reparto.partes.map((p) => p.nro), ["303"]);
});

test("editar valida con los datos nuevos y avisa si el pago ya no existe; no cambia nada", () => {
  const { mal } = conElErrorCometido();
  assert.match(editarPagoDeRemitos(mal, "id:x1", { monto: 0, fecha: "2026-12-21" }).error, /monto/);
  assert.match(editarPagoDeRemitos(mal, "id:x1", { monto: 5, fecha: "" }).error, /fecha/);
  assert.match(editarPagoDeRemitos(mal, "id:otro", { monto: 5, fecha: "2026-12-21" }).error, /No se encontró ese pago/);
  assert.equal(mal[0].estado, "pagado", "la lista original no se modificó");
});

test("remitosSinPago: los remitos como estaban antes de ese pago (para calcular la vista previa al editar)", () => {
  const { original, mal } = conElErrorCometido();
  assert.deepEqual(remitosSinPago(mal, "id:x1").map((d) => [d.nro, d.saldo]), remitosDe(original).map((d) => [d.nro, d.saldo]));
});

test("ELIMINAR un pago: se sacan todas sus partes y los remitos que quedaron pagados vuelven a 'A pagar'", () => {
  const { original, mal } = conElErrorCometido();
  const cambiados = eliminarPagoDeRemitos(mal, "id:x1");
  assert.deepEqual(cambiados.map((g) => g.id).sort(), ["a", "b"]);
  const despues = guardar(mal, cambiados);
  assert.deepEqual(despues.map((g) => g.estado), ["a_pagar", "a_pagar", "a_pagar"]);
  assert.equal(saldoTotal(despues), saldoTotal(original));
  assert.deepEqual(eliminarPagoDeRemitos(mal, "id:no-existe"), []);
});

test("eliminar un pago imputado a la deuda devuelve la deuda a lo que era", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d" });
  const cargado = guardar(lista, r.partes.map((p) => p.gasto));
  assert.equal(resumenDeuda(DEUDA, remitosDe(cargado)).actual, 565000);
  const despues = guardar(cargado, eliminarPagoDeRemitos(cargado, "id:d"));
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, 1000000);
});

test("pagos anteriores a la 1.6.1 (sin pagoId): se reconocen por fecha, forma y nota; al editar se les da un identificador", () => {
  orden = 0;
  let a = remito("a", "1", "2026-11-10", 100, "2026-11-17");
  let b = remito("b", "2", "2026-11-11", 100, "2026-11-18");
  a = agregarPago(a, { fecha: "2026-11-20", monto: 100, forma: "transferencia" });
  b = agregarPago(b, { fecha: "2026-11-20", monto: 40, forma: "transferencia" });
  const lista = [a, b];
  const clave = claveDePagoRemito(a.pagos[0]);
  assert.equal(clave, claveDePagoRemito(b.pagos[0]), "la misma clave en los dos remitos");
  assert.ok(clave.startsWith("h:"));
  const p = pagoDeRemitos(lista, clave);
  assert.deepEqual([p.monto, p.juntados, p.pagoId], [140, true, null]);
  const r = editarPagoDeRemitos(lista, clave, { monto: 140, fecha: "2026-11-20", tipo: "devolucion", destino: "deuda" }, { pagoId: "nuevo1" });
  assert.equal(r.error, null);
  const despues = guardar(lista, r.gastos);
  assert.deepEqual(despues.map((g) => g.estado), ["a_pagar", "a_pagar"]);
  assert.equal(despues[1].pagos.at(-1).pagoId, "nuevo1", "el pago editado ya tiene identificador");
});

test("un pago marcado 'Pagado' a mano (manual) no se confunde con un pago cargado: tiene otra clave", () => {
  const a = claveDePagoRemito({ fecha: "2026-12-21", monto: 5, manual: true });
  const b = claveDePagoRemito({ fecha: "2026-12-21", monto: 5 });
  assert.notEqual(a, b);
  orden = 0;
  const g = { ...remito("a", "1", "2026-12-10", 100), estado: "pagado", pagos: [{ fecha: "2026-12-21", monto: 100, manual: true }] };
  const fila = filasDePagos([g], { soloRemitos: true })[0];
  assert.equal(fila.editable, false, "el pago anotado al marcar 'Pagado' se corrige desde Gastos");
});

// ---- Lo que baja la deuda no es de ningún remito (1.10.1) -----------------------------------------------------------

test("un remito solo cuenta lo aplicado a él: lo imputado a la deuda no figura en su pago, su detalle ni su saldo", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d" });
  const d = remitosDe(guardar(lista, r.partes.map((p) => p.gasto)));
  const nuevo = d.find((x) => x.nro === "303");
  assert.equal(nuevo.pago, 0, "el 303 tiene la baja anotada pero su pago sigue en 0");
  assert.deepEqual(nuevo.pagos.map((p) => [p.aplicado, p.excedente]), [[0, 435000]]);
  assert.equal(nuevo.saldo, 200000);
  assert.equal(resumenRemitos(d).pago, 0);
});

test("un pago que cubre remitos y además sobra: el remito cuenta lo aplicado y lo que sobró es una baja de la deuda", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 1000000, fecha: "2026-12-21", forma: "transferencia", pagoId: "p" });
  const d = remitosDe(guardar(lista, r.partes.map((p) => p.gasto)));
  assert.deepEqual(d.map((x) => [x.nro, x.pago, x.saldo]), [["301", 300000, 0], ["302", 400000, 0], ["303", 200000, 0]], "el pago de cada remito no pasa de su importe");
  assert.equal(resumenRemitos(d).pago, 900000);
  assert.equal(resumenRemitos(d).excedente, 100000);
});

test("bajasDeLaDeuda: una fila por pago, con lo que bajó la deuda, aparte de los remitos", () => {
  const lista = remitos();
  const dev = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d", nota: "carteles" });
  let hoy = guardar(lista, dev.partes.map((p) => p.gasto));
  const sobra = repartirPago(remitosDe(hoy), { monto: 1000000, fecha: "2026-12-22", forma: "transferencia", pagoId: "p" });
  hoy = guardar(hoy, sobra.partes.map((p) => p.gasto));
  const bajas = bajasDeLaDeuda(remitosDe(hoy), DEUDA);
  assert.deepEqual(bajas.map((b) => [b.fecha, b.tipo, b.monto, b.total, b.soloDeuda, b.cuenta, b.clave]), [
    ["2026-12-22", "pago", 100000, 1000000, false, true, "id:p"],
    ["2026-12-21", "devolucion", 435000, 435000, true, true, "id:d"],
  ], "la devolución a la deuda es toda baja; del pago, solo bajó lo que sobró (el resto cubrió remitos)");
  assert.equal(bajas[1].nota, "carteles");
  assert.equal(bajas.reduce((suma, b) => suma + b.monto, 0), resumenDeuda(DEUDA, remitosDe(hoy)).excedentes, "las bajas suman lo que resta resumenDeuda");
  assert.deepEqual(bajasDeLaDeuda(remitosDe(lista), DEUDA), [], "sin bajas, nada");
});

test("bajasDeLaDeuda: una baja anterior a la fecha de la deuda cargada se lista pero avisa que no cuenta", () => {
  const lista = remitos();
  const r = repartirPago(remitosDe(lista), { monto: 1000, fecha: "2026-11-20", destino: "deuda", pagoId: "v" });
  const bajas = bajasDeLaDeuda(remitosDe(guardar(lista, r.partes.map((p) => p.gasto))), DEUDA);
  assert.deepEqual(bajas.map((b) => [b.monto, b.cuenta]), [[1000, false]]);
  assert.equal(resumenDeuda(DEUDA, remitosDe(guardar(lista, r.partes.map((p) => p.gasto)))).excedentes, 0);
});

test("bajasDeLaDeuda: un pago repartido en varios remitos y editado sigue siendo UNA fila", () => {
  const lista = remitos();
  const e = repartirPago(remitosDe(lista), { monto: 1200000, fecha: "2026-12-21", forma: "efectivo", pagoId: "p" });
  const bajas = bajasDeLaDeuda(remitosDe(guardar(lista, e.partes.map((p) => p.gasto))), DEUDA);
  assert.equal(bajas.length, 1);
  assert.deepEqual([bajas[0].monto, bajas[0].total, bajas[0].forma], [300000, 1200000, "efectivo"]);
});

test("eliminar el remito donde está anotada una baja NO cambia la deuda: la baja pasa al remito más nuevo que queda", () => {
  const lista = remitos();
  const dev = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d" });
  const hoy = guardar(lista, dev.partes.map((p) => p.gasto));
  const antes = resumenDeuda(DEUDA, remitosDe(hoy)).actual;
  assert.equal(dev.partes[0].id, "c", "la baja quedó anotada en el 303, el más nuevo");
  const r = eliminarRemitoConservandoBajas(hoy, "c");
  assert.equal(r.perdido, 0);
  assert.deepEqual(r.cambiados.map((g) => g.id), ["b"], "pasa al 302, el más nuevo que queda");
  const despues = guardar(hoy.filter((g) => g.id !== "c"), r.cambiados);
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, antes, "la deuda es la misma");
  assert.deepEqual(bajasDeLaDeuda(remitosDe(despues), DEUDA).map((b) => [b.clave, b.tipo, b.monto]), [["id:d", "devolucion", 435000]], "sigue siendo la misma devolución, editable");
  assert.equal(remitosDe(despues).find((x) => x.nro === "302").saldo, 400000, "el 302 no cambió de saldo");
});

test("eliminar un remito cuyo pago tuvo excedente: lo que sobró se conserva como baja de la deuda", () => {
  const lista = remitos();
  const e = repartirPago(remitosDe(lista), { monto: 1000000, fecha: "2026-12-21", forma: "transferencia", pagoId: "p" });
  const hoy = guardar(lista, e.partes.map((p) => p.gasto));
  const antes = resumenDeuda(DEUDA, remitosDe(hoy)).actual;
  const r = eliminarRemitoConservandoBajas(hoy, "c");
  const despues = guardar(hoy.filter((g) => g.id !== "c"), r.cambiados);
  assert.equal(resumenDeuda(DEUDA, remitosDe(despues)).actual, antes);
  assert.deepEqual(bajasDeLaDeuda(remitosDe(despues), DEUDA).map((b) => [b.monto, b.clave]), [[100000, "id:p"]]);
});

test("eliminar un remito sin bajas no toca a los demás; si es el único, avisa cuánto dejará de contar", () => {
  const lista = remitos();
  assert.deepEqual(eliminarRemitoConservandoBajas(lista, "c"), { cambiados: [], perdido: 0 });
  const unico = [lista[0]];
  const r = repartirPago(remitosDe(unico), { monto: 50000, fecha: "2026-12-21", destino: "deuda", pagoId: "x" });
  const hoy = guardar(unico, r.partes.map((p) => p.gasto));
  assert.deepEqual(eliminarRemitoConservandoBajas(hoy, "a"), { cambiados: [], perdido: 50000 });
});
