// Programa principal de las notificaciones push. Lo corre GitHub Actions (ver .github/workflows/notificaciones.yml):
//   eventos      -> cada 5 minutos: avisa de cada pago registrado y de cada cuenta saldada (colección `eventos`)
//   vencimientos -> todos los días 8:05 (Argentina): avisa qué gastos vencen hoy
//
// Cómo funciona: inicia sesión en Firebase con una cuenta "robot", lee los dispositivos suscriptos (`suscripciones`)
// y las claves de envío (`config/push`, las crea la propia app) y manda el mensaje a cada dispositivo.
//
// IMPORTANTE: los registros de GitHub Actions de un repositorio público los puede ver cualquiera. Por eso este programa
// NUNCA escribe en el registro nombres de gastos, montos ni emails: solo cantidades.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { conectar, igual } from "./firestore.js";
import { ahoraAR, ZONA } from "./fechas.js";
import { gastosQueVencenHoy, notificacionDeEvento, notificacionDePrueba, notificacionDeVencimientos } from "./notificaciones.js";
import { crearEnviador } from "./enviar.js";

const RUTA_CONFIG = fileURLToPath(new URL("../docs/firebase-config.js", import.meta.url));
const OBLIGATORIAS = ["ROBOT_EMAIL", "ROBOT_CLAVE"];
const MAXIMO_EVENTOS_POR_VEZ = 20; // si se juntaron muchos (ej. después de un corte), el resto sale en la corrida siguiente
const VIGENCIA_DE_UN_EVENTO_MS = 24 * 60 * 60 * 1000; // un pago de hace más de un día ya no se avisa
const ASUNTO = "https://copanicaballito-blip.github.io/copani-caballito-app/"; // contacto del servidor de envío (lo exige Web Push)

// El texto de cada programación es el de .github/workflows/notificaciones.yml (GitHub lo pasa tal cual en `github.event.schedule`).
const PROGRAMACIONES = { "*/5 * * * *": "eventos", "5 11 * * *": "vencimientos" };

/** apiKey y proyecto de Firebase: son los mismos datos públicos que usa la app (docs/firebase-config.js). */
export function leerConfigFirebase(ruta = RUTA_CONFIG) {
  const texto = readFileSync(ruta, "utf8");
  const dato = (campo) => texto.match(new RegExp(`${campo}:\\s*"([^"]*)"`))?.[1];
  const config = { apiKey: dato("apiKey"), proyecto: dato("projectId") };
  if (!config.apiKey || !config.proyecto) throw new Error("docs/firebase-config.js no tiene apiKey y projectId.");
  return config;
}

/** Qué hay que hacer: lo que se eligió a mano al ejecutar, o lo que corresponde a la programación que disparó la corrida. */
export function tipoDeEjecucion({ programacion, tipo }) {
  return tipo || PROGRAMACIONES[programacion] || null;
}

const porFecha = (a, b) => a.creadoEn.localeCompare(b.creadoEn);

/**
 * Ejecuta un tipo de envío y devuelve un resumen ({ tipo, estado, ... }).
 * `enviador` y `config` se pueden pasar para las pruebas automáticas.
 */
