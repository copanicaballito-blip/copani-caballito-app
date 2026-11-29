import { test } from "node:test";
import assert from "node:assert/strict";
import webpush from "web-push";
import { crearSerie } from "../../docs/logica.js";
import { ejecutar, leerConfigFirebase, tipoDeEjecucion } from "../ejecutar.js";
import { iniciarFirebaseFalso } from "./servidor-falso.js";
import { descifrar, iniciarPushFalso, nuevoDispositivo } from "./servicio-push-falso.js";

const SECRETO = "Proveedor Secreto SA";
const ENV = { ROBOT_EMAIL: "robot@ejemplo.com", ROBOT_CLAVE: "clave-robot" };
const CONFIG = { apiKey: "clave-publica", proyecto: "proyecto-de-prueba" };
const EVENTOS_CRON = { PROGRAMACION: "*/5 * * * *" };
const VENCIMIENTOS_CRON = { PROGRAMACION: "5 11 * * *" };
const AHORA = new Date("2026-12-04T11:05:00Z"); // viernes 4/12/2026, 08:05 en Argentina

const g = (descripcion, monto, fechaPago, extra = {}) => ({ descripcion, monto, fechaPago, estado: "a_pagar", pagos: [], ...extra });

/** Un Firebase falso, un servicio de push falso y tres celulares: el de Ana, el de Beto y uno que ya no existe (410). */
async function escenario({ suscribir = true, claves = true, eventos = true, respuestas = {}, gastos = true } = {}) {
  const push = await iniciarPushFalso({ respuestas: { "/celular-viejo": 410, ...respuestas } });
  const vapid = webpush.generateVAPIDKeys();
  const ana = nuevoDispositivo(push.url, "/celular-de-ana");
  const beto = nuevoDispositivo(push.url, "/celular-de-beto");
  const viejo = nuevoDispositivo(push.url, "/celular-viejo");
  const colecciones = {
    config: claves ? { push: { publica: vapid.publicKey, privada: vapid.privateKey, creadaEn: "2026-12-01T00:00:00Z" } } : {},
    suscripciones: suscribir ? { s1: ana.suscripcion, s2: beto.suscripcion, s3: viejo.suscripcion } : {},
    eventos: eventos ? {
      e1: { tipo: "pago", creadoEn: "2026-12-04T10:50:00.000Z", descripcion: SECRETO, fechaPago: "2026-11-20", montoGasto: 120000, monto: 20000, saldo: 100000, por: "ana@ejemplo.com", enviado: false },
      e2: { tipo: "saldada", creadoEn: "2026-12-04T10:55:00.000Z", descripcion: "Internet", fechaPago: "2026-12-02", montoGasto: 25000, monto: 25000, saldo: 0, por: "beto@ejemplo.com", enviado: false },
      e3: { tipo: "pago", creadoEn: "2026-12-01T10:00:00.000Z", descripcion: "Pago viejo", fechaPago: "2026-11-20", montoGasto: 1000, monto: 1000, saldo: 0, enviado: false }, // de hace 3 días
      e4: { tipo: "pago", creadoEn: "2026-12-04T09:00:00.000Z", descripcion: "Ya avisado", fechaPago: "2026-11-20", montoGasto: 1000, monto: 1000, saldo: 0, enviado: true },
    } : {},
    gastos: gastos ? {
      g1: g("Luz", 38000, "2026-12-04"),
      g2: g("Alquiler", 450000, "2026-12-04", { pagos: [{ fecha: "2026-12-01", monto: 100000 }] }),
      g3: g("Internet", 25000, "2026-12-04", { estado: "pagado" }),
      g4: g("Seguro", 20000, "2026-12-03"),
    } : {},
    recurrentes: gastos ? { r1: crearSerie({ descripcion: "Expensas", monto: 85000, fechaPago: "2026-12-04", estado: "a_pagar", pagos: [] }) } : {},
  };
  const firebase = await iniciarFirebaseFalso({ colecciones });
  process.env.AUTH_BASE = firebase.url;
  process.env.FIRESTORE_BASE = firebase.url;
  const registro = [];
  // El programa real usa `web-push`; el agente https de prueba acepta el certificado del servicio falso.
  const { crearEnviador } = await import("../enviar.js");
  const enviador = crearEnviador({ publica: vapid.publicKey, privada: vapid.privateKey, asunto: "https://ejemplo.com/", agente: push.agente });
  const correr = (extra, ahora = AHORA) => ejecutar({ env: { ...ENV, ...extra }, ahora, enviador, config: CONFIG, log: (t) => registro.push(t) });
  const cerrar = async () => {
    delete process.env.AUTH_BASE;
    delete process.env.FIRESTORE_BASE;
    await firebase.cerrar();
    await push.cerrar();
  };
  const textos = (celular, ruta) => push.pedidos.filter((p) => p.ruta === ruta).map((p) => JSON.parse(descifrar(p.cuerpo, celular)));
  return { firebase, push, ana, beto, correr, cerrar, registro, textos, vapid };
}

