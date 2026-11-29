import { test } from "node:test";
import assert from "node:assert/strict";
import {
  base64UrlABytes, bytesABase64Url, crearClavesVapid, crearNotificaciones, esDispositivoApple, estaInstalada, idDeEndpoint, motivoSinSoporte,
} from "../docs/notificaciones.js";

// ---- Una "ventana" de mentira, con lo mínimo que usa el módulo ----
let celulares = 0; // cada ventana es un celular distinto, con su propia dirección en el servicio de push
function crearVentana({ permiso = "default", tienePush = true, ua = "Mozilla/5.0 (Linux; Android 14) Chrome/130", instalada = false, plataforma = "Linux armv8l", toques = 5, respuestaPermiso = "granted", claveDeSuscripcion = null } = {}) {
  const numeroDeCelular = (celulares += 1);
  const almacen = new Map();
  const estado = { registros: 0, suscripciones: [], notificaciones: [], pedidosDePermiso: 0 };
  const registro = {
    pushManager: {
      async getSubscription() { return estado.actual ?? null; },
      async subscribe(opciones) {
        assert.equal(opciones.userVisibleOnly, true, "los navegadores exigen userVisibleOnly");
        assert.equal(opciones.applicationServerKey.length, 65, "la clave pública del servidor, en bytes");
        const n = estado.suscripciones.length + 1;
        const sus = {
          endpoint: `https://push.ejemplo.com/celular-${numeroDeCelular}-${n}`,
          options: { applicationServerKey: opciones.applicationServerKey.buffer },
          toJSON() { return { endpoint: this.endpoint, keys: { p256dh: `p256dh-${n}`, auth: `auth-${n}` } }; },
          async unsubscribe() { estado.actual = null; estado.bajas = (estado.bajas ?? 0) + 1; return true; },
        };
        estado.suscripciones.push(sus);
        estado.actual = sus;
        return sus;
      },
    },
    async showNotification(titulo, opciones) { estado.notificaciones.push({ titulo, ...opciones }); },
  };
  if (claveDeSuscripcion) estado.actual = { endpoint: "https://push.ejemplo.com/vieja", options: { applicationServerKey: base64UrlABytes(claveDeSuscripcion).buffer }, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "x", auth: "y" } }; }, async unsubscribe() { estado.actual = null; estado.bajas = (estado.bajas ?? 0) + 1; } };
  const ventana = {
    navigator: {
      userAgent: ua, platform: plataforma, maxTouchPoints: toques, standalone: instalada || undefined,
      ...(tienePush ? { serviceWorker: { async register() { estado.registros += 1; return registro; }, ready: Promise.resolve(registro), async getRegistration() { return estado.registros ? registro : undefined; } } } : {}),
    },
    matchMedia: (q) => ({ matches: instalada && q.includes("standalone") }),
    localStorage: { getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) },
    crypto: globalThis.crypto,
    Notification: Object.assign(function Notification() {}, {
      permission: permiso,
      async requestPermission() { estado.pedidosDePermiso += 1; ventana.Notification.permission = respuestaPermiso; return respuestaPermiso; },
    }),
    almacen, estado,
  };
  if (tienePush) ventana.PushManager = function PushManager() {};
  return ventana;
}

/** Una "base" de mentira: guarda las claves, las suscripciones y cuenta las llamadas. */
function crearDatos({ claves = null, fallaAlCrear = false } = {}) {
  const base = { claves, suscripciones: new Map(), creaciones: 0, lecturas: 0 };
  return {
    base,
    async leerClavesPush() { base.lecturas += 1; return base.claves; },
    async crearClavesPush(c) {
      base.creaciones += 1;
      if (fallaAlCrear) { base.claves = { publica: "OTRA-PERSONA-LAS-CREO-ANTES".padEnd(87, "A"), privada: "x" }; throw Object.assign(new Error("permission-denied"), { code: "permission-denied" }); }
      base.claves = c;
    },
    async guardarSuscripcion(id, d) { base.suscripciones.set(id, d); },
    async borrarSuscripcion(id) { base.suscripciones.delete(id); },
  };
}

