import { test } from "node:test";
import assert from "node:assert/strict";
import { crearClavesVapid } from "../../docs/notificaciones.js";
import { crearEnviador } from "../enviar.js";
import { descifrar, iniciarPushFalso, nuevoDispositivo } from "./servicio-push-falso.js";

// Las claves las crea el NAVEGADOR (docs/notificaciones.js) y las usa el programa de envío (web-push): tienen que entenderse.
test("las claves que crea la app sirven para firmar y mandar notificaciones con web-push", async () => {
  const servicio = await iniciarPushFalso();
  try {
    const claves = await crearClavesVapid();
    const celular = nuevoDispositivo(servicio.url, "/celular");
    const enviar = crearEnviador({ publica: claves.publica, privada: claves.privada, asunto: "https://ejemplo.com/", agente: servicio.agente });
    const notificacion = { titulo: "Pago registrado", cuerpo: "probando", etiqueta: "evento-1", url: "./" };
    assert.deepEqual(await enviar(celular.suscripcion, notificacion), { ok: true });
    const [pedido] = servicio.pedidos;
    assert.ok(pedido.cabeceras.authorization.endsWith(`k=${claves.publica}`), "firmado con la clave pública que la app le da al navegador");
    assert.deepEqual(JSON.parse(descifrar(pedido.cuerpo, celular)), notificacion);
  } finally {
    await servicio.cerrar();
  }
});

test("el servicio de push verifica la firma: se puede comprobar con la clave pública", async () => {
  const servicio = await iniciarPushFalso();
  try {
    const claves = await crearClavesVapid();
    const enviar = crearEnviador({ publica: claves.publica, privada: claves.privada, asunto: "https://ejemplo.com/", agente: servicio.agente });
    await enviar(nuevoDispositivo(servicio.url, "/c").suscripcion, { titulo: "x", cuerpo: "y", etiqueta: "z", url: "./" });
    const auth = servicio.pedidos[0].cabeceras.authorization; // "vapid t=<jwt>, k=<clave>"
    const jwt = auth.match(/t=([\w-]+\.[\w-]+\.[\w-]+)/)[1];
    const [cabecera, carga, firma] = jwt.split(".");
    const crypto = await import("node:crypto");
    const publica = Buffer.from(claves.publica, "base64url");
    const clavePublica = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: publica.subarray(1, 33).toString("base64url"), y: publica.subarray(33).toString("base64url") }, format: "jwk" });
    const valida = crypto.verify("sha256", Buffer.from(`${cabecera}.${carga}`), { key: clavePublica, dsaEncoding: "ieee-p1363" }, Buffer.from(firma, "base64url"));
    assert.equal(valida, true, "la firma corresponde a la clave pública de la app");
    const datos = JSON.parse(Buffer.from(carga, "base64url").toString());
    assert.equal(datos.aud, servicio.url, "dirigida a ese servicio de push");
    assert.equal(datos.sub, "https://ejemplo.com/");
    assert.ok(datos.exp > Date.now() / 1000 && datos.exp - Date.now() / 1000 <= 12 * 3600, "vence en menos de 12 horas");
  } finally {
    await servicio.cerrar();
  }
});