test("qué hacer según la programación (o lo que se elige a mano)", () => {
  assert.equal(tipoDeEjecucion({ programacion: "*/5 * * * *" }), "eventos");
  assert.equal(tipoDeEjecucion({ programacion: "5 11 * * *" }), "vencimientos");
  assert.equal(tipoDeEjecucion({ programacion: "9 9 * * *" }), null);
  assert.equal(tipoDeEjecucion({ programacion: "", tipo: "vencimientos" }), "vencimientos");
});

test("la apiKey y el proyecto salen del mismo archivo que usa la app", () => {
  const config = leerConfigFirebase();
  assert.match(config.apiKey, /^AIza/);
  assert.equal(config.proyecto, "copani-caballito-v02");
});

test("eventos: cada pago y cada cuenta saldada llega a todos los celulares, cifrado, y se marca como enviado", async () => {
  const e = await escenario();
  try {
    const r = await e.correr(EVENTOS_CRON);
    assert.deepEqual({ estado: r.estado, enviados: r.enviados, omitidos: r.omitidos, pendientes: r.pendientes, vencidas: r.vencidas }, { estado: "ok", enviados: 2, omitidos: 1, pendientes: 0, vencidas: 1 });
    // Ana y Beto recibieron los dos avisos, en orden
    for (const [celular, ruta] of [[e.ana, "/celular-de-ana"], [e.beto, "/celular-de-beto"]]) {
      const recibidas = e.textos(celular, ruta);
      assert.equal(recibidas.length, 2);
      assert.equal(recibidas[0].titulo, "Pago registrado");
      assert.equal(recibidas[0].cuerpo, `Ana pagó $ 20.000 de “${SECRETO}”. Saldo pendiente: $ 100.000.`);
      assert.equal(recibidas[1].titulo, "Cuenta saldada");
      assert.equal(recibidas[1].cuerpo, "“Internet” quedó pagada (último pago: $ 25.000).");
    }
    assert.ok(e.push.pedidos.some((p) => p.ruta === "/celular-viejo"), "se intentó con el celular que ya no existe...");
    assert.equal(e.firebase.datos.suscripciones.s3, undefined, "...y se lo dio de baja");
    assert.ok(e.firebase.datos.suscripciones.s1 && e.firebase.datos.suscripciones.s2, "los demás siguen");
    // marcas
    assert.equal(e.firebase.datos.eventos.e1.enviado, true);
    assert.equal(e.firebase.datos.eventos.e2.enviado, true);
    assert.equal(e.firebase.datos.eventos.e3.enviado, true, "el de hace 3 días se da por visto sin avisar");
    assert.ok(e.firebase.datos.eventos.e1.enviadoEn);
    assert.equal(e.firebase.datos.eventos.e4.enviadoEn, undefined, "los ya avisados no se tocan");
    assert.ok(!e.push.pedidos.some((p) => /Pago viejo/.test(descifrarSeguro(p, e))), "no se avisó el pago viejo");

    // una segunda pasada no repite nada
    const antes = e.push.pedidos.length;
    const otra = await e.correr(EVENTOS_CRON);
    assert.equal(otra.enviados, 0);
    assert.equal(e.push.pedidos.length, antes);
  } finally {
    await e.cerrar();
  }
});

function descifrarSeguro(pedido, e) {
  for (const [celular, ruta] of [[e.ana, "/celular-de-ana"], [e.beto, "/celular-de-beto"]]) if (pedido.ruta === ruta) return descifrar(pedido.cuerpo, celular);
  return "";
}

test("eventos: si el servicio de push falla a todos, NO se marcan y se reintenta en la próxima corrida", async () => {
  const e = await escenario({ respuestas: { "/celular-de-ana": 500, "/celular-de-beto": 503, "/celular-viejo": 500 } });
  try {
    const r = await e.correr(EVENTOS_CRON);
    assert.equal(r.enviados, 0);
    assert.equal(e.firebase.datos.eventos.e1.enviado, false);
    assert.ok(e.firebase.datos.suscripciones.s1, "un error pasajero no da de baja a nadie");
  } finally {
    await e.cerrar();
  }
});

test("eventos: sin celulares suscriptos no se avisa a nadie (y no se acumulan avisos viejos para el que se suscriba después)", async () => {
  const e = await escenario({ suscribir: false });
  try {
    const r = await e.correr(EVENTOS_CRON);
    assert.deepEqual({ enviados: r.enviados, omitidos: r.omitidos }, { enviados: 0, omitidos: 3 });
    assert.equal(e.push.pedidos.length, 0);
    assert.equal(e.firebase.datos.eventos.e1.enviado, true);
  } finally {
    await e.cerrar();
  }
});