test("base64url: ida y vuelta con bytes cualquiera", () => {
  for (const bytes of [new Uint8Array([]), new Uint8Array([0]), new Uint8Array([255, 254, 253]), Uint8Array.from({ length: 65 }, (_, i) => i * 3)]) {
    assert.deepEqual([...base64UrlABytes(bytesABase64Url(bytes))], [...bytes]);
  }
  assert.equal(bytesABase64Url(new Uint8Array([251, 255, 254])), "-__-", "usa - y _ (no + ni /) y sin relleno =");
});

test("id de una suscripción: estable, de 40 letras/números y distinto para cada dirección", async () => {
  const a = await idDeEndpoint("https://push.ejemplo.com/uno");
  assert.match(a, /^[0-9a-f]{40}$/);
  assert.equal(a, await idDeEndpoint("https://push.ejemplo.com/uno"));
  assert.notEqual(a, await idDeEndpoint("https://push.ejemplo.com/dos"));
});

test("claves de envío: la pública de 65 bytes y la privada de 32, en el formato que pide Web Push", async () => {
  const { publica, privada } = await crearClavesVapid();
  assert.equal(base64UrlABytes(publica).length, 65);
  assert.equal(base64UrlABytes(publica)[0], 4, "punto sin comprimir");
  assert.equal(base64UrlABytes(privada).length, 32);
  assert.match(publica + privada, /^[A-Za-z0-9_-]+$/);
  const otra = await crearClavesVapid();
  assert.notEqual(otra.publica, publica, "cada par es nuevo");
});

