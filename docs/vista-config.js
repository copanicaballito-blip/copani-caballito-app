// Cuadro de Configuración (engranaje): mi cuenta (contraseña, email de ingreso, salir) y "Acerca de" (versión).
// Se dibuja una vez al abrirlo; lo que cambia después (el estado de la versión, los mensajes) se escribe en su lugar
// para no borrar lo que la persona está tipeando.
import { enlaceWhatsApp, formatoFecha, normalizarWhatsApp } from "./logica.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * Lo que dice la línea de estado de la versión.
 * @param hay "nueva" (hay otra publicada), "al-dia", "sin-datos" (todavía no se pudo comprobar) o "revisando"
 */
export function htmlEstadoVersion({ hay, remota }) {
  if (hay === "revisando") return `<div class="estado-version sin-datos" role="status">Buscando actualizaciones…</div>`;
  if (hay === "nueva") {
    const cual = [remota?.numero, remota?.fecha ? formatoFecha(remota.fecha) : ""].filter(Boolean).join(" · ");
    return `
      <div class="estado-version nueva" role="status">⬆ Hay una versión nueva${cual ? `: ${esc(cual)}` : ""}.</div>
      <button type="button" class="primario" data-config="actualizar" style="width:100%">Actualizar ahora</button>`;
  }
  if (hay === "al-dia") return `<div class="estado-version al-dia" role="status">✓ Tenés la última versión.</div>`;
  return `<div class="estado-version sin-datos" role="status">No se pudo comprobar si hay una versión nueva (¿sin conexión?).</div>`;
}

/**
 * Sección "Notificaciones" de Configuración (este dispositivo). `estado.tipo`: "revisando", "no-soportado" (con `motivo`),
 * "bloqueadas", "apagadas", "por-activar" o "activas" (ver docs/notificaciones.js).
 */
export function htmlNotificaciones(estado) {
  const activas = estado.tipo === "activas";
  const habilitado = !["revisando", "no-soportado", "bloqueadas"].includes(estado.tipo);
  const interruptor = `
    <label class="interruptor">
      <input type="checkbox" role="switch" data-config="notif"${activas ? " checked" : ""}${habilitado ? "" : " disabled"}>
      <span class="pista" aria-hidden="true"></span>
      <span class="rotulo">Notificaciones en este dispositivo</span>
    </label>`;
  const textos = {
    revisando: "Comprobando…",
    "no-soportado": estado.motivo === "ios-sin-instalar"
      ? "En iPhone y iPad hace falta instalar la app: abrila en Safari, tocá Compartir → “Agregar a pantalla de inicio” y abrila desde el ícono (iOS 16.4 o más)."
      : "Este navegador no permite recibir notificaciones.",
    bloqueadas: "Están bloqueadas para esta app. Habilitalas en los ajustes del navegador (o del sistema) y volvé a abrir esta pantalla.",
    apagadas: "Apagadas en este dispositivo. Encendé el interruptor para volver a recibir los avisos.",
    "por-activar": "Todavía falta tu permiso. Encendé el interruptor y aceptá cuando el navegador te pregunte.",
    activas: "Activadas: te avisamos de los vencimientos del día, de cada pago registrado y de cada cuenta saldada. Los avisos de pagos pueden demorar unos minutos.",
  };
  return `
    ${interruptor}
    <p class="nota">${esc(textos[estado.tipo] ?? "")}</p>
    ${activas ? `<button type="button" data-config="notif-probar" style="width:100%;margin-top:8px">Ver una notificación de prueba</button>` : ""}`;
}

/** Lo que dice debajo del campo de WhatsApp mientras se escribe: el número tal como se va a usar, o qué falta. */
export function textoVistaWhapp(texto) {
  if (!String(texto ?? "").trim()) return "";
  const numero = normalizarWhatsApp(texto);
  return numero ? `Se usará +${numero}` : "Todavía no parece un número válido: escribilo con código de área, por ejemplo 11 2345-6789.";
}

