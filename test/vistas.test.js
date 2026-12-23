import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlConfirmarPagos, htmlDisponibilidad, partesVivas, conPuntos } from "../docs/vista-disponibilidad.js";
import { htmlConfig, htmlContacto, htmlEstadoVersion, htmlNotificaciones, textoVistaWhapp } from "../docs/vista-config.js";
import { agregarPago, crearRemito, filasDePagos, gastosAPagar, hoyISO, pagoDeRemitos, pagosDelPlan, remitosDe, remitosSinPago, repartirPago, resumenEfectivo } from "../docs/logica.js";
import { htmlPagosRealizados } from "../docs/vista-pagos.js";
import { htmlEfectivo, htmlFormMovimiento, textoMovimientoCargado } from "../docs/vista-efectivo.js";
import { htmlBajasDeuda, htmlDeuda, htmlFormDeuda, htmlFormPago, htmlFormRemito, htmlListaRemitos, htmlRemito, htmlFiltrosRemitos, htmlTotalesRemitos, textoVistaMonto, htmlVistaPago, textoPlazoRemito, textoBotonPago, textoPagoCargado } from "../docs/vista-deuda.js";

const HOY = "2026-12-10";
const g = (id, descripcion, monto, fechaPago, extra = {}) => ({ id, descripcion, monto, fechaPago, estado: "a_pagar", pagos: [], ...extra });
const MALO = `<img src=x onerror="alert(1)"> & 'comillas'`;
const GASTOS = [g("a~2026-11", MALO, 100000, "2026-12-01", { formaPago: "manual_galicia" }), g("b", "Luz", 38000, HOY)];
const DISP = { mp: 50000, mp_futuro: 0, galicia: 70000, efectivo: 0, actualizadoEn: "2026-12-10T15:30:00.000Z", por: MALO };

test("conPuntos: miles con punto, sin signo $", () => {
  assert.equal(conPuntos(1234567), "1.234.567");
  assert.equal(conPuntos(0), "0");
  assert.equal(conPuntos(999), "999");
  assert.equal(conPuntos(1000), "1.000");
});

test("Disponibilidad: lo que escribe la gente (nombres, emails, ids) se escapa y no puede meter HTML", () => {
  const plan = { "a~2026-11": { fuente: "galicia", monto: 100000 } };
  const html = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: DISP, plan });
  assert.ok(!html.includes("<img"), "el nombre del gasto no se interpreta como HTML");
  assert.ok(!html.includes('onerror="alert'), "ni sus comillas rompen un atributo");
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;comillas&#39;"), "se muestra como texto");
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html), "sin valores rotos");
  // el id de un gasto recurrente (con "~") viaja bien en los atributos
  assert.ok(html.includes('data-plan-sel="a~2026-11"') && html.includes('data-plan-monto="a~2026-11"'));
});

test("Disponibilidad: muestra el total, los 3 campos, el efectivo de solo lectura, el resultado y el planificador", () => {
  const html = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: DISP, plan: {} });
  for (const texto of ["Total a pagar hoy (10/12/2026)", "$ 138.000", "Mercado Pago", "Mercado Pago Futuro", "Galicia", "Efectivo", "Total disponible", "$ 120.000", "Faltante", "$ 18.000", "¿Qué pagás hoy?", "Sugerir qué pagar"]) {
    assert.ok(html.includes(texto), `falta "${texto}"`);
  }
  assert.equal((html.match(/data-disp="/g) ?? []).length, 3, "tres campos que se escriben: el efectivo sale de la solapa Efectivo");
  assert.ok(!html.includes('data-disp="efectivo"'), "el efectivo no se escribe acá");
  assert.ok(html.includes('data-ir="efectivo"') && html.includes("según la solapa Efectivo"), "con un botón para ir a verlo");
  assert.equal((html.match(/data-plan-sel="/g) ?? []).length, 2, "un renglón por gasto a pagar");
  assert.ok(html.includes('value="50.000"') && html.includes('value="70.000"'), "los montos con puntos");
  assert.ok(html.includes('placeholder="0"'));
});

test("Disponibilidad: sin nada para pagar lo dice y no muestra el planificador", () => {
  const html = htmlDisponibilidad({ gastos: [g("x", "Futuro", 1, "2026-12-20")], hoy: HOY, disp: null, plan: {} });
  assert.ok(html.includes("No hay gastos vencidos ni que venzan hoy"));
  assert.ok(!html.includes("Sugerir qué pagar") && !html.includes("data-plan-sel"));
  assert.ok(html.includes("Todavía no se cargó nada"));
});

test("Disponibilidad: avisa si lo cargado es de otro día", () => {
  const vieja = htmlDisponibilidad({ gastos: GASTOS, hoy: "2026-12-12", disp: { ...DISP, por: "ana@ejemplo.com" }, plan: {} });
  assert.match(vieja, /⚠ Cargado el \d\d\/12\/2026 por ana@ejemplo\.com: revisá que sigan siendo los montos de hoy/);
  const hoy = htmlDisponibilidad({ gastos: GASTOS, hoy: hoyISO(new Date(DISP.actualizadoEn)), disp: { ...DISP, por: "ana@ejemplo.com" }, plan: {} });
  assert.ok(!hoy.includes("⚠ Cargado el"), "si es de hoy no se marca");
});

test("partes vivas: total, resultado, tabla y barra coinciden con las cuentas", () => {
  const plan = { b: { fuente: "mp", monto: 38000 }, "a~2026-11": { fuente: "galicia", monto: 100000 } };
  const p = partesVivas({ gastos: GASTOS, hoy: HOY, disp: DISP, plan });
  assert.match(p.total, /\$ 138\.000/);
  assert.match(p.total, /Total vencido<\/span>\s*<strong>\$ 100\.000<\/strong>\s*<small>1 gasto · ya pasó su fecha/);
  assert.match(p.total, /Total al día<\/span>\s*<strong>\$ 38\.000<\/strong>\s*<small>1 gasto · vencen hoy \(10\/12\/2026\)/);
  assert.match(p.total, /Total por vencer<\/span>\s*<strong>\$ 0<\/strong>\s*<small>0 gastos · sin plazo: elegí más días/);
  assert.match(p.resultado, /Faltante[\s\S]*\$ 18\.000/);
  assert.match(p.tabla, /Galicia<\/td><td>\$ 70\.000<\/td><td>\$ 100\.000<\/td><td class="rojo">-\$ 30\.000/);
  assert.match(p.barra, /Elegido para pagar<\/span><strong>\$ 138\.000/);
  assert.match(p.barra, /En Galicia faltan \$ 30\.000/, "la barra avisa el lugar que se pasa");
  assert.match(p.barra, /Registrar 2 pagos/);
  assert.deepEqual(p.quedas.b, { rojo: false, texto: "Queda en Mercado Pago: $ 12.000" });
  assert.deepEqual(p.quedas["a~2026-11"], { rojo: true, texto: "Faltan $ 30.000 en Galicia" });
  assert.equal(partesVivas({ gastos: GASTOS, hoy: HOY, disp: DISP, plan: {} }).barra, "", "sin nada elegido no hay barra");
  assert.equal(partesVivas({ gastos: GASTOS, hoy: HOY, disp: DISP, plan: {} }).tabla, "");
});

// Para el plazo: lo de HOY (10/12) más gastos que vencen mañana, a 5, a 10 y a 11 días, y uno ya pagado.
const GASTOS_PLAZO = [
  ...GASTOS,
  g("m", "Mañana", 10000, "2026-12-11"),
  g("c5", "A cinco", 20000, "2026-12-15", { pagos: [{ fecha: "2026-12-09", monto: 5000 }] }), // saldo 15.000
  g("c10", "A diez", 40000, "2026-12-20"),
  g("c11", "A once", 80000, "2026-12-21"),
  g("pg", "Pagado a futuro", 7000, "2026-12-12", { estado: "pagado", pagos: [{ fecha: "2026-12-09", monto: 7000 }] }),
];

test("Disponibilidad con plazo: el selector va de 0 (Hoy) a 30 días y marca el elegido; ‹ y › se frenan en los extremos", () => {
  const html = htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 10 });
  const opciones = [...html.matchAll(/<option value="(\d+)"( selected)?>([^<]+)<\/option>/g)].filter((m) => Number(m[1]) <= 30 && /^(Hoy|\d+ días?)$/.test(m[3]));
  assert.equal(opciones.length, 31, "31 opciones: 0 a 30");
  assert.deepEqual([opciones[0][3], opciones[1][3], opciones[10][3], opciones[30][3]], ["Hoy", "1 día", "10 días", "30 días"]);
  assert.deepEqual(opciones.filter((m) => m[2]).map((m) => m[1]), ["10"], "solo el plazo elegido está marcado");
  assert.ok(html.includes('data-plazo-paso="-1"') && html.includes('data-plazo-paso="1"'));
  assert.ok(!/data-plazo-paso="-1"[^>]*disabled/.test(html) && !/data-plazo-paso="1"[^>]*disabled/.test(html), "en 10 días se puede mover para los dos lados");
  assert.match(htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 0 }), /data-plazo-paso="-1"[^>]*disabled/, "en 0 no se puede bajar");
  assert.match(htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 30 }), /data-plazo-paso="1"[^>]*disabled/, "en 30 no se puede subir");
  assert.ok(htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 99 }).includes('<option value="30" selected>'), "un plazo fuera de rango se corta en 30");
  assert.ok(htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: "x" }).includes('<option value="10" selected>'), "uno que no es un número vuelve a 10");
});

