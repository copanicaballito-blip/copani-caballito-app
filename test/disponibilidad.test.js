import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FUENTES, ETIQUETAS_FUENTE, etiquetaFuente, fuenteDeFormaPago, disponiblesDe, totalDisponible, parseDisponible,
  gastosAPagar, totalesAPagar, resultadoDisponibilidad, resumenPlan, fuentePorDefecto, sugerirPlan, limpiarPlan,
  errorDelPlan, pagosDelPlan, disponibleDespuesDePagar, DIAS_PLAZO_INICIAL, DIAS_PLAZO_MAXIMO, normalizarDias,
} from "../docs/logica.js";

const HOY = "2026-12-10";
const g = (id, descripcion, monto, fechaPago, extra = {}) => ({ id, descripcion, monto, fechaPago, estado: "a_pagar", pagos: [], ...extra });

// Un día típico: 3 vencidos (uno con pago parcial), 2 que vencen hoy, y gastos que NO cuentan.
const GASTOS = [
  g("alq", "Alquiler", 450000, "2026-11-28", { formaPago: "manual_galicia", pagos: [{ fecha: "2026-11-29", monto: 150000 }] }), // saldo 300.000, 12 días de atraso
  g("luz", "Luz", 38000, "2026-12-05", { formaPago: "debito_mp" }), // 38.000, 5 días
  g("seg", "Seguro", 20000, "2026-12-09", { estado: "estimado" }), // 20.000, ayer (estimado vencido igual cuenta)
  g("int", "Internet", 25000, "2026-12-10", { formaPago: "debito_galicia" }), // hoy
  g("pro", "Proveedor", 120000, "2026-12-10", { formaPago: "efectivo" }), // hoy
  g("fut", "Cargas sociales", 90000, "2026-12-11"), // mañana: NO
  g("pag", "Gas", 15000, "2026-12-01", { estado: "pagado", pagos: [{ fecha: "2026-12-02", monto: 15000 }] }), // ya pagado: NO
  g("cer", "Cerrado en cero", 0, "2026-12-01"), // sin saldo: NO
  g("ok2", "Todo pagado en parciales", 10000, "2026-12-02", { pagos: [{ fecha: "2026-12-03", monto: 10000 }], estado: "pagado" }), // NO
];

test("fuentes: las 4 pedidas, en el orden pedido y con sus nombres", () => {
  assert.deepEqual(FUENTES, ["mp", "mp_futuro", "galicia", "efectivo"]);
  assert.deepEqual(FUENTES.map((f) => ETIQUETAS_FUENTE[f]), ["Mercado Pago", "Mercado Pago Futuro", "Galicia", "Efectivo"]);
  assert.equal(etiquetaFuente("galicia"), "Galicia");
  assert.equal(etiquetaFuente("otra"), "Sin definir");
});

test("la forma de pago de un gasto sugiere de qué fuente sale la plata", () => {
  assert.equal(fuenteDeFormaPago("manual_mp"), "mp");
  assert.equal(fuenteDeFormaPago("debito_mp"), "mp");
  assert.equal(fuenteDeFormaPago("manual_galicia"), "galicia");
  assert.equal(fuenteDeFormaPago("debito_galicia"), "galicia");
  assert.equal(fuenteDeFormaPago("efectivo"), "efectivo");
  assert.equal(fuenteDeFormaPago(undefined), "");
  assert.equal(fuenteDeFormaPago("cheque"), "");
});

