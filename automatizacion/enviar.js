// Envío de notificaciones push (protocolo Web Push, con claves VAPID). La librería `web-push` firma el pedido y cifra el
// mensaje para cada dispositivo; el servicio de push (Google, Apple, Mozilla) solo lo entrega.
import webpush from "web-push";

const UN_DIA = 24 * 60 * 60; // segundos que el servicio guarda el mensaje si el celular está apagado

/**
 * @param publica/privada claves VAPID (base64url)
 * @param asunto  dirección de contacto del servidor de envío (una URL https o mailto:), que exige el protocolo
 * @param agente  (solo para pruebas) agente https, para hablar con un servicio de push falso
 * @returns una función (suscripcion, notificacion) => { ok } | { ok:false, vencida:true } | { ok:false, estado, motivo }
 */
export function crearEnviador({ publica, privada, asunto, agente }) {
  const vapidDetails = { subject: asunto, publicKey: publica, privateKey: privada };
  return async function enviar(suscripcion, notificacion) {
    try {
      await webpush.sendNotification(
        { endpoint: suscripcion.endpoint, keys: { p256dh: suscripcion.p256dh, auth: suscripcion.auth } },
        JSON.stringify(notificacion),
        { vapidDetails, TTL: UN_DIA, urgency: "normal", timeout: 15000, ...(agente ? { agent: agente } : {}) },
      );
      return { ok: true };
    } catch (e) {
      // 404/410: el dispositivo ya no recibe (se desinstaló la app o se revocó el permiso): hay que olvidar esa suscripción
      if (e.statusCode === 404 || e.statusCode === 410) return { ok: false, vencida: true };
      return { ok: false, vencida: false, estado: e.statusCode ?? null, motivo: e.code ?? e.name ?? "error" };
    }
  };
}