test("Disponibilidad con plazo de 10 días: total a pagar, vencido, al día y por vencer", () => {
  const p = partesVivas({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 10 });
  // vencido 100.000 + al día 38.000 + por vencer (mañana 10.000 + a cinco 15.000 + a diez 40.000 = 65.000) = 203.000; "A once" y el pagado no entran
  assert.match(p.total, /Total a pagar hasta el 20\/12\/2026 \(10 días\)<\/span>\s*<strong>\$ 203\.000<\/strong>/);
  assert.match(p.total, /Total vencido<\/span>\s*<strong>\$ 100\.000<\/strong>\s*<small>1 gasto/);
  assert.match(p.total, /Total al día<\/span>\s*<strong>\$ 38\.000<\/strong>\s*<small>1 gasto · vencen hoy/);
  assert.match(p.total, /Total por vencer<\/span>\s*<strong>\$ 65\.000<\/strong>\s*<small>3 gastos · hasta el 20\/12\/2026/);
  assert.match(p.total, /5 gastos por pagar/);
  assert.match(p.resultado, /Faltante[\s\S]*\$ 83\.000/, "el faltante se calcula contra el total del plazo: 120.000 disponibles - 203.000");
  assert.match(p.resultado, /no alcanza para pagar todo lo vencido, lo de hoy y lo que vence en los próximos 10 días/);
  assert.equal(partesVivas({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 1 }).total.match(/Total a pagar hasta el [^<]+/)[0], "Total a pagar hasta el 11/12/2026 (1 día)");
});

test("Disponibilidad con plazo: la lista muestra los gastos de cada grupo, los de más allá del plazo no, y nada se rompe", () => {
  const html = htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: { m: { fuente: "mp", monto: 10000 } }, dias: 10 });
  assert.equal((html.match(/data-plan-sel="/g) ?? []).length, 5, "vencido + hoy + 3 por vencer");
  assert.ok(!html.includes('data-plan-sel="c11"') && !html.includes('data-plan-sel="pg"'), "ni el de 11 días ni el ya pagado");
  assert.match(html, /<h3 class="plan-grupo">Vencidos \(1\)<\/h3>[\s\S]*<h3 class="plan-grupo">Vencen hoy \(1\)<\/h3>[\s\S]*<h3 class="plan-grupo">Por vencer \(3\)<\/h3>/);
  assert.ok(html.includes("¿Qué pagás? (hasta el 20/12/2026)"));
  assert.match(html, /class="plan-item por-vencer elegido"[\s\S]*Vence mañana/, "cada gasto dice cuándo vence y el elegido se marca");
  assert.ok(html.includes("Vence en 5 días") && html.includes("Vence en 10 días"));
  assert.ok(html.includes("también los de gastos que todavía no vencieron"), "avisa que el pago se anota con la fecha de hoy");
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html));
  const hoy = htmlDisponibilidad({ gastos: GASTOS_PLAZO, hoy: HOY, disp: DISP, plan: {}, dias: 0 });
  assert.equal((hoy.match(/data-plan-sel="/g) ?? []).length, 2, "con 0 días solo lo vencido y lo de hoy, como antes");
  assert.ok(hoy.includes("¿Qué pagás hoy?") && !hoy.includes("Por vencer ("));
  assert.ok(hoy.includes("Solo lo vencido y lo que vence hoy."));
});

test("Disponibilidad con plazo: si no hay nada en el plazo lo dice con el plazo elegido", () => {
  const futuro = [g("x", "Lejos", 1000, "2027-02-01")];
  assert.ok(htmlDisponibilidad({ gastos: futuro, hoy: HOY, disp: null, plan: {}, dias: 10 }).includes("No hay gastos vencidos ni que venzan en los próximos 10 días (hasta el 20/12/2026). No hay nada para pagar."));
  assert.ok(htmlDisponibilidad({ gastos: futuro, hoy: HOY, disp: null, plan: {}, dias: 1 }).includes("ni que venzan mañana (hasta el 11/12/2026)"));
  const sin = htmlDisponibilidad({ gastos: futuro, hoy: HOY, disp: null, plan: {}, dias: 10 });
  assert.ok(!sin.includes("data-plan-sel") && sin.includes("data-plazo"), "sin gastos igual se puede cambiar el plazo");
  assert.match(sin, /Total por vencer<\/span>\s*<strong>\$ 0<\/strong>/, "los cuatro totales aparecen aunque estén en cero");
});

test("confirmación de pagos: resume qué se paga, con qué y cómo queda", () => {
  const plan = { b: { fuente: "mp", monto: 38000 }, "a~2026-11": { fuente: "galicia", monto: 60000 } };
  const pagos = pagosDelPlan(plan, gastosAPagar(GASTOS, HOY), HOY);
  const html = htmlConfirmarPagos({ pagos, disp: DISP, hoy: HOY });
  assert.ok(html.includes("Registrar 2 pagos") && html.includes("10/12/2026"));
  assert.ok(html.includes("con Mercado Pago · queda pagado") && html.includes("sigue pendiente por $ 40.000"));
  assert.ok(html.includes("Total</strong></span><strong>$ 98.000"));
  assert.ok(html.includes("Mercado Pago: $ 50.000 → $ 12.000") && html.includes("Galicia: $ 70.000 → $ 10.000"));
  assert.ok(html.includes('id="descontar" checked'), "descontar viene tildado");
  assert.ok(!html.includes("<img"), "escapado");
  assert.equal(agregarPago(GASTOS[1], { fecha: HOY, monto: 38000 }).estado, "pagado");
});

test("Disponibilidad: el efectivo se muestra con el saldo de la solapa Efectivo (negativo en rojo, '…' mientras se lee)", () => {
  const con = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: { ...DISP, efectivo: 1000000 }, plan: {}, efectivo: { saldo: 1000000, listo: true } });
  assert.match(con, /id="disp-efectivo-valor">\$ 1\.000\.000</);
  const neg = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: { ...DISP, efectivo: -5000 }, plan: {}, efectivo: { saldo: -5000, listo: true } });
  assert.match(neg, /class="valor rojo" id="disp-efectivo-valor">-\$ 5\.000</);
  assert.ok(neg.includes("acá cuenta como $ 0"));
  const leyendo = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: DISP, plan: {}, efectivo: { saldo: 0, listo: false } });
  assert.match(leyendo, /id="disp-efectivo-valor">…</);
});