test("vencimientos: avisa qué gastos vencen hoy (con los recurrentes) y no se repite en el día", async () => {
  const e = await escenario();
  try {
    const r = await e.correr(VENCIMIENTOS_CRON);
    assert.deepEqual({ estado: r.estado, gastos: r.gastos, entregadas: r.entregadas, vencidas: r.vencidas }, { estado: "ok", gastos: 3, entregadas: 2, vencidas: 1 });
    for (const [celular, ruta] of [[e.ana, "/celular-de-ana"], [e.beto, "/celular-de-beto"]]) {
      const [n] = e.textos(celular, ruta);
      assert.equal(n.titulo, "Hoy vencen 3 gastos");
      assert.equal(n.cuerpo, "Alquiler, Expensas y Luz. Total a pagar: $ 473.000."); // el alquiler cuenta lo que falta (350.000)
    }
    assert.ok(e.firebase.datos.informes["vencimientos-2026-12-04"], "queda la marca del día");
    const antes = e.push.pedidos.length;
    assert.equal((await e.correr(VENCIMIENTOS_CRON)).estado, "ya-enviado");
    assert.equal(e.push.pedidos.length, antes);
    // al día siguiente (sábado) no hay vencimientos: no avisa
    assert.equal((await e.correr(VENCIMIENTOS_CRON, new Date("2026-12-05T11:05:00Z"))).estado, "sin-vencimientos");
  } finally {
    await e.cerrar();
  }
});

test("vencimientos: sin dispositivos no marca el día (si alguien activa las notificaciones más tarde, todavía se avisa)", async () => {
  const e = await escenario({ suscribir: false });
  try {
    const r = await e.correr(VENCIMIENTOS_CRON);
    assert.deepEqual({ estado: r.estado, gastos: r.gastos }, { estado: "sin-dispositivos", gastos: 3 });
    assert.equal(e.firebase.datos.informes, undefined);
  } finally {
    await e.cerrar();
  }
});

test("sin claves todavía (nadie activó las notificaciones) no hace nada y lo dice", async () => {
  const e = await escenario({ claves: false });
  try {
    assert.deepEqual(await e.correr(EVENTOS_CRON), { tipo: "eventos", estado: "sin-claves" });
    assert.equal(e.push.pedidos.length, 0);
    assert.match(e.registro.join("\n"), /Todavía no hay claves de notificaciones/);
  } finally {
    await e.cerrar();
  }
});

test("prueba a mano: una notificación de ejemplo a todos los celulares, sin marcas ni datos reales", async () => {
  const e = await escenario();
  try {
    const r = await e.correr({ TIPO: "eventos", PRUEBA: "true" });
    assert.deepEqual({ estado: r.estado, entregadas: r.entregadas, vencidas: r.vencidas }, { estado: "prueba", entregadas: 2, vencidas: 1 });
    const [n] = e.textos(e.ana, "/celular-de-ana");
    assert.match(n.titulo, /^\[PRUEBA\]/);
    assert.equal(e.firebase.datos.eventos.e1.enviado, false, "no toca los avisos reales");
    assert.equal(e.firebase.datos.informes, undefined);
    // se puede repetir cuantas veces haga falta
    assert.equal((await e.correr({ TIPO: "vencimientos", PRUEBA: "true" })).estado, "prueba");
  } finally {
    await e.cerrar();
  }
});

test("sin configurar: no intenta conectarse a nada y avisa qué falta", async () => {
  const e = await escenario();
  try {
    const r = await ejecutar({ env: { ...EVENTOS_CRON, ROBOT_EMAIL: "robot@ejemplo.com" }, ahora: AHORA, config: CONFIG, log: () => {} });
    assert.deepEqual(r, { tipo: "eventos", estado: "sin-configurar", faltan: ["ROBOT_CLAVE"] });
    assert.equal(e.firebase.pedidos.length, 0);
    await assert.rejects(ejecutar({ env: { ...ENV, PROGRAMACION: "1 1 * * *" }, ahora: AHORA, config: CONFIG }), /Programación desconocida/);
  } finally {
    await e.cerrar();
  }
});

test("el registro (que en un repositorio público lo ve cualquiera) no muestra gastos, montos, emails ni claves", async () => {
  const e = await escenario();
  try {
    await e.correr(EVENTOS_CRON);
    await e.correr(VENCIMIENTOS_CRON);
    await e.correr({ TIPO: "eventos", PRUEBA: "true" });
    const visible = e.registro.filter((linea) => !linea.startsWith("::add-mask::")).join("\n");
    for (const sensible of [SECRETO, "Alquiler", "Internet", "Luz", "ejemplo.com", "clave-", "$", "20.000", "473.000", e.vapid.privateKey, "celular-de-ana", "127.0.0.1"]) {
      assert.ok(!visible.includes(sensible), `el registro no debe mostrar: ${sensible}\n${visible}`);
    }
    assert.ok(e.registro.includes("::add-mask::robot@ejemplo.com"), "el email del robot se declara como secreto");
    assert.match(visible, /Eventos: 2 avisados, 1 omitidos, 0 sin procesar/);
    assert.match(visible, /Vencimientos: 3 gastos\. Entregas: 2/);
  } finally {
    await e.cerrar();
  }
});