test("total a pagar = saldo de los vencidos + lo que vence hoy (lo de mañana, lo pagado y lo que no tiene saldo no cuentan)", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  assert.deepEqual(pendientes.map((x) => x.id), ["alq", "luz", "seg", "int", "pro"], "más atrasado primero; a igual fecha, por nombre");
  const t = totalesAPagar(GASTOS, HOY);
  assert.deepEqual(t.vencidos, { cantidad: 3, saldo: 300000 + 38000 + 20000 }); // el alquiler cuenta por lo que falta (450.000 - 150.000)
  assert.deepEqual(t.hoy, { cantidad: 2, saldo: 25000 + 120000 });
  assert.equal(t.total, 358000 + 145000);
  assert.equal(t.cantidad, 5);
  assert.deepEqual(t.porVencer, { cantidad: 0, saldo: 0 }, "sin plazo no hay nada por vencer");
  assert.deepEqual(totalesAPagar([], HOY), {
    total: 0, cantidad: 0, dias: 0, hasta: HOY,
    vencidos: { cantidad: 0, saldo: 0 }, hoy: { cantidad: 0, saldo: 0 }, porVencer: { cantidad: 0, saldo: 0 },
  });
});

test("plazo: normalizarDias deja un entero de 0 a 30 y, si no es un número, 10", () => {
  assert.equal(DIAS_PLAZO_INICIAL, 10);
  assert.equal(DIAS_PLAZO_MAXIMO, 30);
  assert.deepEqual([0, 1, 10, 30, "7", 4.6].map(normalizarDias), [0, 1, 10, 30, 7, 5]);
  assert.deepEqual([-3, 31, 99, Infinity].map(normalizarDias), [0, 30, 30, 10], "se corta en 0 y en 30 (y lo que no es finito vuelve al plazo inicial)");
  assert.deepEqual([undefined, null, "", "  ", "abc", NaN].map(normalizarDias), [10, 10, 10, 10, 10, 10], "lo que no es un número vuelve al plazo inicial");
});

test("plazo: los próximos N días suman 'por vencer'; vencido + al día + por vencer = total a pagar", () => {
  // En GASTOS, "Cargas sociales" vence mañana (11/12). Se suman otros a 5, 10, 11 y 30 días.
  const mas = [
    ...GASTOS,
    g("a5", "A 5 días", 10000, "2026-12-15"),
    g("a10", "A 10 días", 20000, "2026-12-20"), // el último día del plazo de 10: entra
    g("a11", "A 11 días", 40000, "2026-12-21"), // un día después: no entra con 10
    g("a30", "A 30 días", 80000, "2027-01-09"), // el último día del plazo de 30
    g("a31", "A 31 días", 160000, "2027-01-10"), // nunca entra
    g("pf", "Futuro pagado", 5000, "2026-12-12", { estado: "pagado", pagos: [{ fecha: "2026-12-09", monto: 5000 }] }), // pagado: no cuenta
    g("pp", "Futuro con pago parcial", 50000, "2026-12-13", { pagos: [{ fecha: "2026-12-09", monto: 30000 }] }), // cuenta por su saldo (20.000)
  ];
  const t0 = totalesAPagar(mas, HOY, 0);
  assert.equal(t0.total, 503000, "con 0 días es exactamente el total de hoy");
  assert.equal(t0.porVencer.saldo, 0);
  const t10 = totalesAPagar(mas, HOY, 10);
  assert.equal(t10.hasta, "2026-12-20");
  assert.deepEqual(t10.vencidos, { cantidad: 3, saldo: 358000 });
  assert.deepEqual(t10.hoy, { cantidad: 2, saldo: 145000 });
  assert.deepEqual(t10.porVencer, { cantidad: 4, saldo: 90000 + 10000 + 20000 + 20000 }, "mañana + a 3 días (parcial) + a 5 + a 10 días");
  assert.equal(t10.total, t10.vencidos.saldo + t10.hoy.saldo + t10.porVencer.saldo, "los tres grupos suman el total");
  assert.equal(t10.cantidad, t10.vencidos.cantidad + t10.hoy.cantidad + t10.porVencer.cantidad);
  assert.equal(t10.cantidad, gastosAPagar(mas, HOY, 10).length, "la lista y los totales cuentan los mismos gastos");
  const t30 = totalesAPagar(mas, HOY, 30);
  assert.equal(t30.hasta, "2027-01-09");
  assert.equal(t30.porVencer.saldo, t10.porVencer.saldo + 40000 + 80000, "con 30 días entran los de 11 y 30 días, no el de 31");
  assert.deepEqual(gastosAPagar(mas, HOY, 30).map((x) => x.id).slice(-3), ["a10", "a11", "a30"], "ordenados por fecha");
  assert.ok(!gastosAPagar(mas, HOY, 30).some((x) => x.id === "a31" || x.id === "pf"));
});

