// Servicio de push de mentira (HTTPS, con un certificado de prueba que se genera al iniciar) para probar el envío real de
// `web-push` sin Google/Apple/Mozilla. Guarda cada pedido recibido y puede DESCIFRAR el mensaje como lo haría un celular
// (RFC 8291), así se comprueba que el contenido viaja bien cifrado y que lo que llega es lo que se mandó.
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base64Url = (bytes) => Buffer.from(bytes).toString("base64url");

/** `respuestas`: { "/ruta": 410 } para que un dispositivo "ya no exista" (404/410) o falle (500). El resto responde 201. */
export async function iniciarPushFalso({ respuestas = {} } = {}) {
  const carpeta = mkdtempSync(join(tmpdir(), "push-falso-"));
  const clave = join(carpeta, "clave.pem");
  const cert = join(carpeta, "cert.pem");
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", clave, "-out", cert, "-days", "1",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
  ], { stdio: "ignore" });
  const pedidos = [];
  const servidor = https.createServer({ key: readFileSync(clave), cert: readFileSync(cert) }, (req, res) => {
    const trozos = [];
    req.on("data", (t) => trozos.push(t));
    req.on("end", () => {
      pedidos.push({ ruta: req.url, cabeceras: req.headers, cuerpo: Buffer.concat(trozos) });
      res.writeHead(respuestas[req.url] ?? 201);
      res.end();
    });
  });
  await new Promise((resolver) => servidor.listen(0, "127.0.0.1", resolver));
  return {
    url: `https://127.0.0.1:${servidor.address().port}`,
    pedidos,
    agente: new https.Agent({ rejectUnauthorized: false }),
    async cerrar() {
      await new Promise((resolver) => servidor.close(resolver));
      rmSync(carpeta, { recursive: true, force: true });
    },
  };
}

/** Un "celular" de mentira: sus claves (como las que genera el navegador al suscribirse) y su dirección en el servicio. */
export function nuevoDispositivo(url, ruta) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ecdh,
    authBytes: auth,
    suscripcion: { endpoint: `${url}${ruta}`, p256dh: base64Url(ecdh.getPublicKey()), auth: base64Url(auth) },
  };
}

/** Descifra el cuerpo de un pedido de Web Push (aes128gcm, RFC 8291) con las claves del dispositivo. Devuelve el texto. */
export function descifrar(cuerpo, dispositivo) {
  const salt = cuerpo.subarray(0, 16);
  const idLargo = cuerpo[20];
  const clavePublicaServidor = cuerpo.subarray(21, 21 + idLargo);
  const cifrado = cuerpo.subarray(21 + idLargo);
  const secreto = dispositivo.ecdh.computeSecret(clavePublicaServidor);
  const infoClave = Buffer.concat([Buffer.from("WebPush: info\0"), dispositivo.ecdh.getPublicKey(), clavePublicaServidor]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", secreto, dispositivo.authBytes, infoClave, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const decifrador = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  decifrador.setAuthTag(cifrado.subarray(cifrado.length - 16));
  const relleno = Buffer.concat([decifrador.update(cifrado.subarray(0, cifrado.length - 16)), decifrador.final()]);
  const fin = relleno.lastIndexOf(2); // el mensaje termina en 0x02 (y ceros de relleno)
  return relleno.subarray(0, fin).toString("utf8");
}