test("soporte: Android/PC con lo necesario sí; iPhone en Safari pide instalar; sin push es del navegador", () => {
  assert.equal(motivoSinSoporte(crearVentana()), "");
  const iphone = { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit Safari", plataforma: "iPhone" };
  assert.equal(motivoSinSoporte(crearVentana({ ...iphone, tienePush: false })), "ios-sin-instalar", "iPhone en una pestaña de Safari");
  assert.equal(motivoSinSoporte(crearVentana({ ...iphone, instalada: true })), "", "iPhone con la app instalada");
  assert.equal(motivoSinSoporte(crearVentana({ ...iphone, instalada: true, tienePush: false })), "navegador", "instalada pero iOS viejo (sin push): no es cuestión de instalar");
  assert.equal(motivoSinSoporte(crearVentana({ tienePush: false })), "navegador");
  assert.equal(esDispositivoApple(crearVentana({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", plataforma: "MacIntel", toques: 5 })), true, "iPad que se presenta como Mac");
  assert.equal(esDispositivoApple(crearVentana({ ua: "Mozilla/5.0 (Macintosh)", plataforma: "MacIntel", toques: 0 })), false, "Mac de escritorio");
  assert.equal(estaInstalada(crearVentana({ instalada: true })), true);
  assert.equal(estaInstalada(crearVentana()), false);
});

test("activar: pide el permiso, crea las claves la primera vez, suscribe y guarda el dispositivo", async () => {
  const v = crearVentana();
  const d = crearDatos();
  const n = crearNotificaciones({ ventana: v, datos: d, email: "ana@ejemplo.com" });
  assert.deepEqual(await n.estado(), { tipo: "por-activar" }, "por defecto están activas, falta el permiso");
  assert.deepEqual(await n.activar(), { tipo: "activas" });
  assert.equal(v.estado.pedidosDePermiso, 1);
  assert.equal(d.base.creaciones, 1, "se crearon las claves");
  assert.equal(base64UrlABytes(d.base.claves.publica).length, 65);
  assert.ok(d.base.claves.creadaEn);
  const [[id, guardada]] = [...d.base.suscripciones];
  const endpoint = v.estado.suscripciones[0].endpoint;
  assert.equal(id, await idDeEndpoint(endpoint));
  assert.deepEqual({ ...guardada, creadoEn: "x", agente: "x" }, { endpoint, p256dh: "p256dh-1", auth: "auth-1", email: "ana@ejemplo.com", creadoEn: "x", agente: "x" });
  assert.match(guardada.agente, /Android/);
  assert.equal(v.estado.registros, 1, "se registró el service worker");
});

test("las claves se crean UNA sola vez: un segundo dispositivo usa las que ya hay", async () => {
  const d = crearDatos();
  await crearNotificaciones({ ventana: crearVentana(), datos: d, email: "a@e.com" }).activar();
  const antes = d.base.claves;
  const v2 = crearVentana();
  await crearNotificaciones({ ventana: v2, datos: d, email: "b@e.com" }).activar();
  assert.equal(d.base.creaciones, 1);
  assert.equal(d.base.claves, antes);
  assert.equal(d.base.suscripciones.size, 2);
});

test("si dos dispositivos crean las claves a la vez, el que pierde usa las del ganador", async () => {
  const d = crearDatos({ fallaAlCrear: true });
  const v = crearVentana();
  assert.deepEqual(await crearNotificaciones({ ventana: v, datos: d, email: "a@e.com" }).activar(), { tipo: "activas" });
  assert.match(d.base.claves.publica, /^OTRA-PERSONA/, "quedaron las del otro");
});

test("si la persona no da el permiso o lo había bloqueado, no se suscribe nada", async () => {
  const d = crearDatos();
  const rechaza = crearVentana({ respuestaPermiso: "denied" });
  assert.deepEqual(await crearNotificaciones({ ventana: rechaza, datos: d }).activar(), { tipo: "bloqueadas" });
  const cierra = crearVentana({ respuestaPermiso: "default" });
  assert.deepEqual(await crearNotificaciones({ ventana: cierra, datos: d }).activar(), { tipo: "por-activar" }, "cerró el cuadro sin elegir");
  const bloqueada = crearVentana({ permiso: "denied" });
  assert.deepEqual(await crearNotificaciones({ ventana: bloqueada, datos: d }).activar(), { tipo: "bloqueadas" });
  assert.equal(bloqueada.estado.pedidosDePermiso, 0, "no vuelve a preguntar si ya está bloqueado");
  assert.equal(d.base.suscripciones.size, 0);
  assert.equal(d.base.creaciones, 0);
});

test("en un dispositivo sin soporte (iPhone sin instalar) no hace nada y explica por qué", async () => {
  const v = crearVentana({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)", plataforma: "iPhone", tienePush: false });
  const n = crearNotificaciones({ ventana: v, datos: crearDatos() });
  assert.deepEqual(await n.estado(), { tipo: "no-soportado", motivo: "ios-sin-instalar" });
  assert.deepEqual(await n.activar(), { tipo: "no-soportado", motivo: "ios-sin-instalar" });
  assert.deepEqual(await n.iniciar(), { tipo: "no-soportado", motivo: "ios-sin-instalar" });
});

test("al abrir la app: con permiso y sin haberlas apagado deja la suscripción al día; sin permiso no pregunta nada", async () => {
  const sinPermiso = crearVentana();
  const d1 = crearDatos();
  assert.deepEqual(await crearNotificaciones({ ventana: sinPermiso, datos: d1 }).iniciar(), { tipo: "por-activar" });
  assert.equal(sinPermiso.estado.pedidosDePermiso, 0, "no pide el permiso solo (hace falta un toque)");
  assert.equal(sinPermiso.estado.registros, 0);

  const conPermiso = crearVentana({ permiso: "granted" });
  const d2 = crearDatos();
  assert.deepEqual(await crearNotificaciones({ ventana: conPermiso, datos: d2, email: "a@e.com" }).iniciar(), { tipo: "activas" });
  assert.equal(d2.base.suscripciones.size, 1, "tenía permiso pero no estaba guardada: se suscribe y guarda");
  // al abrir de nuevo no repite el guardado
  const escrituras = d2.base.suscripciones.size;
  const n = crearNotificaciones({ ventana: conPermiso, datos: d2, email: "a@e.com" });
  let guardados = 0;
  const original = d2.guardarSuscripcion;
  d2.guardarSuscripcion = async (...a) => { guardados += 1; return original(...a); };
  await n.iniciar();
  assert.equal(guardados, 0);
  assert.equal(d2.base.suscripciones.size, escrituras);
});

test("si el navegador perdió la suscripción, al abrir la app se rehace sola (ya hay permiso) y se guarda la nueva", async () => {
  const v = crearVentana({ permiso: "granted" });
  const d = crearDatos();
  const n = crearNotificaciones({ ventana: v, datos: d, email: "a@e.com" });
  await n.iniciar();
  assert.equal(d.base.suscripciones.size, 1);
  v.estado.actual = null; // el navegador la perdió
  assert.deepEqual(await n.estado(), { tipo: "por-activar" }, "se nota que falta");
  assert.deepEqual(await n.iniciar(), { tipo: "activas" }, "al abrir la app se rehace sin pedir nada");
  assert.equal(d.base.suscripciones.size, 2, "la nueva se guardó (la vieja la limpia el programa de envío cuando el servicio diga que ya no existe)");
  assert.equal(v.estado.pedidosDePermiso, 0);
});

test("si las claves del servidor cambiaron, la suscripción vieja se rehace con las nuevas", async () => {
  const claves = await crearClavesVapid();
  const otras = await crearClavesVapid();
  const v = crearVentana({ permiso: "granted", claveDeSuscripcion: otras.publica });
  const d = crearDatos({ claves: { publica: claves.publica, privada: claves.privada } });
  await crearNotificaciones({ ventana: v, datos: d, email: "a@e.com" }).iniciar();
  assert.equal(v.estado.bajas, 1, "se dio de baja la hecha con otras claves");
  assert.equal(v.estado.suscripciones.length, 1, "y se creó una nueva");
});

test("apagar: se da de baja del navegador y de la base, no se vuelve a suscribir sola, y se puede volver a encender", async () => {
  const v = crearVentana({ permiso: "granted" });
  const d = crearDatos();
  const n = crearNotificaciones({ ventana: v, datos: d, email: "a@e.com" });
  await n.iniciar();
  assert.equal(d.base.suscripciones.size, 1);
  assert.deepEqual(await n.desactivar(), { tipo: "apagadas" });
  assert.equal(d.base.suscripciones.size, 0);
  assert.equal(v.estado.bajas, 1);
  assert.equal(n.apagadas(), true);
  // al abrir la app de nuevo sigue apagado (aunque tenga el permiso)
  assert.deepEqual(await n.iniciar(), { tipo: "apagadas" });
  assert.equal(d.base.suscripciones.size, 0);
  // encender de nuevo
  assert.deepEqual(await n.activar(), { tipo: "activas" });
  assert.equal(d.base.suscripciones.size, 1);
  assert.equal(n.apagadas(), false);
});

test("'Ahora no' del cartel: no se vuelve a ofrecer por 7 días", async () => {
  const n = crearNotificaciones({ ventana: crearVentana(), datos: crearDatos() });
  assert.equal(n.estaPospuesta(), false);
  n.posponer();
  assert.equal(n.estaPospuesta(), true);
  assert.equal(n.estaPospuesta(Date.now() + 6 * 24 * 3600 * 1000), true);
  assert.equal(n.estaPospuesta(Date.now() + 8 * 24 * 3600 * 1000), false);
  await n.activar();
  assert.equal(n.estaPospuesta(), false, "al activarlas se olvida");
});

test("notificación de prueba local: se muestra sin pasar por el servidor", async () => {
  const v = crearVentana({ permiso: "granted" });
  const n = crearNotificaciones({ ventana: v, datos: crearDatos() });
  await assert.rejects(n.probar(), /sin-service-worker/, "todavía no hay service worker");
  await n.iniciar();
  await n.probar();
  assert.equal(v.estado.notificaciones.length, 1);
  assert.match(v.estado.notificaciones[0].titulo, /Notificaciones de Copani/);
});