/** Sección "Contacto Copani": a quién se le manda el reporte de remitos por WhatsApp (se guarda en este dispositivo). */
export function htmlContacto(contacto = { nombre: "", whapp: "" }) {
  return `
    <form id="form-contacto" novalidate>
      <p class="nota">Es a quien le mandás el reporte de remitos por WhatsApp desde “Deuda Copani”. Se guarda en este dispositivo.</p>
      <label>Nombre
        <input name="nombre" maxlength="40" autocomplete="off" placeholder="Ej. Carolina" value="${esc(contacto.nombre ?? "")}">
      </label>
      <label>WhatsApp (celular con código de área)
        <input name="whapp" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej. 11 2345-6789" value="${esc(contacto.whapp ?? "")}">
      </label>
      <p class="nota" id="vista-whapp" aria-live="polite">${esc(textoVistaWhapp(contacto.whapp))}</p>
      <p class="error" id="error-contacto" role="alert"></p>
      <p class="ok" id="ok-contacto" role="status"></p>
      <button class="primario" style="width:100%">Guardar contacto</button>
    </form>`;
}

/**
 * @param modo "nube" o "demo"
 * @param email email con el que se ingresó
 * @param puedeCambiarEmail true cuando la persona ya está registrada por identificador (ver datos.js: inscribirUsuario)
 * @param version { numero, fecha } de la app instalada
 */
export function htmlConfig({ modo, email, puedeCambiarEmail, version, estadoVersion, estadoNotif = { tipo: "revisando" }, contacto = { nombre: "", whapp: "" } }) {
  const cuenta = modo === "nube"
    ? `
      <h3>Mi cuenta</h3>
      <div class="cfg-fila"><span>Ingresaste como</span><strong>${esc(email)}</strong></div>

      <details id="cfg-clave">
        <summary>Cambiar contraseña</summary>
        <form id="form-clave" novalidate>
          <label>Contraseña actual
            <input type="password" name="actual" autocomplete="current-password" required>
          </label>
          <label>Contraseña nueva (mínimo 6 caracteres)
            <input type="password" name="nueva" autocomplete="new-password" minlength="6" required>
          </label>
          <label>Repetí la contraseña nueva
            <input type="password" name="repetir" autocomplete="new-password" required>
          </label>
          <p class="error" id="error-clave" role="alert"></p>
          <p class="ok" id="ok-clave" role="status"></p>
          <button class="primario" style="width:100%">Cambiar contraseña</button>
        </form>
      </details>

      <details id="cfg-email">
        <summary>Cambiar email de ingreso</summary>
        ${puedeCambiarEmail
          ? `<form id="form-email" novalidate>
              <p class="nota">Te mandamos un mail con un link al email nuevo. Hasta que lo abras, seguís ingresando con el email de siempre.</p>
              <label>Email nuevo
                <input type="email" name="nuevo" autocomplete="email" autocapitalize="none" required>
              </label>
              <label>Tu contraseña (para confirmar que sos vos)
                <input type="password" name="clave" autocomplete="current-password" required>
              </label>
              <p class="error" id="error-email" role="alert"></p>
              <p class="ok" id="ok-email" role="status"></p>
              <button class="primario" style="width:100%">Enviar el mail de confirmación</button>
            </form>`
          : `<p class="nota" style="padding-bottom:12px">Todavía no se puede cambiar el email desde la app: falta actualizar las reglas de Firebase (se lo pedís a quien administra la app). Es para que, al cambiar el email, no pierdas el acceso.</p>`}
      </details>`
    : `
      <h3>Mi cuenta</h3>
      <p class="nota">Estás en el modo demo: no hay cuentas, y los datos quedan solo en este navegador.</p>`;

  return `
    <div class="cfg">
      <h2>Configuración</h2>
      ${cuenta}

      ${modo === "nube" ? `<h3>Notificaciones</h3><div id="cfg-notif">${htmlNotificaciones(estadoNotif)}</div>` : ""}

      <h3>Contacto Copani</h3>
      <div id="cfg-contacto">${htmlContacto(contacto)}</div>

      <h3>Acerca de la app</h3>
      <div class="cfg-fila"><span>Aplicación</span><strong>Copani Caballito · Gastos</strong></div>
      <div class="cfg-fila"><span>Versión instalada</span><strong id="cfg-numero">${esc(version.numero)}</strong></div>
      <div class="cfg-fila"><span>Fecha de release</span><strong id="cfg-fecha">${version.fecha ? formatoFecha(version.fecha) : "—"}</strong></div>
      <div id="cfg-version-estado">${htmlEstadoVersion(estadoVersion)}</div>
      <button type="button" data-config="buscar" style="width:100%;margin-top:8px">Buscar actualizaciones</button>

      <div class="acciones" style="margin-top:20px">
        ${modo === "nube" ? `<button type="button" class="peligro" data-config="salir">Cerrar sesión</button>` : ""}
        <button type="button" data-config="cerrar">Cerrar</button>
      </div>
    </div>`;
}