test("confirmación de pagos con Efectivo: no ofrece descontarlo a mano (baja solo desde la solapa Efectivo)", () => {
  const plan = { b: { fuente: "efectivo", monto: 38000 } };
  const pagos = pagosDelPlan(plan, gastosAPagar(GASTOS, HOY), HOY);
  const solo = htmlConfirmarPagos({ pagos, disp: { ...DISP, efectivo: 100000 }, hoy: HOY });
  assert.ok(!solo.includes('id="descontar"'), "sin otros lugares no hay nada para descontar a mano");
  assert.ok(solo.includes("Efectivo $ 100.000 → $ 62.000") && solo.includes("baja solo el efectivo disponible"));
  const mixto = htmlConfirmarPagos({
    pagos: pagosDelPlan({ ...plan, "a~2026-11": { fuente: "galicia", monto: 60000 } }, gastosAPagar(GASTOS, HOY), HOY),
    disp: { ...DISP, efectivo: 100000 }, hoy: HOY,
  });
  assert.ok(mixto.includes('id="descontar" checked') && mixto.includes("Galicia: $ 70.000 → $ 10.000"));
  assert.ok(!/Descontar lo pagado de lo disponible \([^)]*Efectivo/.test(mixto), "el efectivo no figura en el descuento manual");
});

test("Efectivo: saldo grande, ingresos y egresos del mes y la lista con el saldo de cada movimiento", () => {
  const resumen = resumenEfectivo(
    [{ id: "m1", fecha: "2026-12-22", tipo: "ingreso", monto: 300000, concepto: "Caja del sábado", por: "ana@ejemplo.com" }],
    [g("luz", "Luz", 40000, "2026-12-22", { pagos: [{ fecha: "2026-12-22", monto: 40000, forma: "efectivo" }], estado: "pagado" })],
  );
  const html = htmlEfectivo({ resumen, mes: "2026-12", hoy: "2026-12-22" });
  assert.match(html, /Efectivo disponible/);
  assert.match(html, /id="efectivo-saldo">\$ 1\.260\.000</);
  assert.match(html, /Ingresos<\/span><strong class="verde">\$ 300\.000/);
  assert.match(html, /Egresos<\/span><strong class="rojo">\$ 40\.000/);
  assert.ok(html.includes("Saldo inicial") && html.includes("Caja del sábado") && html.includes("Pago de Luz"));
  assert.ok(html.includes("Cargado por ana@ejemplo.com") && html.includes('data-efe="editar" data-mid="m1"'), "los cargados a mano se pueden corregir");
  assert.equal((html.match(/data-efe="editar"/g) ?? []).length, 1, "los pagos y el saldo inicial no se editan acá");
  assert.ok(html.includes('data-efe="ingreso"') && html.includes('data-efe="egreso"'));
  assert.match(html, /Efectivo después: <b class="">\$ 1\.260\.000/);
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html));
});

test("Efectivo: negativo = 'Faltante' en rojo; mes sin movimientos; sin permiso; leyendo", () => {
  const neg = htmlEfectivo({ resumen: resumenEfectivo([{ id: "m", fecha: "2026-12-22", tipo: "egreso", monto: 1200000, concepto: "Compra" }], []), mes: "2026-12", hoy: "2026-12-22" });
  assert.ok(neg.includes("Faltante de efectivo") && neg.includes('id="efectivo-saldo">$ 200.000<'));
  assert.ok(!neg.includes("deuda-monto ef-saldo favor"), "el faltante no va en verde");
  const vacio = htmlEfectivo({ resumen: resumenEfectivo([], []), mes: "2027-01", hoy: "2026-12-22" });
  assert.ok(vacio.includes("Diciembre 2026") && vacio.includes('<option value="2027-01"') === false, "un mes que no existe vuelve al mes de hoy");
  const otro = htmlEfectivo({ resumen: resumenEfectivo([{ id: "m", fecha: "2027-01-05", tipo: "ingreso", monto: 10, concepto: "x" }], []), mes: "2027-02", hoy: "2027-01-10" });
  assert.ok(otro.includes("Enero 2027"));
  const nada = htmlEfectivo({ resumen: resumenEfectivo([], []), mes: "todos", hoy: "2026-12-22" });
  assert.ok(nada.includes("Saldo inicial"), "en todos los meses está el saldo inicial");
  const futuro = htmlEfectivo({ resumen: resumenEfectivo([], []), mes: "2027-01", hoy: "2027-01-10" });
  assert.ok(futuro.includes("No hay movimientos en Enero 2027."));
  assert.ok(htmlEfectivo({ resumen: resumenEfectivo([], []), mes: "2026-12", hoy: "2026-12-22", estado: "sin-permiso" }).includes("falta actualizar las reglas"));
  assert.ok(htmlEfectivo({ resumen: resumenEfectivo([], []), mes: "2026-12", hoy: "2026-12-22", estado: "cargando" }).includes('id="efectivo-saldo">…<'));
});

test("Efectivo: lo que escribe la gente se escapa", () => {
  const resumen = resumenEfectivo([{ id: 'x"><b>', fecha: "2026-12-22", tipo: "egreso", monto: 1, concepto: MALO, por: MALO }], []);
  const html = htmlEfectivo({ resumen, mes: "2026-12", hoy: "2026-12-22" });
  assert.ok(!html.includes("<img") && !html.includes('onerror="alert') && !html.includes('"><b>'));
  assert.ok(html.includes("&lt;img src=x"));
  const form = htmlFormMovimiento({ movimiento: { id: "m", fecha: "2026-12-22", tipo: "egreso", monto: 1, concepto: MALO }, hoy: "2026-12-22" });
  assert.ok(!form.includes("<img") && !form.includes('onerror="alert'));
});

test("formulario de movimiento de efectivo: nuevo (con el tipo elegido) y corregir (con Eliminar y el monto con puntos)", () => {
  const nuevo = htmlFormMovimiento({ tipo: "egreso", hoy: "2026-12-22" });
  assert.ok(nuevo.includes("Cargar egreso de efectivo") && nuevo.includes('<option value="egreso" selected>'));
  assert.ok(nuevo.includes('value="2026-12-22"') && nuevo.includes('min="2026-12-21"') && nuevo.includes('max="2026-12-22"'));
  assert.ok(!nuevo.includes('data-efe="eliminar"') && !nuevo.includes("data-mid"));
  const ed = htmlFormMovimiento({ movimiento: { id: "m1", fecha: "2026-12-22", tipo: "ingreso", monto: 1234567.5, concepto: "Caja" }, hoy: "2026-12-22" });
  assert.ok(ed.includes("Corregir movimiento") && ed.includes('data-efe="eliminar"') && ed.includes('data-mid="m1"'));
  assert.ok(ed.includes('value="1.234.567,50"') && ed.includes("Se carga como $ 1.234.567,50"));
  assert.equal(textoMovimientoCargado({ tipo: "egreso", monto: 2500 }), "Egreso de $ 2.500 guardado.");
  assert.equal(textoMovimientoCargado({ tipo: "ingreso", monto: 2500.5 }), "Ingreso de $ 2.500,50 guardado.");
});

