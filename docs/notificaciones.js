// Notificaciones push en este dispositivo: suscribirse, darse de baja y saber en qué estado están.
//
// Cómo funciona (resumen):
//  - Cada celular que quiere recibir avisos se suscribe en el servicio de push de su navegador (Google, Apple o Mozilla) y la
//    app guarda esa suscripción en Firestore (`suscripciones`). Todos los usuarios pueden ver cuáles hay; solo sirven para recibir.
//  - Para firmar los envíos hacen falta unas claves (VAPID). Las crea ESTA app la primera vez que alguien activa las
//    notificaciones y las guarda en Firestore (`config/push`, se crean una sola vez); las usa el programa de envío
//    (automatizacion/, en GitHub Actions) para mandar los avisos.
//  - Estado por defecto: ACTIVAS. El permiso del navegador no se puede dar solo (hace falta que la persona toque "Activar"),
//    así que la app lo ofrece al ingresar; después, en Configuración, se pueden apagar y volver a encender en cada dispositivo.
//  - iPhone/iPad: solo con iOS 16.4 o más y con la app instalada en la pantalla de inicio.

const CLAVE_PREFERENCIA = "copani-notif"; // "no" = la persona las apagó en este dispositivo (si no está: activas)
const CLAVE_GUARDADA = "copani-notif-guardada"; // id de la suscripción que ya se guardó en la base (para no repetir)
const CLAVE_POSPUESTA = "copani-notif-pospuesta"; // cuándo se dijo "Ahora no"
const DIAS_POSPUESTA = 7;

// ---- Utilidades puras (se prueban en Node) -------------------------------------------------