test("plazo: sin el tercer argumento (o con uno raro) todo sigue como 'solo hoy' (lo usa el aviso de las 8:05)", () => {
  const base = gastosAPagar(GASTOS, HOY).map((x) => x.id);
  for (const dias of [undefined, 0, -4, NaN, "x"]) assert.deepEqual(gastosAPagar(GASTOS, HOY, dias).map((x) => x.id), base);
  assert.ok(!base.includes("fut"), "lo de mañana no entra sin plazo");
  assert.ok(gastosAPagar(GASTOS, HOY, 1).some((x) => x.id === "fut"), "con 1 día entra");
});

test("plazo: el cruce de mes y de año cuenta bien los días", () => {
  const gs = [g("a", "Fin de año", 1000, "2027-01-02"), g("b", "Año nuevo", 2000, "2027-01-03")];
  const t = totalesAPagar(gs, "2026-12-28", 5);
  assert.equal(t.hasta, "2027-01-02");
  assert.deepEqual(t.porVencer, { cantidad: 1, saldo: 1000 });
});

test("plazo: lo elegido en el plan que queda fuera del plazo se saca (limpiarPlan con los pendientes del plazo)", () => {
  const plan = { fut: { fuente: "mp", monto: 90000 }, luz: { fuente: "mp", monto: 38000 } };
  assert.deepEqual(Object.keys(limpiarPlan(plan, gastosAPagar(GASTOS, HOY, 10))).sort(), ["fut", "luz"]);
  assert.deepEqual(Object.keys(limpiarPlan(plan, gastosAPagar(GASTOS, HOY, 0))), ["luz"], "al achicar el plazo a hoy, el de mañana sale");
});

test("plazo: 'Sugerir' y el registro de pagos incluyen lo que vence dentro del plazo", () => {
  const disp = { mp: 1000000, mp_futuro: 0, galicia: 0, efectivo: 0 };
  const pendientes = gastosAPagar(GASTOS, HOY, 5);
  assert.ok(Object.hasOwn(sugerirPlan(pendientes, disp), "fut"), "se sugiere pagar el de mañana si hay plata");
  const plan = { fut: { fuente: "mp", monto: 90000 } };
  assert.equal(errorDelPlan(plan, pendientes, disp), null, "se puede registrar el pago de un gasto que todavía no venció");
  assert.match(errorDelPlan(plan, gastosAPagar(GASTOS, HOY, 0), disp), /ya no está pendiente/, "pero no si el plazo ya no lo incluye");
  const [pago] = pagosDelPlan(plan, pendientes, HOY);
  assert.equal(pago.despues.estado, "pagado");
  assert.deepEqual(pago.despues.pagos.at(-1), { fecha: HOY, monto: 90000, fuente: "mp" }, "el pago se anota con fecha de hoy");
});

test("un gasto que vence hoy deja de contar al pagarse, y uno de mañana empieza a contar mañana", () => {
  assert.equal(totalesAPagar(GASTOS, "2026-12-10").total, 503000);
  assert.equal(totalesAPagar(GASTOS, "2026-12-11").total, 503000 + 90000 + 0, "mañana se suma el que vencía el 11 (y el resto sigue atrasado)");
  const pagado = GASTOS.map((x) => (x.id === "pro" ? { ...x, estado: "pagado" } : x));
  assert.equal(totalesAPagar(pagado, HOY).total, 503000 - 120000);
});