test("estado de la versión: los 4 casos, con lo publicado escapado", () => {
  assert.match(htmlEstadoVersion({ hay: "revisando" }), /Buscando actualizaciones/);
  assert.match(htmlEstadoVersion({ hay: "al-dia" }), /Tenés la última versión/);
  assert.match(htmlEstadoVersion({ hay: "sin-datos" }), /No se pudo comprobar/);
  const nueva = htmlEstadoVersion({ hay: "nueva", remota: { numero: "1.2.0", fecha: "2026-12-05" } });
  assert.match(nueva, /Hay una versión nueva: 1\.2\.0 · 05\/12\/2026/);
  assert.ok(nueva.includes('data-config="actualizar"'));
  assert.match(htmlEstadoVersion({ hay: "nueva", remota: {} }), /Hay una versión nueva\./, "sin número ni fecha igual avisa");
  assert.ok(!htmlEstadoVersion({ hay: "nueva", remota: { numero: "<b>x</b>" } }).includes("<b>x</b>"));
});

test("Configuración: con cuenta (nube) ofrece contraseña, email y cerrar sesión; en demo solo 'Acerca de'", () => {
  const version = { numero: "1.1.0", fecha: "2026-11-29" };
  const nube = htmlConfig({ modo: "nube", email: MALO, puedeCambiarEmail: true, version, estadoVersion: { hay: "al-dia" } });
  assert.ok(!nube.includes("<img"), "el email se escapa");
  for (const texto of ["Cambiar contraseña", 'id="form-clave"', "Cambiar email de ingreso", 'id="form-email"', "Cerrar sesión", "1.1.0", "29/11/2026", "Buscar actualizaciones", "Tenés la última versión"]) {
    assert.ok(nube.includes(texto), `falta "${texto}"`);
  }
  assert.ok(nube.includes('autocomplete="current-password"') && nube.includes('autocomplete="new-password"'), "los gestores de contraseñas entienden los campos");
  const sinPermiso = htmlConfig({ modo: "nube", email: "a@b.c", puedeCambiarEmail: false, version, estadoVersion: { hay: "al-dia" } });
  assert.ok(!sinPermiso.includes('id="form-email"') && sinPermiso.includes("falta actualizar las reglas de Firebase"), "sin reglas nuevas no se ofrece cambiar el email");
  assert.ok(sinPermiso.includes('id="form-clave"'), "pero la contraseña sí");
  const demo = htmlConfig({ modo: "demo", email: "demo", puedeCambiarEmail: false, version, estadoVersion: { hay: "al-dia" } });
  assert.ok(demo.includes("modo demo") && !demo.includes('id="form-clave"') && !demo.includes('data-config="salir"') && demo.includes("1.1.0"));
  assert.ok(htmlConfig({ modo: "demo", email: "", puedeCambiarEmail: false, version: { numero: "1.1.0", fecha: "" }, estadoVersion: { hay: "al-dia" } }).includes("—"), "sin fecha muestra un guion");
});

test("Notificaciones en Configuración: cada estado dice qué pasa y qué hacer", () => {
  const activas = htmlNotificaciones({ tipo: "activas" });
  assert.ok(activas.includes('data-config="notif" checked') && !activas.includes("disabled"), "interruptor encendido y usable");
  assert.ok(activas.includes("vencimientos del día") && activas.includes("cada pago registrado") && activas.includes("cuenta saldada"));
  assert.ok(activas.includes('data-config="notif-probar"'), "se puede ver una notificación de prueba");
  for (const tipo of ["apagadas", "por-activar"]) {
    const html = htmlNotificaciones({ tipo });
    assert.ok(html.includes('data-config="notif"') && !html.includes("checked") && !html.includes("disabled"), `${tipo}: apagado pero se puede encender`);
    assert.ok(!html.includes("notif-probar"));
  }
  assert.ok(htmlNotificaciones({ tipo: "por-activar" }).includes("falta tu permiso"));
  const bloqueadas = htmlNotificaciones({ tipo: "bloqueadas" });
  assert.ok(bloqueadas.includes("disabled") && bloqueadas.includes("ajustes del navegador"));
  const ios = htmlNotificaciones({ tipo: "no-soportado", motivo: "ios-sin-instalar" });
  assert.ok(ios.includes("disabled") && ios.includes("Agregar a pantalla de inicio") && ios.includes("iOS 16.4"));
  assert.ok(htmlNotificaciones({ tipo: "no-soportado", motivo: "navegador" }).includes("Este navegador no permite"));
  assert.ok(htmlNotificaciones({ tipo: "revisando" }).includes("Comprobando"));
});

test("Configuración: la sección Notificaciones está con cuenta (nube) y no en la demo", () => {
  const version = { numero: "1.2.0", fecha: "2026-12-05" };
  const nube = htmlConfig({ modo: "nube", email: "a@b.c", puedeCambiarEmail: true, version, estadoVersion: { hay: "al-dia" }, estadoNotif: { tipo: "activas" } });
  assert.ok(nube.includes("Notificaciones") && nube.includes('id="cfg-notif"') && nube.includes('data-config="notif" checked'));
  assert.ok(nube.indexOf("Notificaciones") < nube.indexOf("Acerca de la app"));
  const demo = htmlConfig({ modo: "demo", email: "demo", puedeCambiarEmail: false, version, estadoVersion: { hay: "al-dia" } });
  assert.ok(!demo.includes('id="cfg-notif"'));
});

// ---- Deuda Copani ------------------------------------------------------------------------------

const remitoDe = (id, nro, fecha, importe, pagos = []) =>
  pagos.reduce((x, p) => agregarPago(x, p), { id, ...crearRemito({ nro, fecha, importe }, `2026-11-20T10:00:0${id.length}Z`) });
const REMITOS = remitosDe([
  remitoDe("a", MALO, "2026-11-02", 1077271.2, [{ fecha: "2026-11-14", monto: 500000, forma: "efectivo", nota: MALO }]),
  remitoDe("bb", "195", "2026-11-03", 404300, [{ fecha: "2026-11-15", monto: 450000, forma: "transferencia" }]),
  remitoDe("ccc", "207", "2026-11-14", 98640),
]);
const DEUDA = { monto: 37912714.47, fecha: "2026-11-14" };

test("Deuda Copani: arriba la deuda grande con 'Cargada al…', bajas de la deuda, saldo y los botones", () => {
  const html = htmlDeuda({ deuda: DEUDA, detalles: REMITOS, hoy: "2026-11-30" });
  assert.ok(!html.includes(">$ 37.912.714,47<"), "con un excedente de 45.700 la deuda grande ya no es la cargada");
  assert.ok(html.includes(">$ 37.867.014,47<"), "deuda = cargada − excedentes (45.700)");
  assert.ok(html.includes("Cargada al 14/11/2026: $ 37.912.714,47"));
  assert.ok(html.includes("Bajas de la deuda") && html.includes("Devoluciones y pagos aplicados a la deuda") && html.includes("$ 45.700,00"));
  assert.ok(!html.includes("Excedentes aplicados"));
  assert.ok(html.indexOf("Bajas de la deuda congelada") > html.indexOf('data-deuda="detalle-pagos"') && html.indexOf("Bajas de la deuda congelada") < html.indexOf("Detalle de remitos"), "la sección de bajas va antes de los remitos");
  assert.ok(html.includes('data-deuda="editar-pago" data-clave=') && html.includes('data-deuda="eliminar-pago" data-clave='), "cada baja se edita y se elimina");
  assert.ok(html.includes("Saldo pendiente remitos") && html.includes("$ 675.911,20") && html.includes("2 remitos con saldo"));
  for (const accion of ["reporte", "cargar-deuda", "cargar-remito", "cargar-pago"]) assert.ok(html.includes(`data-deuda="${accion}"`), accion);
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html));
});

