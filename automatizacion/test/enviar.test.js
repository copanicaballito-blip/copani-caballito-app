import { test } from "node:test";
import assert from "node:assert/strict";
import webpush from "web-push";
import { crearEnviador } from "../enviar.js";
import { descifrar, iniciarPushFalso, nuevoDispositivo } from "./servicio-push-falso.js";

const NOTIFICACION = { titulo: "Pago registrado", cuerpo: "Ana pagó $ 20.000 de “Proveedor” ñandú ✓", etiqueta: "evento-e1", url: "./" };

test("el mensaje llega cifrado de punta a punta, firmado con las claves del servidor, y el celular lo puede leer", async () => {
  const servicio = await iniciarPushFalso();
  try {
    const claves = webpush.generateVAPIDKeys();
    const celular = nuevoDispositivo(servicio.url, "/celular-de-ana");
    const enviar = crearEnviador({ publica: claves.publicKey, privada: claves.privateKey, asunto: "https://ejemplo.com/app/", agente: servicio.agente });
    assert.deepEqual(await enviar(celular.suscripcion, NOTIFICACION), { ok: true });

    assert.equal(servicio.pedidos.length, 1);
    const pedido = servicio.pedidos[0];
    assert.equal(pedido.ruta, "/celular-de-ana");
    assert.equal(pedido.cabeceras["content-encoding"], "aes128gcm");
    assert.equal(pedido.cabeceras.ttl, "86400");
    assert.match(pedido.cabeceras.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/, "firma VAPID");
    assert.ok(pedido.cabeceras.authorization.endsWith(`k=${claves.publicKey}`), "con la clave pública de la app");
    // el contenido NO viaja en claro: el servicio de push no puede leerlo
    assert.ok(!pedido.cuerpo.toString("utf8").includes("Proveedor"));
    // y el celular, con sus claves, lo descifra y es exactamente lo que se mandó
    assert.deepEqual(JSON.parse(descifrar(pedido.cuerpo, celular)), NOTIFICACION);
    // otro celular NO puede leerlo
    const intruso = nuevoDispositivo(servicio.url, "/otro");
    assert.throws(() => descifrar(pedido.cuerpo, intruso));
  } finally {
    await servicio.cerrar();
  }
});

test("dispositivos que ya no existen (404/410) se marcan como vencidos; otros errores son pasajeros", async () => {
  const servicio = await iniciarPushFalso({ respuestas: { "/viejo": 410, "/borrado": 404, "/roto": 500 } });
  try {
    const claves = webpush.generateVAPIDKeys();
    const enviar = crearEnviador({ publica: claves.publicKey, privada: claves.privateKey, asunto: "https://ejemplo.com/", agente: servicio.agente });
    const probar = (ruta) => enviar(nuevoDispositivo(servicio.url, ruta).suscripcion, NOTIFICACION);
    assert.deepEqual(await probar("/viejo"), { ok: false, vencida: true });
    assert.deepEqual(await probar("/borrado"), { ok: false, vencida: true });
    assert.deepEqual(await probar("/roto"), { ok: false, vencida: false, estado: 500, motivo: "WebPushError" });
    const sinRed = crearEnviador({ publica: claves.publicKey, privada: claves.privateKey, asunto: "https://ejemplo.com/", agente: servicio.agente });
    const r = await sinRed({ endpoint: "https://127.0.0.1:1/nada", p256dh: nuevoDispositivo(servicio.url, "/x").suscripcion.p256dh, auth: nuevoDispositivo(servicio.url, "/x").suscripcion.auth }, NOTIFICACION);
    assert.equal(r.ok, false);
    assert.equal(r.vencida, false, "un error de red no borra la suscripción");
  } finally {
    await servicio.cerrar();
  }
});