test("disponibles: los 4 montos se suman; lo vacío o raro vale 0", () => {
  assert.deepEqual(disponiblesDe({ mp: 100, galicia: "x", efectivo: -5, extra: 9 }), { mp: 100, mp_futuro: 0, galicia: 0, efectivo: 0 });
  assert.deepEqual(disponiblesDe(null), { mp: 0, mp_futuro: 0, galicia: 0, efectivo: 0 });
  assert.equal(totalDisponible({ mp: 100000, mp_futuro: 50000, galicia: 250000, efectivo: 30000 }), 430000);
  assert.equal(totalDisponible({}), 0);
  assert.equal(totalDisponible(undefined), 0);
});

test("lo que escribe la persona: '1.500.000', '$ 20000', vacío = 0 y texto raro = error", () => {
  assert.equal(parseDisponible("1.500.000"), 1500000);
  assert.equal(parseDisponible("$ 20000"), 20000);
  assert.equal(parseDisponible(""), 0);
  assert.equal(parseDisponible("   "), 0);
  assert.equal(parseDisponible(undefined), 0);
  assert.equal(parseDisponible("mucho"), null);
  assert.equal(parseDisponible("-500"), null, "no se aceptan negativos");
});

test("saldo o faltante = disponibles - total a pagar", () => {
  const disp = { mp: 100000, mp_futuro: 50000, galicia: 250000, efectivo: 30000 }; // 430.000
  assert.deepEqual(resultadoDisponibilidad(disp, 503000), { disponible: 430000, totalAPagar: 503000, diferencia: -73000, monto: 73000, tipo: "faltante" });
  assert.deepEqual(resultadoDisponibilidad(disp, 400000), { disponible: 430000, totalAPagar: 400000, diferencia: 30000, monto: 30000, tipo: "saldo" });
  assert.deepEqual(resultadoDisponibilidad(disp, 430000), { disponible: 430000, totalAPagar: 430000, diferencia: 0, monto: 0, tipo: "justo" });
  assert.equal(resultadoDisponibilidad({}, 0).tipo, "justo");
  assert.equal(resultadoDisponibilidad({}, 1000).tipo, "faltante");
});

const DISP = { mp: 100000, mp_futuro: 50000, galicia: 250000, efectivo: 30000 };

test("resumen del plan: cuánto sale de cada fuente y cuánto queda", () => {
  const plan = { alq: { fuente: "galicia", monto: 300000 }, luz: { fuente: "mp", monto: 38000 } };
  const r = resumenPlan(plan, DISP);
  assert.deepEqual(r.porFuente.galicia, { disponible: 250000, asignado: 300000, queda: -50000 });
  assert.deepEqual(r.porFuente.mp, { disponible: 100000, asignado: 38000, queda: 62000 });
  assert.deepEqual(r.porFuente.mp_futuro, { disponible: 50000, asignado: 0, queda: 50000 });
  assert.equal(r.seleccionado, 338000);
  assert.equal(r.cantidad, 2);
  assert.equal(r.disponible, 430000);
  assert.equal(r.queda, 92000);
  assert.deepEqual(r.faltan, ["galicia"], "Galicia se pasa aunque en total sobre plata");
  assert.deepEqual(resumenPlan({}, DISP).faltan, []);
  assert.equal(resumenPlan(undefined, DISP).cantidad, 0);
});