test("Deuda Copani: sin deuda cargada muestra '—' y el pedido de cargarla; sin remitos explica qué hacer", () => {
  const html = htmlDeuda({ deuda: null, detalles: [], hoy: "2026-11-30" });
  assert.ok(html.includes(">—<") && html.includes("Todavía no cargaste la deuda"));
  assert.ok(html.includes("Todavía no hay remitos"));
  assert.ok(!html.includes("deuda-totales"));
});

test("Deuda Copani: cada remito muestra Pagado (verde), A pagar (naranja) o Vencido (rojo), sus cifras y escapa lo que escribe la gente", () => {
  const html = htmlListaRemitos(REMITOS, { hoy: "2026-11-30" });
  assert.ok(!html.includes("<img") && !html.includes('onerror="alert'), "el número de remito no se interpreta como HTML");
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.equal((html.match(/badge estado-pagado/g) ?? []).length, 1, "el 195 está pagado (y sobró plata: esa baja de la deuda no se muestra en el remito)");
  assert.equal((html.match(/badge estado-vencido/g) ?? []).length, 2, "los otros dos, pendientes y ya vencidos (vencían el 09/11 y el 21/11)");
  assert.ok(html.includes(">Vencido<") && html.includes(">Pagado<"));
  assert.equal((htmlListaRemitos(REMITOS, { hoy: "2026-11-15" }).match(/badge estado-a_pagar/g) ?? []).length, 1, "el 207 todavía no vence el 15/11: A pagar");
  assert.ok(html.indexOf("Remito 207") < html.indexOf("Remito 195"), "el más nuevo primero");
  assert.ok(!html.includes("Excedente") && !html.includes("$ 45.700,00"), "el remito no muestra lo que bajó la deuda");
  assert.ok(html.includes("$ 404.300,00") && html.includes("$ 98.640,00") && html.includes("vence 21/11/2026"));
  assert.ok(html.includes("Venció hace 9 días") && html.includes("Detalle (1)"));
  assert.ok(!html.includes("remito-pagos"), "los pagos se ven solo con el detalle abierto");
});

test("Deuda Copani: el detalle abierto lista los pagos con forma y nota por lo aplicado al remito; el buscador filtra", () => {
  const abierto = htmlListaRemitos(REMITOS, { abiertos: new Set(["bb"]), hoy: "2026-11-30" });
  assert.ok(abierto.includes("remito-pagos") && abierto.includes("Transferencia") && abierto.includes("<strong>$ 404.300,00</strong>"), "el pago figura por lo que se aplicó al remito, no por los $ 450.000");
  assert.ok(abierto.includes("Además, $ 45.700,00 de este pago bajaron la deuda (ver “Bajas de la deuda”)."), "y avisa que el resto del pago bajó la deuda");
  assert.ok(abierto.includes('data-deuda="quitar-pago" data-rid="bb" data-indice="0"'));
  const conNota = htmlListaRemitos(REMITOS, { abiertos: new Set(["a"]), hoy: "2026-11-30" });
  assert.ok(!conNota.includes("<img src=x") && conNota.includes("Efectivo"), "la nota del pago también se escapa");
  assert.ok(htmlListaRemitos(REMITOS, { busqueda: "207" }).includes("Remito 207") && !htmlListaRemitos(REMITOS, { busqueda: "207" }).includes("Remito 195"));
  assert.ok(htmlListaRemitos(REMITOS, { busqueda: "zzz" }).includes("No hay remitos que coincidan"));
  assert.ok(!htmlListaRemitos(REMITOS, { hoy: "2026-11-30" }).includes('data-id='), "no usa data-id (lo usa la lista de Gastos para abrir un gasto)");
});

test("Deuda Copani: totales al pie", () => {
  const html = htmlTotalesRemitos(REMITOS);
  assert.ok(html.includes("3 remitos") && html.includes("$ 1.580.211,20") && html.includes("$ 904.300,00") && html.includes("$ 675.911,20"));
  assert.ok(!html.includes("Excedente") && !html.includes("$ 45.700,00"), "los totales de remitos no incluyen lo que bajó la deuda");
});

test("Deuda Copani: formularios (deuda, remito nuevo y editado, pago)", () => {
  const fd = htmlFormDeuda({ deuda: DEUDA, hoy: "2026-11-30" });
  assert.ok(fd.includes('value="37.912.714,47"') && fd.includes('value="2026-11-14"') && fd.includes("Se carga como $ 37.912.714,47"));
  assert.ok(htmlFormDeuda({ deuda: null, hoy: "2026-11-30" }).includes('value="2026-11-30"'));
  const fr = htmlFormRemito({ hoy: "2026-11-30" });
  assert.ok(fr.includes("Cargar remito") && fr.includes("por defecto 7 días después de la fecha del remito") && fr.includes('data-rid=""'));
  assert.ok(fr.includes('name="vence" type="date" value="2026-12-07" data-propio="0"') && fr.includes("Plazo: 7 días desde la fecha del remito (el habitual)."), "vencimiento por defecto: 7 días");
  assert.ok(/data-deuda="vence-habitual" hidden/.test(fr), "sin un vencimiento propio no se ofrece 'volver a 7 días'");
  const fe = htmlFormRemito({ detalle: REMITOS[1], hoy: "2026-11-30" });
  assert.ok(fe.includes("Editar remito 195") && fe.includes('value="404.300,00"') && fe.includes('data-rid="bb"'));
  assert.ok(fe.includes('name="vence" type="date" value="2026-11-10" data-propio="0"'), "trae el vencimiento actual del remito (03/11 + 7)");
  const feAcordado = htmlFormRemito({ detalle: { ...REMITOS[1], vence: "2026-12-30" }, hoy: "2026-11-30" });
  assert.ok(feAcordado.includes('value="2026-12-30" data-propio="1"') && !/data-deuda="vence-habitual" hidden/.test(feAcordado) && feAcordado.includes("acuerdo distinto del habitual de 7"), "uno con otro plazo se marca como propio y ofrece volver a 7 días");
  const feNA = htmlFormRemito({ detalle: { ...REMITOS[1], nro: "N/A" }, hoy: "2026-11-30" });
  assert.ok(feNA.includes('name="nro" maxlength="20" autocomplete="off" placeholder="Ej. 189 (vacío = N/A)" value=""'), "N/A se muestra como vacío");
  const fp = htmlFormPago({ detalles: REMITOS, hoy: "2026-11-30" });
  const empezar = fp.match(/<select name="empezar">[\s\S]*?<\/select>/)[0];
  assert.ok(fp.includes("Automático: el más antiguo") && !/ selected>/.test(empezar), "por defecto es automático (no se elige un remito)");
  assert.ok(/<option value="ccc">Remito 207 · 14\/11 · saldo \$ 98\.640,00/.test(fp), "'Empezar por' lista los remitos con saldo");
  assert.ok(!fp.includes('value="bb"'), "y no los que ya están pagados");
  assert.ok(fp.includes("Transferencia") && fp.includes("Efectivo") && fp.includes("Cheque") && fp.includes('name="nota"') && fp.includes('name="empezar"'));
  assert.ok(fp.includes("empezando por el más antiguo") && fp.includes('id="vista-pago"'));
  assert.ok(/<option value="a" selected>/.test(htmlFormPago({ detalles: REMITOS, idSel: "a", hoy: "2026-11-30" })), "con '+ Pago' queda elegido ese remito");
  assert.ok(/<option value="bb" selected>Remito 195 · 03\/11 · pagado/.test(htmlFormPago({ detalles: REMITOS, idSel: "bb", hoy: "2026-11-30" })));
});

