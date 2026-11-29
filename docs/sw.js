// Service worker de Copani Caballito: lo ÚNICO que hace es recibir las notificaciones push y mostrarlas.
//
// NO tiene manejador de "fetch": no intercepta ni guarda en caché ningún archivo de la app. Por eso no interfiere con el
// aviso de actualización (docs/actualizacion.js): la app sigue cargándose siempre de la red, como antes.
//
// Cada mensaje llega cifrado de punta a punta desde el programa de envío (automatizacion/) y trae
// { titulo, cuerpo, etiqueta, url }. Los navegadores (sobre todo Safari en iPhone) exigen que cada push muestre una
// notificación: por eso siempre se muestra algo, aunque el mensaje venga vacío o roto.

self.addEventListener("push", (evento) => {
  let datos = {};
  try {
    datos = evento.data ? evento.data.json() : {};
  } catch {
    datos = { cuerpo: evento.data ? evento.data.text() : "" };
  }
  evento.waitUntil(
    self.registration.showNotification(datos.titulo || "Copani Caballito", {
      body: datos.cuerpo || "",
      icon: "logo-192.png",
      tag: datos.etiqueta || undefined, // una notificación con la misma etiqueta reemplaza a la anterior
      data: { url: datos.url || "./" },
    }),
  );
});

// Al tocar la notificación se abre la app (o, si ya está abierta, se la trae al frente).
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const destino = new URL(evento.notification.data?.url || "./", self.registration.scope).href;
  evento.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const ventana of ventanas) {
        if (ventana.url.startsWith(self.registration.scope) && "focus" in ventana) return ventana.focus();
      }
      return self.clients.openWindow(destino);
    })(),
  );
});