test("fuente por defecto: la de su forma de pago si alcanza; si no, la primera que alcance", () => {
  const luz = GASTOS.find((x) => x.id === "luz"); // forma de pago MP, 38.000
  assert.equal(fuentePorDefecto(luz, DISP), "mp");
  const alq = GASTOS.find((x) => x.id === "alq"); // Galicia, 300.000: Galicia tiene 250.000, no alcanza
  assert.equal(fuentePorDefecto(alq, DISP), "galicia", "si ninguna alcanza, queda la propia (se verá el faltante)");
  assert.equal(fuentePorDefecto(alq, { ...DISP, mp: 400000 }), "mp", "otra fuente sí alcanza");
  const seg = GASTOS.find((x) => x.id === "seg"); // sin forma de pago, 20.000
  assert.equal(fuentePorDefecto(seg, DISP), "mp", "sin forma de pago: la primera de la lista que alcance");
  // Lo ya elegido en el plan descuenta: Mercado Pago ya no alcanza para otros 90.000
  const plan = { luz: { fuente: "mp", monto: 38000 } };
  assert.equal(fuentePorDefecto(g("x", "Otro", 90000, HOY), DISP, plan), "galicia", "MP queda con 62.000 y MP Futuro tiene 50.000: no alcanzan, va a Galicia");
  assert.equal(fuentePorDefecto(g("y", "Enorme", 900000, HOY), DISP), "galicia", "ninguna alcanza y no hay forma de pago: la que más tiene");
});

test("sugerencia: del más atrasado al más reciente, completo, y con la fuente que corresponde", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  const plan = sugerirPlan(pendientes, DISP);
  // Alquiler 300.000 (Galicia tiene 250.000): no entra en ninguna fuente -> queda afuera
  assert.equal(plan.alq, undefined, "el alquiler no entra en ninguna fuente");
  assert.deepEqual(plan.luz, { fuente: "mp", monto: 38000 });
  assert.deepEqual(plan.seg, { fuente: "mp", monto: 20000 }, "sin forma de pago: la primera con fondos");
  assert.deepEqual(plan.int, { fuente: "galicia", monto: 25000 });
  // Proveedor 120.000 en efectivo (solo hay 30.000): MP tiene 100.000-58.000=42.000, MP Futuro 50.000, Galicia 225.000 -> Galicia
  assert.deepEqual(plan.pro, { fuente: "galicia", monto: 120000 });
  const r = resumenPlan(plan, DISP);
  assert.deepEqual(r.faltan, [], "la sugerencia nunca se pasa de lo disponible");
  assert.equal(r.seleccionado, 38000 + 20000 + 25000 + 120000);
});

test("sugerencia con plata de sobra: paga todo, y sin plata no sugiere nada", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  const rico = { mp: 1000000, mp_futuro: 0, galicia: 1000000, efectivo: 1000000 };
  const todo = sugerirPlan(pendientes, rico);
  assert.deepEqual(Object.keys(todo).sort(), ["alq", "int", "luz", "pro", "seg"]);
  assert.equal(todo.alq.fuente, "galicia");
  assert.equal(todo.alq.monto, 300000, "paga el saldo, no el monto original");
  assert.equal(todo.pro.fuente, "efectivo");
  assert.deepEqual(sugerirPlan(pendientes, {}), {});
  assert.deepEqual(sugerirPlan([], DISP), {});
});

test("limpiar el plan: se van los gastos que ya no están pendientes y se ajustan los montos", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  const plan = {
    luz: { fuente: "mp", monto: 38000 },
    pag: { fuente: "mp", monto: 15000 }, // ya está pagado
    fantasma: { fuente: "mp", monto: 5 }, // no existe
    seg: { fuente: "mp", monto: 999999 }, // más que el saldo
    int: { fuente: "otra", monto: 25000 }, // fuente inválida
  };
  assert.deepEqual(limpiarPlan(plan, pendientes), { luz: { fuente: "mp", monto: 38000 }, seg: { fuente: "mp", monto: 20000 } });
  assert.deepEqual(limpiarPlan(undefined, pendientes), {});
});