test("Deuda Copani: lo que se lee de un monto escrito", () => {
  assert.equal(textoVistaMonto(""), "");
  assert.equal(textoVistaMonto("37912714.47"), "Se carga como $ 37.912.714,47");
  assert.equal(textoVistaMonto("1.500"), "Se carga como $ 1.500,00");
  assert.match(textoVistaMonto("abc"), /No se entiende el monto/);
});

test("Deuda Copani: la vista previa del pago muestra cómo se reparte entre los remitos y cuánto baja la deuda", () => {
  // Pendientes: el del nombre raro (a, 02/11, saldo 577.271,20) y el 207 (14/11, saldo 98.640); el 195 está pagado.
  const [a, b, c] = REMITOS;
  const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.match(htmlVistaPago(REMITOS, null), /Escribí el monto para ver cómo se reparte/);
  assert.match(htmlVistaPago(REMITOS, 0), /Escribí el monto/);
  const parcial = texto(htmlVistaPago(REMITOS, 40000));
  assert.ok(parcial.includes("$ 40.000,00 le quedan $ 537.271,20 de saldo") && !parcial.includes("Deuda congelada") && !parcial.includes("Remito 207"), "el más antiguo primero: " + parcial);
  const dos = texto(htmlVistaPago(REMITOS, 600000));
  assert.ok(dos.indexOf("$ 577.271,20 queda pagado") < dos.indexOf("Remito 207 $ 22.728,80"), "pasa al siguiente: " + dos);
  assert.ok(dos.includes("Remito 207 $ 22.728,80 le quedan $ 75.911,20 de saldo"), dos);
  const todo = texto(htmlVistaPago(REMITOS, 700000));
  assert.ok(todo.includes("$ 577.271,20 queda pagado") && todo.includes("Remito 207 $ 98.640,00 queda pagado"), todo);
  assert.ok(todo.includes("Deuda congelada − $ 24.088,80 lo que sobra después de saldar los remitos") && !todo.includes("se anota"), "el remanente baja la deuda, sin decir en qué remito: " + todo);
  const sola = texto(htmlVistaPago([b], 1000));
  assert.ok(sola.includes("Deuda congelada − $ 1.000,00 no hay remitos pendientes: todo baja la deuda") && !sola.includes("Remito 195 $"), sola);
  assert.ok(texto(htmlVistaPago(REMITOS, 50, "ccc")).includes("Remito 207 $ 50,00"), "con 'Empezar por' arranca por ese");
  assert.ok(!htmlVistaPago(REMITOS, 600000).includes("<img"), "el número de remito se escapa");
  assert.ok(a.nro === MALO && c.nro === "207");
});

const sinEtiquetas = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("Deuda Copani: 'Cargar pago' permite elegir si es pago o devolución de mercadería y a qué se imputa", () => {
  const fp = htmlFormPago({ detalles: REMITOS, hoy: "2026-12-22" });
  assert.ok(fp.includes("Cargar pago o devolución") && fp.includes("<label>Tipo") && fp.includes("<label>Se imputa"));
  assert.ok(/<select name="tipo"><option value="pago" selected>Pago<\/option><option value="devolucion">Devolución de mercadería<\/option><\/select>/.test(fp), "por defecto es un pago");
  assert.ok(/<select name="destino"><option value="remitos" selected>A los remitos pendientes<\/option><option value="deuda">A la deuda congelada<\/option><\/select>/.test(fp), "y se imputa a los remitos");
  assert.ok(fp.includes('id="campo-empezar">') && fp.includes('id="campo-forma">'), "'Empezar por' y 'Cómo se pagó' se ven");
  assert.ok(fp.includes('data-clave=""') && fp.includes("Registrar pago") && fp.includes('id="btn-guardar-pago"'));
  assert.equal(textoBotonPago({}), "Registrar pago");
  assert.equal(textoBotonPago({ tipo: "devolucion" }), "Registrar devolución");
  assert.equal(textoBotonPago({ tipo: "devolucion", editando: true }), "Guardar cambios");
});

test("Deuda Copani: 'Editar pago' trae lo cargado y oculta lo que no corresponde (devolución a la deuda)", () => {
  const lista = [
    { id: "a", ...crearRemito({ nro: "301", fecha: "2026-12-10", importe: 300000, vence: "2026-12-31" }, "2026-12-10T10:00:01Z") },
    { id: "b", ...crearRemito({ nro: "302", fecha: "2026-12-11", importe: 400000, vence: "2026-12-31" }, "2026-12-10T10:00:02Z") },
  ];
  const r = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", forma: "transferencia", nota: MALO, pagoId: "x1" });
  const cargado = lista.map((g) => r.partes.find((p) => p.id === g.id)?.gasto ?? g);
  const pago = pagoDeRemitos(cargado, "id:x1");
  const fe = htmlFormPago({ detalles: remitosSinPago(cargado, "id:x1"), hoy: "2026-12-22", pago });
  assert.ok(fe.includes("Editar pago") && fe.includes('data-clave="id:x1"') && fe.includes('data-pago-id="x1"') && fe.includes('value="435.000,00"') && fe.includes('value="2026-12-21"'));
  assert.ok(fe.includes('<option value="transferencia" selected>') && fe.includes("Guardar cambios"));
  assert.ok(!fe.includes("<img") && fe.includes("&lt;img src=x"), "la nota se escapa");
  assert.ok(fe.includes("Remito 301 · 10/12 · saldo $ 300.000,00"), "la lista de 'Empezar por' son los remitos sin ese pago (el 301 vuelve a estar pendiente)");
  const dev = htmlFormPago({ detalles: remitosSinPago(cargado, "id:x1"), hoy: "2026-12-22", pago: { ...pago, tipo: "devolucion", destino: "deuda", forma: "" } });
  assert.ok(dev.includes("Editar devolución") && dev.includes('<option value="devolucion" selected>') && dev.includes('<option value="deuda" selected>'));
  assert.ok(dev.includes('id="campo-empezar" hidden>') && dev.includes('id="campo-forma" hidden>'), "una devolución a la deuda no pide 'Empezar por' ni 'Cómo se pagó'");
  assert.ok(sinEtiquetas(dev).includes("Deuda congelada − $ 435.000,00 Los remitos quedan como están."), sinEtiquetas(dev));
  const juntos = htmlFormPago({ detalles: [], hoy: "2026-12-22", pago: { ...pago, juntados: true } });
  assert.ok(juntos.includes("se editan juntos"));
});