export async function ejecutar({ env = process.env, ahora = new Date(), enviador, config, log = console.log } = {}) {
  process.env.TZ = ZONA;
  const manual = Boolean(env.TIPO);
  const tipo = tipoDeEjecucion({ programacion: env.PROGRAMACION, tipo: env.TIPO });
  if (!tipo) throw new Error(`Programación desconocida: "${env.PROGRAMACION ?? ""}".`);
  const prueba = manual && env.PRUEBA === "true";

  const faltan = OBLIGATORIAS.filter((nombre) => !env[nombre]?.trim());
  if (faltan.length) return { tipo, estado: "sin-configurar", faltan };
  log(`::add-mask::${env.ROBOT_EMAIL.trim()}`);

  const cliente = await conectar({ ...(config ?? leerConfigFirebase()), email: env.ROBOT_EMAIL.trim(), clave: env.ROBOT_CLAVE });

  // Claves de envío: las crea la app la primera vez que alguien activa las notificaciones.
  const claves = await cliente.leer("config", "push");
  if (!claves?.publica || !claves?.privada) {
    log("Todavía no hay claves de notificaciones: se crean cuando alguien activa las notificaciones desde la app.");
    return { tipo, estado: "sin-claves" };
  }
  const enviar = enviador ?? crearEnviador({ publica: claves.publica, privada: claves.privada, asunto: env.PUSH_ASUNTO || ASUNTO });
  let suscripciones = await cliente.listar("suscripciones");

  /** Manda una notificación a todos los dispositivos. Los que ya no reciben (404/410) se olvidan. */
  async function difundir(notificacion) {
    const r = { entregadas: 0, fallas: 0, vencidas: 0 };
    const resultados = await Promise.all(suscripciones.map((s) => enviar(s, notificacion).then((x) => [s, x])));
    for (const [suscripcion, resultado] of resultados) {
      if (resultado.ok) r.entregadas += 1;
      else if (resultado.vencida) {
        r.vencidas += 1;
        await cliente.eliminar("suscripciones", suscripcion.id);
        suscripciones = suscripciones.filter((x) => x.id !== suscripcion.id);
      } else r.fallas += 1;
    }
    return r;
  }

  // ---- Prueba a mano: una notificación de ejemplo a todos los dispositivos (sin datos reales ni marcas) ----
  if (prueba) {
    const r = await difundir(notificacionDePrueba());
    log(`Prueba: ${r.entregadas} entregadas, ${r.fallas} con error, ${r.vencidas} dispositivos dados de baja.`);
    return { tipo, estado: "prueba", ...r };
  }

  // ---- Pagos y cuentas saldadas ----
  if (tipo === "eventos") {
    const pendientes = (await cliente.consultar("eventos", [igual("enviado", false)])).sort(porFecha);
    const aProcesar = pendientes.slice(0, MAXIMO_EVENTOS_POR_VEZ);
    let enviados = 0;
    let omitidos = 0;
    let entregas = 0;
    let vencidas = 0;
    for (const evento of aProcesar) {
      const viejo = ahora.getTime() - Date.parse(evento.creadoEn) > VIGENCIA_DE_UN_EVENTO_MS;
      if (viejo || suscripciones.length === 0) {
        omitidos += 1; // un pago de hace más de un día, o todavía no hay dispositivos: no se avisa a nadie de algo viejo
      } else {
        const r = await difundir(notificacionDeEvento(evento));
        entregas += r.entregadas;
        vencidas += r.vencidas;
        if (r.entregadas === 0 && r.fallas > 0) {
          log("No se pudo entregar a ningún dispositivo: se reintenta en la próxima corrida.");
          break; // sin marcar: error pasajero del servicio de push
        }
        enviados += 1;
      }
      await cliente.actualizar("eventos", evento.id, { enviado: true, enviadoEn: ahora.toISOString() });
    }
    const sin = pendientes.length - enviados - omitidos;
    log(`Eventos: ${enviados} avisados, ${omitidos} omitidos, ${sin} sin procesar. Entregas: ${entregas}. Dispositivos dados de baja: ${vencidas}.`);
    return { tipo, estado: "ok", enviados, omitidos, pendientes: sin, entregas, vencidas };
  }

  // ---- Vencimientos de hoy ----
  const hoy = ahoraAR(ahora).fecha;
  const marca = `vencimientos-${hoy}`;
  if (await cliente.existe("informes", marca)) {
    log("Vencimientos: ya se avisó hoy, no se repite.");
    return { tipo, estado: "ya-enviado", marca };
  }
  const [unicos, series] = await Promise.all([cliente.listar("gastos"), cliente.listar("recurrentes")]);
  const vencen = gastosQueVencenHoy(unicos, series, hoy);
  if (vencen.length === 0) {
    log("Vencimientos: hoy no vence ningún gasto.");
    return { tipo, estado: "sin-vencimientos" };
  }
  if (suscripciones.length === 0) {
    log(`Vencimientos: hoy vencen ${vencen.length}, pero todavía no hay dispositivos con notificaciones activas.`);
    return { tipo, estado: "sin-dispositivos", gastos: vencen.length };
  }
  const r = await difundir(notificacionDeVencimientos(vencen, hoy));
  if (r.entregadas > 0) await cliente.crear("informes", marca, { tipo: "vencimientos", enviadoEn: ahora.toISOString() });
  log(`Vencimientos: ${vencen.length} gastos. Entregas: ${r.entregadas}, con error: ${r.fallas}, dispositivos dados de baja: ${r.vencidas}.`);
  return { tipo, estado: r.entregadas > 0 ? "ok" : "sin-entregas", marca, gastos: vencen.length, ...r };
}

// ---- Cuando se corre desde la línea de comandos (GitHub Actions) ----
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const manual = Boolean(process.env.TIPO);
  ejecutar()
    .then((r) => {
      if (r.estado === "sin-configurar") {
        console.log(`::warning::Las notificaciones todavía no están configuradas. Faltan: ${r.faltan.join(", ")}.`);
        process.exitCode = manual ? 1 : 0; // programado: sin falla (no llenar de avisos de error); a mano: se ve en rojo
      }
    })
    .catch((e) => {
      console.error(`::error::${e.message}`);
      // Los eventos se revisan cada 5 minutos: si falla seguido no se marca como error para no llenar el mail de avisos de GitHub.
      const silencioso = !manual && tipoDeEjecucion({ programacion: process.env.PROGRAMACION }) === "eventos";
      process.exitCode = silencioso ? 0 : 1;
    });
}
