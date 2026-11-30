// Qué dice cada notificación. Cada función devuelve { titulo, cuerpo, etiqueta, url }: es lo que recibe el service worker
// de la app (docs/sw.js) ya cifrado de punta a punta (el servicio de push de Google/Apple/Mozilla no puede leerlo).
import { agruparRemitos, expandirRecurrentes, formatoPesos, gastosAPagar, saldoDe } from "../docs/logica.js";

const MARCA_PRUEBA = "[PRUEBA] ";

/** "ana.perez@ejemplo.com" -> "Ana.perez" (con quién se hizo el pago). */
function nombreDe(email) {
  const parte = String(email ?? "").split("@")[0];
  return parte ? parte[0].toUpperCase() + parte.slice(1) : "Alguien";
}

/** Un pago registrado, o una cuenta que quedó saldada con ese pago. `evento` es un documento de la colección `eventos`. */
export function notificacionDeEvento(evento) {
  if (evento.tipo === "saldada") {
    return {
      titulo: "Cuenta saldada",
      cuerpo: `“${evento.descripcion}” quedó pagada (último pago: ${formatoPesos(evento.monto)}).`,
      etiqueta: `evento-${evento.id}`,
      url: "./",
    };
  }
  return {
    titulo: "Pago registrado",
    cuerpo: `${nombreDe(evento.por)} pagó ${formatoPesos(evento.monto)} de “${evento.descripcion}”. Saldo pendiente: ${formatoPesos(evento.saldo)}.`,
    etiqueta: `evento-${evento.id}`,
    url: "./",
  };
}

/** Los gastos que vencen HOY y siguen sin pagar (con los meses de los recurrentes y los remitos de una fecha unificados), el más atrasado primero. */
export function gastosQueVencenHoy(unicos, series, hoy) {
  return gastosAPagar([...agruparRemitos(unicos), ...expandirRecurrentes(series, hoy)], hoy).filter((g) => g.fechaPago === hoy);
}

/** "Hoy vencen 3 gastos": los nombres (hasta 4) y el total que falta pagar. */
export function notificacionDeVencimientos(gastos, hoy) {
  const n = gastos.length;
  const nombres = gastos.slice(0, 4).map((g) => g.descripcion);
  const resto = n - nombres.length;
  const lista = resto > 0 ? `${nombres.join(", ")} y ${resto} más` : nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0];
  const total = gastos.reduce((suma, g) => suma + saldoDe(g), 0);
  return {
    titulo: `Hoy vencen ${n} ${n === 1 ? "gasto" : "gastos"}`,
    cuerpo: `${lista}. Total a pagar: ${formatoPesos(total)}.`,
    etiqueta: `vencimientos-${hoy}`,
    url: "./",
  };
}

/** Para probar a mano que las notificaciones llegan (no lleva datos reales). */
export function notificacionDePrueba() {
  return {
    titulo: `${MARCA_PRUEBA}Notificaciones de Copani`,
    cuerpo: "Si ves esto, las notificaciones funcionan en este dispositivo.",
    etiqueta: "prueba",
    url: "./",
  };
}