test("Deuda Copani: la vista previa de lo imputado a la deuda dice que los remitos no cambian", () => {
  const t = sinEtiquetas(htmlVistaPago(REMITOS, 435000, null, { tipo: "devolucion", destino: "deuda" }));
  assert.ok(t.startsWith("La devolución se imputa a la deuda congelada:") && t.includes("Deuda congelada − $ 435.000,00") && t.includes("Los remitos quedan como están.") && !t.includes("se anota"), t);
  assert.ok(!t.includes("queda pagado") && !t.includes("le quedan"), "no menciona saldos de remitos");
  assert.match(htmlVistaPago(REMITOS, null, null, { destino: "deuda" }), /cómo baja la deuda/);
  const aRemitos = sinEtiquetas(htmlVistaPago(REMITOS, 40000, null, { tipo: "devolucion", destino: "remitos" }));
  assert.ok(aRemitos.startsWith("La devolución se reparte así:") && aRemitos.includes("le quedan"), aRemitos);
  assert.ok(sinEtiquetas(htmlVistaPago(REMITOS, 40000)).startsWith("El pago se reparte así:"), "sin tipo ni destino, igual que antes");
});

test("Deuda Copani: el aviso al guardar dice qué se cargó y a qué se imputó", () => {
  const parte = (nro) => ({ nro });
  assert.equal(textoPagoCargado({ monto: 435000, tipo: "devolucion", destino: "deuda" }, { partes: [parte("302")], excedente: 435000 }), "Devolución de $ 435.000,00 imputada a la deuda congelada: los remitos quedan como estaban.");
  assert.equal(textoPagoCargado({ monto: 50000, tipo: "pago", destino: "deuda" }, { partes: [parte("302")], excedente: 50000 }), "Pago de $ 50.000,00 imputado a la deuda congelada: los remitos quedan como estaban.");
  assert.equal(textoPagoCargado({ monto: 100, tipo: "pago", destino: "remitos" }, { partes: [parte("1"), parte("2"), parte("3")], excedente: 0 }), "Pago de $ 100,00 cargado a los remitos 1, 2 y 3.");
  assert.equal(textoPagoCargado({ monto: 100, tipo: "devolucion", destino: "remitos" }, { partes: [parte("1")], excedente: 40 }), "Devolución de $ 100,00 cargada al remito 1. Sobraron $ 40,00: se descuentan de la deuda.");
});

test("Deuda Copani: un remito no muestra lo imputado a la deuda: ni en las cifras ni en su detalle (se ve en 'Bajas de la deuda')", () => {
  const g = agregarPago({ id: "z", ...crearRemito({ nro: "303", fecha: "2026-12-12", importe: 200000, vence: "2026-12-31" }, "2026-12-10T10:00:03Z") },
    { fecha: "2026-12-21", monto: 435000, tipo: "devolucion", destino: "deuda", pagoId: "d1", nota: "Mercadería devuelta" });
  const [d] = remitosDe([g]);
  const html = htmlRemito(d, { abierto: true, hoy: "2026-12-22" });
  const t = sinEtiquetas(html);
  assert.ok(!t.includes("Excedente") && !t.includes("Imputado a la deuda") && !t.includes("Mercadería devuelta") && !t.includes("$ 435.000,00"), t);
  assert.ok(t.includes("Todavía no tiene pagos cargados.") && t.includes("Detalle (0)"));
  assert.ok(!html.includes('data-deuda="editar-pago"') && !html.includes('data-deuda="quitar-pago"'), "no hay nada que editar en el remito");
  assert.ok(t.includes("Importe $ 200.000,00") && t.includes("Pago $ 0,00") && t.includes("Saldo pendiente $ 200.000,00"), "el remito sigue con todo su saldo: " + t);
  assert.equal((html.match(/<dt>/g) ?? []).length, 3, "tres cifras: importe, pago y saldo pendiente");
  const pagado = remitosDe([agregarPago(g, { fecha: "2026-12-22", monto: 250000, forma: "transferencia", pagoId: "p9" })])[0];
  const t2 = sinEtiquetas(htmlRemito(pagado, { abierto: true, hoy: "2026-12-22" }));
  assert.ok(t2.includes("Transferencia") && t2.includes("$ 200.000,00") && t2.includes("Además, $ 50.000,00 de este pago bajaron la deuda"), "un pago que cubrió el remito y sobró: el remito cuenta lo aplicado: " + t2);
  assert.ok(!t2.includes("$ 250.000,00"));
});

test("Deuda Copani: 'Bajas de la deuda congelada' lista cada pago o devolución que bajó la deuda, con Editar y Eliminar", () => {
  assert.equal(htmlBajasDeuda([]), "", "sin bajas no se muestra nada");
  const bajas = [
    { clave: "id:d1", fecha: "2026-12-23", tipo: "devolucion", forma: "", nota: MALO, monto: 435000, total: 435000, soloDeuda: true, cuenta: true },
    { clave: "id:p1", fecha: "2026-12-22", tipo: "pago", forma: "transferencia", nota: "", monto: 50000, total: 250000, soloDeuda: false, cuenta: true },
    { clave: "h:2026-11-01||||||", fecha: "2026-11-01", tipo: "pago", forma: "", nota: "", monto: 1000, total: 1000, soloDeuda: true, cuenta: false },
  ];
  const html = htmlBajasDeuda(bajas);
  const t = sinEtiquetas(html);
  assert.ok(t.includes("Bajas de la deuda congelada") && t.includes("No cambian ningún remito"));
  assert.ok(t.includes("23/12/2026 Devolución de mercadería") && t.includes("− $ 435.000,00") && t.includes("Transferencia") && t.includes("− $ 50.000,00"), t);
  assert.ok(t.includes("Parte de un pago de $ 250.000,00: el resto cubrió remitos."), "un pago que también cubrió remitos lo aclara");
  assert.ok(t.includes("Es anterior a la fecha de la deuda cargada"), "una baja vieja avisa que no se descuenta");
  assert.ok(!html.includes("<img") && html.includes("&lt;img src=x"), "la nota se escapa");
  assert.equal((html.match(/data-deuda="editar-pago"/g) ?? []).length, 3);
  assert.equal((html.match(/data-deuda="eliminar-pago"/g) ?? []).length, 3);
  assert.ok(html.includes('data-clave="id:d1"') && html.includes("devolucion"), "la devolución se distingue");
});

test("Detalle de pagos de Deuda Copani: devolución con su tipo, aparte del total pagado, y con Editar / Eliminar (solo ahí)", () => {
  const lista = [{ id: "a", ...crearRemito({ nro: "301", fecha: "2026-12-10", importe: 300000, vence: "2026-12-31" }, "2026-12-10T10:00:01Z") }];
  const dev = repartirPago(remitosDe(lista), { monto: 435000, fecha: "2026-12-21", tipo: "devolucion", destino: "deuda", pagoId: "d1" });
  const pag = repartirPago(remitosDe([dev.partes[0].gasto]), { monto: 50000, fecha: "2026-12-20", forma: "efectivo", pagoId: "p1" });
  const filas = filasDePagos([pag.partes[0].gasto], { soloRemitos: true });
  const html = htmlPagosRealizados({ filas, ambito: "deuda" });
  const t = sinEtiquetas(html);
  assert.ok(t.includes("Total pagado $ 50.000,00 1 pago") && t.includes("Devoluciones $ 435.000,00 1 devolución de mercadería (no es plata pagada)") && t.includes("Bajó la deuda $ 435.000,00"), t);
  assert.ok(t.includes("Tipo Devolución de mercadería") && t.includes("Forma de pago Efectivo"));
  assert.equal((html.match(/data-pago="editar"/g) ?? []).length, 2);
  assert.equal((html.match(/data-pago="eliminar"/g) ?? []).length, 2);
  assert.ok(html.includes('data-clave="id:d1"') && html.includes('data-clave="id:p1"'));
  assert.ok(!htmlPagosRealizados({ filas, ambito: "gastos" }).includes('data-pago="editar"'), "en Gastos no se edita: se hace en Deuda Copani");
  assert.ok(!htmlPagosRealizados({ filas: filas.map((f) => ({ ...f, editable: false })), ambito: "deuda" }).includes('data-pago="editar"'), "lo que no es editable no lleva botones");
});

