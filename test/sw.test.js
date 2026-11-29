import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Carga docs/sw.js tal cual está, con un "self" de mentira, para ver qué hace con cada mensaje y con cada toque.
function cargar() {
  const oyentes = {};
  const estado = { mostradas: [], abiertas: [], ventanas: [] };
  const self = {
    registration: { scope: "https://copanicaballito-blip.github.io/copani-caballito-app/", showNotification: async (titulo, opciones) => { estado.mostradas.push({ titulo, ...opciones }); } },
    clients: { matchAll: async () => estado.ventanas, openWindow: async (url) => { estado.abiertas.push(url); } },
    addEventListener: (nombre, funcion) => { oyentes[nombre] = funcion; },
  };
  vm.runInNewContext(readFileSync(new URL("../docs/sw.js", import.meta.url), "utf8"), { self, URL });
  return { oyentes, estado };
}
async function disparar(oyente, evento) {
  let promesa;
  oyente({ ...evento, waitUntil: (p) => { promesa = p; } });
  await promesa;
}
const mensaje = (objeto) => ({ data: { json: () => objeto, text: () => JSON.stringify(objeto) } });

test("solo escucha push y toques en la notificación: NO tiene 'fetch' (no toca los archivos de la app)", () => {
  const { oyentes } = cargar();
  assert.deepEqual(Object.keys(oyentes).sort(), ["notificationclick", "push"]);
  assert.ok(!/addEventListener\(\s*["']fetch["']/.test(readFileSync(new URL("../docs/sw.js", import.meta.url), "utf8")));
});

test("un mensaje del servidor se muestra con su título, texto y etiqueta", async () => {
  const { oyentes, estado } = cargar();
  await disparar(oyentes.push, mensaje({ titulo: "Pago registrado", cuerpo: "Ana pagó $ 20.000.", etiqueta: "evento-e1", url: "./" }));
  assert.equal(estado.mostradas.length, 1);
  // (JSON: los objetos creados dentro del contexto aislado de la prueba no comparten prototipos con los de acá)
  assert.deepEqual(JSON.parse(JSON.stringify(estado.mostradas[0])), { titulo: "Pago registrado", body: "Ana pagó $ 20.000.", icon: "logo-192.png", tag: "evento-e1", data: { url: "./" } });
});

test("siempre se muestra algo (Safari lo exige): mensaje roto, sin datos o incompleto", async () => {
  const { oyentes, estado } = cargar();
  await disparar(oyentes.push, { data: { json: () => { throw new SyntaxError("no es JSON"); }, text: () => "texto suelto" } });
  await disparar(oyentes.push, {});
  await disparar(oyentes.push, mensaje({}));
  assert.equal(estado.mostradas.length, 3);
  assert.equal(estado.mostradas[0].titulo, "Copani Caballito");
  assert.equal(estado.mostradas[0].body, "texto suelto");
  assert.equal(estado.mostradas[1].body, "");
  assert.ok(estado.mostradas.every((m) => m.titulo && m.data.url === "./"));
});

test("al tocar la notificación: si la app ya está abierta se la trae al frente; si no, se abre", async () => {
  const { oyentes, estado } = cargar();
  let cerrada = false;
  const noti = { close: () => { cerrada = true; }, data: { url: "./" } };
  // abierta (con otra dirección dentro de la app) -> foco
  let enfocada = 0;
  estado.ventanas = [{ url: "https://otro.com/", focus: () => { throw new Error("no debería"); } }, { url: "https://copanicaballito-blip.github.io/copani-caballito-app/?x=1", focus: async () => { enfocada += 1; } }];
  await disparar(oyentes.notificationclick, { notification: noti });
  assert.equal(cerrada, true);
  assert.equal(enfocada, 1);
  assert.deepEqual(estado.abiertas, []);
  // cerrada -> se abre en la dirección de la app
  estado.ventanas = [];
  await disparar(oyentes.notificationclick, { notification: { close() {}, data: { url: "./" } } });
  assert.deepEqual(estado.abiertas, ["https://copanicaballito-blip.github.io/copani-caballito-app/"]);
  // sin datos en la notificación
  await disparar(oyentes.notificationclick, { notification: { close() {} } });
  assert.equal(estado.abiertas.at(-1), "https://copanicaballito-blip.github.io/copani-caballito-app/");
});
