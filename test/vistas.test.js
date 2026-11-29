import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlConfirmarPagos, htmlDisponibilidad, partesVivas, conPuntos } from "../docs/vista-disponibilidad.js";
import { htmlConfig, htmlEstadoVersion, htmlNotificaciones } from "../docs/vista-config.js";
import { agregarPago, gastosAPagar, hoyISO, pagosDelPlan } from "../docs/logica.js";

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

test("Disponibilidad: muestra el total, los 4 campos, el resultado y el planificador", () => {
  const html = htmlDisponibilidad({ gastos: GASTOS, hoy: HOY, disp: DISP, plan: {} });
  for (const texto of ["Total a pagar hoy (10/12/2026)", "$ 138.000", "Mercado Pago", "Mercado Pago Futuro", "Galicia", "Efectivo", "Total disponible", "$ 120.000", "Faltante", "$ 18.000", "¿Qué pagás hoy?", "Sugerir qué pagar"]) {
    assert.ok(html.includes(texto), `falta "${texto}"`);
  }
  assert.equal((html.match(/data-disp="/g) ?? []).length, 4, "cuatro campos");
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
  assert.match(p.total, /Vencidos: \$ 100\.000 \(1\) · Vencen hoy: \$ 38\.000 \(1\)/);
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