test("Configuración: sección 'Contacto Copani' con nombre y WhatsApp, en la nube y en la demo; lo escrito se escapa", () => {
  const base = { modo: "nube", email: "ana@ejemplo.com", puedeCambiarEmail: true, version: { numero: "1.4.0", fecha: "2026-12-01" }, estadoVersion: { hay: "al-dia" } };
  for (const modo of ["nube", "demo"]) {
    const html = htmlConfig({ ...base, modo });
    assert.ok(html.includes("Contacto Copani") && html.includes('id="form-contacto"') && html.includes('name="nombre"') && html.includes('name="whapp"'), modo);
    assert.ok(html.includes("Guardar contacto"));
  }
  const lleno = htmlConfig({ ...base, contacto: { nombre: MALO, whapp: "11 2345-6789" } });
  assert.ok(!lleno.includes("<img") && lleno.includes("&lt;img src=x"), "el nombre se escapa");
  assert.ok(lleno.includes('value="11 2345-6789"') && lleno.includes("Se usará +5491123456789"));
  assert.ok(htmlContacto().includes('value=""'));
  assert.equal(textoVistaWhapp(""), "");
  assert.equal(textoVistaWhapp("+54 9 11 2345-6789"), "Se usará +5491123456789");
  assert.match(textoVistaWhapp("123"), /Todavía no parece un número válido/);
});

test("Deuda Copani: el botón 'Enviar a Contacto Copani' está junto a 'Extraer reporte'", () => {
  const html = htmlDeuda({ deuda: DEUDA, detalles: REMITOS, hoy: "2026-11-30" });
  assert.ok(html.includes('data-deuda="enviar-reporte"') && html.includes("Enviar a Contacto Copani") && html.includes('data-deuda="reporte"'));
});

test("Deuda Copani: botones de filtro (Pendientes, A pagar, Vencidos, Pagados, Todos) con su cantidad; por defecto se ven los pendientes", () => {
  // Al 15/11: el remito del nombre raro (venció el 09/11) está Vencido; el 207 (vence el 21/11) está A pagar; el 195 está Pagado.
  const hoy = "2026-11-15";
  const chips = htmlFiltrosRemitos(REMITOS, "pendientes", hoy);
  for (const [clave, texto, n] of [["pendientes", "Pendientes", 2], ["a_pagar", "A pagar", 1], ["vencido", "Vencidos", 1], ["pagado", "Pagados", 1], ["todos", "Todos", 3]]) {
    assert.ok(chips.includes(`data-filtro-remito="${clave}" aria-pressed="${clave === "pendientes"}">${texto} (${n})</button>`), `${texto} (${n})`);
  }
  const inicial = htmlDeuda({ deuda: DEUDA, detalles: REMITOS, hoy });
  assert.ok(inicial.includes('aria-pressed="true">Pendientes (2)'), "por defecto: Pendientes");
  assert.ok(inicial.includes("Remito 207") && inicial.includes("&lt;img src=x") && !inicial.includes("Remito 195"), "se ven los que hay que pagar (A pagar y Vencidos) y no los pagados");
  const lista = (filtro, busqueda = "") => htmlListaRemitos(REMITOS, { hoy, filtro, busqueda });
  assert.ok(lista("a_pagar").includes("Remito 207") && !lista("a_pagar").includes("&lt;img") && !lista("a_pagar").includes("Remito 195"));
  assert.ok(lista("vencido").includes("&lt;img") && !lista("vencido").includes("Remito 207"));
  assert.ok(lista("pagado").includes("Remito 195") && !lista("pagado").includes("Remito 207"));
  assert.ok(["Remito 195", "Remito 207", "&lt;img"].every((t) => lista("todos").includes(t)));
  // mismo orden de siempre: el más nuevo arriba
  assert.ok(lista("pendientes").indexOf("Remito 207") < lista("pendientes").indexOf("&lt;img"));
  // el buscador se combina con el filtro
  assert.ok(lista("pendientes", "207").includes("Remito 207") && !lista("pendientes", "207").includes("&lt;img"));
  assert.ok(lista("pendientes", "195").includes("No hay remitos que coincidan con la búsqueda entre los pendientes de pago.") && lista("pendientes", "195").includes("Buscar en Todos (1)"), "si lo buscado está en otro filtro lo ofrece");
  assert.ok(!lista("todos", "zzz").includes("Buscar en Todos"));
});

test("Deuda Copani: carteles cuando un filtro no tiene remitos, y los totales avisan que incluyen los que no se ven", () => {
  const pagados = REMITOS.filter((d) => d.estado === "pagado");
  assert.ok(htmlListaRemitos(pagados, { hoy: "2026-11-30", filtro: "pendientes" }).includes("No hay remitos pendientes de pago.") && htmlListaRemitos(pagados, { hoy: "2026-11-30", filtro: "pendientes" }).includes("Ver todos (1)"));
  assert.ok(htmlListaRemitos(REMITOS, { hoy: "2026-11-30", filtro: "a_pagar" }).includes("No hay remitos por vencer."));
  assert.ok(htmlListaRemitos(pagados, { hoy: "2026-11-30", filtro: "vencido" }).includes("No hay remitos vencidos."));
  assert.ok(htmlListaRemitos(REMITOS.filter((d) => d.estado !== "pagado"), { hoy: "2026-11-30", filtro: "pagado" }).includes("Todavía no hay remitos pagados."));
  assert.ok(!htmlListaRemitos(pagados, { hoy: "2026-11-30", filtro: "todos" }).includes("No hay remitos"), "Todos siempre muestra la lista");
  const tot = htmlTotalesRemitos(REMITOS, { ocultos: 1 });
  assert.ok(tot.includes("3 remitos") && tot.includes("Incluye también el remito que no se ve con este filtro."));
  assert.ok(htmlTotalesRemitos(REMITOS, { ocultos: 2 }).includes("los 2 remitos que no se ven"));
  assert.ok(!htmlTotalesRemitos(REMITOS).includes("Incluye también"));
  const html = htmlDeuda({ deuda: DEUDA, detalles: REMITOS, hoy: "2026-11-30" }); // por defecto Pendientes: el 195 pagado no se ve
  assert.ok(html.includes("Incluye también el remito que no se ve con este filtro."));
});

test("plazo del remito: cuántos días hay entre la fecha del remito y su vencimiento", () => {
  assert.equal(textoPlazoRemito("2026-11-02", "2026-11-09"), "Plazo: 7 días desde la fecha del remito (el habitual).");
  assert.equal(textoPlazoRemito("2026-11-02", "2026-12-02"), "Plazo: 30 días desde la fecha del remito (acuerdo distinto del habitual de 7).");
  assert.equal(textoPlazoRemito("2026-11-02", "2026-11-03"), "Plazo: 1 día desde la fecha del remito (acuerdo distinto del habitual de 7).");
  assert.equal(textoPlazoRemito("2026-11-02", "2026-11-02"), "Plazo: 0 días desde la fecha del remito (acuerdo distinto del habitual de 7).");
  assert.match(textoPlazoRemito("2026-11-02", "2026-11-01"), /no puede ser anterior/);
  assert.equal(textoPlazoRemito("", "2026-11-01"), "");
});