/** Bytes -> texto base64url (el formato de las claves de Web Push). */
export function bytesABase64Url(bytes) {
  let texto = "";
  for (const b of new Uint8Array(bytes)) texto += String.fromCharCode(b);
  return btoa(texto).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Texto base64url -> bytes. */
export function base64UrlABytes(texto) {
  const relleno = "=".repeat((4 - (texto.length % 4)) % 4);
  const binario = atob((texto + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

/** Identificador estable de una suscripción: los primeros 40 caracteres del SHA-256 de su dirección. */
export async function idDeEndpoint(endpoint, criptografia = globalThis.crypto) {
  const resumen = await criptografia.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(resumen)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

/** Par de claves VAPID (ECDSA P-256) en el formato de Web Push: pública de 65 bytes y privada de 32, en base64url. */
export async function crearClavesVapid(criptografia = globalThis.crypto) {
  const par = await criptografia.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publica = new Uint8Array(await criptografia.subtle.exportKey("raw", par.publicKey));
  const privada = (await criptografia.subtle.exportKey("jwk", par.privateKey)).d; // ya viene en base64url, 32 bytes
  return { publica: bytesABase64Url(publica), privada };
}

/** ¿Es un iPhone o iPad? (los iPad nuevos se presentan como Mac, pero tienen pantalla táctil) */
export function esDispositivoApple(ventana) {
  const n = ventana.navigator;
  return /iPhone|iPad|iPod/.test(n.userAgent ?? "") || (n.platform === "MacIntel" && (n.maxTouchPoints ?? 0) > 1);
}

/** ¿La app está instalada en la pantalla de inicio (abierta como app y no en una pestaña del navegador)? */
export function estaInstalada(ventana) {
  return ventana.navigator.standalone === true || Boolean(ventana.matchMedia?.("(display-mode: standalone)")?.matches);
}

/**
 * ¿Se pueden usar notificaciones push acá? Devuelve "" si sí, o por qué no:
 *  "ios-sin-instalar": iPhone/iPad con la app abierta en Safari (hay que instalarla),
 *  "navegador": el navegador no tiene lo necesario.
 */
export function motivoSinSoporte(ventana) {
  const tiene = "serviceWorker" in ventana.navigator && "PushManager" in ventana && "Notification" in ventana;
  if (tiene) return "";
  return esDispositivoApple(ventana) && !estaInstalada(ventana) ? "ios-sin-instalar" : "navegador";
}

// ---- Lo que hace la app ----------------------------------------------------------------------

/**
 * @param ventana el `window` (se pasa para poder probar con uno de mentira)
 * @param datos   acceso a la base: leerClavesPush, crearClavesPush, guardarSuscripcion, borrarSuscripcion
 * @param email   quién es la persona (se guarda junto a la suscripción)
 */
export function crearNotificaciones({ ventana, datos, email = "" }) {
  const almacenamiento = () => { try { return ventana.localStorage; } catch { return null; } };
  const leer = (clave) => { try { return almacenamiento()?.getItem(clave) ?? null; } catch { return null; } };
  const guardar = (clave, valor) => { try { if (valor === null) almacenamiento()?.removeItem(clave); else almacenamiento()?.setItem(clave, valor); } catch { /* sin almacenamiento */ } };

  async function registro() {
    await ventana.navigator.serviceWorker.register("sw.js");
    return ventana.navigator.serviceWorker.ready;
  }

  /** Las claves de envío: las que ya hay, o las crea (solo una vez, aunque dos celulares lo intenten a la vez). */
  async function clavesDeEnvio() {
    const existentes = await datos.leerClavesPush();
    if (existentes?.publica) return existentes;
    const nuevas = await crearClavesVapid(ventana.crypto);
    try {
      await datos.crearClavesPush({ ...nuevas, creadaEn: new Date().toISOString() });
      return nuevas;
    } catch (e) {
      const otras = await datos.leerClavesPush(); // otro celular las creó un instante antes
      if (otras?.publica) return otras;
      throw e;
    }
  }

  /** La suscripción de este dispositivo (se crea si no hay; si estaba hecha con otras claves, se rehace). */
  async function suscribir(reg, publica) {
    const clave = base64UrlABytes(publica);
    let suscripcion = await reg.pushManager.getSubscription();
    const actual = suscripcion?.options?.applicationServerKey;
    if (suscripcion && actual && bytesABase64Url(actual) !== publica) {
      await suscripcion.unsubscribe();
      suscripcion = null;
    }
    return suscripcion ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  }

  async function guardarSuscripcion(suscripcion) {
    const { endpoint, keys } = suscripcion.toJSON();
    const id = await idDeEndpoint(endpoint, ventana.crypto);
    if (leer(CLAVE_GUARDADA) === id) return id; // ya está guardada
    await datos.guardarSuscripcion(id, {
      endpoint, p256dh: keys.p256dh, auth: keys.auth, email,
      creadoEn: new Date().toISOString(), agente: String(ventana.navigator.userAgent ?? "").slice(0, 150),
    });
    guardar(CLAVE_GUARDADA, id);
    return id;
  }

  const api = {
    /** ¿Las apagó la persona en este dispositivo? (por defecto no) */
    apagadas: () => leer(CLAVE_PREFERENCIA) === "no",

    /**
     * En qué estado están:
     *  "no-soportado" (con `motivo`), "bloqueadas" (la persona las bloqueó en el navegador/sistema),
     *  "apagadas" (las apagó ella), "por-activar" (todavía falta su permiso) o "activas".
     */
    async estado() {
      const motivo = motivoSinSoporte(ventana);
      if (motivo) return { tipo: "no-soportado", motivo };
      if (ventana.Notification.permission === "denied") return { tipo: "bloqueadas" };
      if (api.apagadas()) return { tipo: "apagadas" };
      if (ventana.Notification.permission !== "granted") return { tipo: "por-activar" };
      const reg = await ventana.navigator.serviceWorker.getRegistration();
      const suscripcion = await reg?.pushManager.getSubscription();
      return suscripcion && leer(CLAVE_GUARDADA) ? { tipo: "activas" } : { tipo: "por-activar" };
    },

    /** Al abrir la app: si ya hay permiso y no se apagaron, deja la suscripción al día (se rehace si el navegador la perdió). */
    async iniciar() {
      if (motivoSinSoporte(ventana) || api.apagadas() || ventana.Notification.permission !== "granted") return api.estado();
      const reg = await registro();
      const { publica } = await clavesDeEnvio();
      await guardarSuscripcion(await suscribir(reg, publica));
      return api.estado();
    },

    /** Activar o volver a activar. Hay que llamarla desde un toque de la persona (los navegadores lo exigen para pedir el permiso). */
    async activar() {
      const motivo = motivoSinSoporte(ventana);
      if (motivo) return { tipo: "no-soportado", motivo };
      if (ventana.Notification.permission === "denied") return { tipo: "bloqueadas" };
      const permiso = ventana.Notification.permission === "granted" ? "granted" : await ventana.Notification.requestPermission();
      if (permiso !== "granted") return { tipo: permiso === "denied" ? "bloqueadas" : "por-activar" };
      guardar(CLAVE_PREFERENCIA, null);
      guardar(CLAVE_POSPUESTA, null);
      const reg = await registro();
      const { publica } = await clavesDeEnvio();
      await guardarSuscripcion(await suscribir(reg, publica));
      return api.estado();
    },

    /** Apagarlas en este dispositivo: se da de baja de la base y del servicio de push. */
    async desactivar() {
      guardar(CLAVE_PREFERENCIA, "no");
      const reg = await ventana.navigator.serviceWorker?.getRegistration();
      const suscripcion = await reg?.pushManager.getSubscription();
      if (suscripcion) {
        const id = await idDeEndpoint(suscripcion.endpoint, ventana.crypto);
        await datos.borrarSuscripcion(id).catch(() => {}); // si falla, el programa de envío la limpia cuando el servicio diga que ya no existe
        await suscripcion.unsubscribe();
      }
      guardar(CLAVE_GUARDADA, null);
      return api.estado();
    },

    /** Muestra una notificación acá mismo (sin pasar por el servidor), para comprobar que se ven en este dispositivo. */
    async probar() {
      const reg = await ventana.navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error("sin-service-worker");
      await reg.showNotification("Notificaciones de Copani", {
        body: "Si ves esto, las notificaciones se muestran en este dispositivo.", icon: "logo-192.png", tag: "prueba-local",
      });
    },

    // "Ahora no" del cartel que ofrece activarlas: no se vuelve a ofrecer por unos días.
    posponer() { guardar(CLAVE_POSPUESTA, String(Date.now())); },
    estaPospuesta(ahora = Date.now()) {
      const cuando = Number(leer(CLAVE_POSPUESTA));
      return Boolean(cuando) && ahora - cuando < DIAS_POSPUESTA * 24 * 60 * 60 * 1000;
    },
  };
  return api;
}