test("errores del plan: no se puede registrar nada raro ni pasarse de lo disponible en una fuente", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  const e = (plan, disp = DISP) => errorDelPlan(plan, pendientes, disp);
  assert.equal(e({}), "Elegí al menos un gasto para pagar.");
  assert.equal(e({ luz: { fuente: "mp", monto: 38000 } }), null);
  assert.match(e({ nada: { fuente: "mp", monto: 1 } }), /ya no está pendiente/);
  assert.match(e({ luz: { fuente: "", monto: 38000 } }), /Elegí con qué se paga “Luz”/);
  assert.match(e({ luz: { fuente: "mp", monto: 0 } }), /Escribí cuánto se paga de “Luz”/);
  assert.match(e({ luz: { fuente: "mp", monto: 1.555 } }), /Escribí cuánto se paga de “Luz”/); // más de 2 decimales
  assert.equal(e({ luz: { fuente: "mp", monto: 1.5 } }), null); // con centavos sí
  assert.match(e({ luz: { fuente: "mp", monto: 38001 } }), /supera su saldo \(\$ 38\.000\)/);
  // Dos gastos que juntos se pasan de Mercado Pago (100.000): 38.000 + 70.000
  const demasiado = e({ luz: { fuente: "mp", monto: 38000 }, pro: { fuente: "mp", monto: 70000 } });
  assert.match(demasiado, /En Mercado Pago faltan \$ 8\.000/);
  assert.match(demasiado, /actualizá lo disponible/);
  // Con la misma plata total pero repartida bien, sí se puede
  assert.equal(e({ luz: { fuente: "mp", monto: 38000 }, pro: { fuente: "galicia", monto: 70000 } }), null);
  // Se puede pagar una parte de un gasto
  assert.equal(e({ alq: { fuente: "galicia", monto: 100000 } }), null);
});

test("pagos del plan: cada gasto recibe el pago de hoy; si se completa pasa a Pagado, si no queda con saldo", () => {
  const pendientes = gastosAPagar(GASTOS, HOY);
  const plan = { luz: { fuente: "mp", monto: 38000 }, alq: { fuente: "galicia", monto: 100000 } };
  const pagos = pagosDelPlan(plan, pendientes, HOY);
  const luz = pagos.find((p) => p.gasto.id === "luz");
  assert.equal(luz.despues.estado, "pagado");
  assert.deepEqual(luz.despues.pagos, [{ fecha: HOY, monto: 38000, fuente: "mp" }], "el pago guarda de qué lugar salió la plata");
  const alq = pagos.find((p) => p.gasto.id === "alq");
  assert.equal(alq.despues.estado, "a_pagar", "pago parcial: sigue pendiente");
  assert.deepEqual(alq.despues.pagos, [{ fecha: "2026-11-29", monto: 150000 }, { fecha: HOY, monto: 100000, fuente: "galicia" }]);
  assert.equal(alq.fuente, "galicia");
  assert.equal(pagosDelPlan({ nada: { fuente: "mp", monto: 1 } }, pendientes, HOY).length, 0);
  // y con esos pagos el total a pagar baja exactamente lo pagado
  const despues = GASTOS.map((x) => pagos.find((p) => p.gasto.id === x.id)?.despues ?? x);
  assert.equal(totalesAPagar(despues, HOY).total, 503000 - 38000 - 100000);
});

test("lo disponible después de pagar baja lo que se pagó con cada fuente (sin quedar negativo)", () => {
  const plan = { luz: { fuente: "mp", monto: 38000 }, pro: { fuente: "galicia", monto: 120000 }, int: { fuente: "efectivo", monto: 25000 } };
  assert.deepEqual(disponibleDespuesDePagar(DISP, plan), { mp: 62000, mp_futuro: 50000, galicia: 130000, efectivo: 5000 });
  assert.deepEqual(disponibleDespuesDePagar(DISP, { x: { fuente: "efectivo", monto: 99999999 } }), { mp: 100000, mp_futuro: 50000, galicia: 250000, efectivo: 0 });
  assert.deepEqual(disponibleDespuesDePagar(DISP, {}), DISP);
});
