// Solapa "Efectivo": arma el HTML a partir del estado (app.js dibuja y atiende los toques). Sin DOM: se prueba en Node.
//
//  - Arriba, el EFECTIVO DISPONIBLE (el mismo que se usa en "Disponibilidad y Pagos") y los botones para cargar un ingreso o un egreso.
//  - Ingresos y egresos del mes elegido (sin contar el saldo inicial).
//  - La lista de movimientos del mes, del más reciente al más antiguo, cada uno con el saldo que quedó después: los cargados a mano
//    (se pueden corregir y borrar) y los pagos en efectivo de los gastos (solo se ven: se corrigen en el gasto que los originó).
import {
  EFECTIVO_APERTURA, ETIQUETAS_TIPO_EFECTIVO, CONCEPTO_EFECTIVO_MAX, formatoFecha, formatoPesos, formatoPesosCentavos, mesDe, mesesDeEfectivo,
  nombreMes, numeroConComa, totalesDeEfectivo,
} from "./logica.js";
import { textoVistaMonto } from "./vista-deuda.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** El monto de un movimiento con su signo: "+ $ 1.000" / "− $ 250". */
const conSigno = (f) => `<span class="nw">${f.tipo === "ingreso" ? "+" : "−"} ${formatoPesos(f.monto)}</span>`;

function htmlFila(f) {
  const manual = f.origen === "manual";
  const apertura = f.origen === "apertura";
  const origen = apertura ? "" : manual ? (f.tipo === "ingreso" ? "Ingreso" : "Egreso") : "Pago en efectivo";
  const detalle = [
    manual && f.por ? `Cargado por ${esc(f.por)}` : "",
    f.origen === "pago" ? "Sale de los pagos de Gastos" : "",
    f.nota ? esc(f.nota) : "",
  ].filter(Boolean).join(" · ");
  return `
    <li class="ef-fila ${f.tipo}${apertura ? " apertura" : ""}${f.origen === "pago" ? " pago" : ""}">
      <div class="fila"><span class="ef-fecha">${formatoFecha(f.fecha)}${origen ? ` <small class="ef-origen">${origen}</small>` : ""}</span><strong class="monto ${f.tipo}">${conSigno(f)}</strong></div>
      <p class="ef-concepto">${esc(f.concepto)}${apertura ? ` <small>(con lo que empezó el control del efectivo)</small>` : ""}</p>
      <div class="fila ef-pie"><small>Efectivo después: <b class="${f.saldo < 0 ? "rojo" : ""}">${formatoPesos(f.saldo)}</b></small>${manual ? `<button type="button" class="enlace" data-efe="editar" data-mid="${esc(f.id)}">Editar</button>` : ""}</div>
      ${detalle ? `<small class="ef-detalle">${detalle}</small>` : ""}
    </li>`;
}

/**
 * @param resumen lo que devuelve resumenEfectivo ({ saldo, filas, ingresos, egresos })
 * @param mes     "aaaa-mm" o "todos": el mes que se está mirando
 * @param estado  "cargando" (todavía no llegó la lectura), "listo" o "sin-permiso" (las reglas no habilitan la colección)
 */
export function htmlEfectivo({ resumen, mes, hoy, estado = "listo" }) {
  const meses = mesesDeEfectivo(resumen.filas, hoy);
  const elegido = mes === "todos" || meses.includes(mes) ? mes : mesDe(hoy);
  const visibles = elegido === "todos" ? resumen.filas : resumen.filas.filter((f) => mesDe(f.fecha) === elegido);
  const t = totalesDeEfectivo(resumen.filas, elegido);
  const negativo = resumen.saldo < 0;
  const cargando = estado === "cargando";
  const nombre = elegido === "todos" ? "todos los meses" : nombreMes(elegido);
  return `
    <div class="efectivo">
      <section class="deuda-hero ef-hero" aria-label="Efectivo disponible">
        <span class="deuda-rotulo">${negativo ? "Faltante de efectivo" : "Efectivo disponible"}</span>
        <strong class="deuda-monto ef-saldo${negativo ? "" : " favor"}" id="efectivo-saldo">${cargando ? "…" : formatoPesos(negativo ? -resumen.saldo : resumen.saldo)}</strong>
        <small>${negativo
          ? "Se pagó más efectivo del que había cargado: cargá el ingreso que falta."
          : `Es el efectivo que se usa en “Disponibilidad y Pagos”. Saldo inicial ${formatoPesos(EFECTIVO_APERTURA.monto)} al ${formatoFecha(EFECTIVO_APERTURA.fecha)}.`}</small>
        ${estado === "sin-permiso"
          ? `<small class="ef-aviso">Todavía no se pueden cargar movimientos: falta actualizar las reglas de Firebase. El saldo se calcula igual con el saldo inicial y los pagos en efectivo.</small>`
          : ""}
        <div class="deuda-botones">
          <button type="button" class="primario" data-efe="ingreso">+ Ingreso</button>
          <button type="button" data-efe="egreso">− Egreso</button>
        </div>
      </section>

      <label class="mes-pagos">Mes
        <select id="sel-mes-efectivo" aria-label="Mes de los movimientos">
          <option value="todos"${elegido === "todos" ? " selected" : ""}>Todos los meses</option>
          ${meses.map((m) => `<option value="${m}"${m === elegido ? " selected" : ""}>${esc(nombreMes(m))}</option>`).join("")}
        </select>
      </label>
      <section class="resumen dos" aria-label="Movimientos del mes">
        <div class="dato"><span>Ingresos</span><strong class="verde">${formatoPesos(t.ingresos)}</strong><small>${esc(nombre)}</small></div>
        <div class="dato"><span>Egresos</span><strong class="rojo">${formatoPesos(t.egresos)}</strong><small>incluye los pagos en efectivo</small></div>
      </section>

      <h2 class="deuda-titulo">Movimientos</h2>
      ${visibles.length
        ? `<ul class="pagos-lista ef-lista">${visibles.map(htmlFila).join("")}</ul>`
        : `<p class="vacio">No hay movimientos en ${esc(nombre)}.</p>`}
      <p class="nota">Los pagos de gastos y remitos hechos “en efectivo” (al cargar el pago, con el planificador o en un gasto cuya forma de pago es Efectivo) descuentan solos de acá desde el ${formatoFecha(EFECTIVO_APERTURA.fecha)}. Lo demás —retiros, cobros en efectivo, cambio— se carga con “Ingreso” o “Egreso”.</p>
    </div>`;
}

const campoMonto = (valor) => `
  <label>Monto ($)
    <input name="monto" inputmode="decimal" autocomplete="off" placeholder="Ej. 50.000" value="${esc(valor)}" data-vista="monto" required>
  </label>
  <p class="nota vista-monto" data-vista-de="monto" aria-live="polite">${esc(textoVistaMonto(valor))}</p>`;

/**
 * Cuadro para cargar o corregir un movimiento. `movimiento` es el que se corrige (con id) o null si es uno nuevo; `tipo` es el que
 * se preselecciona al cargar uno nuevo.
 */
export function htmlFormMovimiento({ movimiento = null, tipo = "ingreso", hoy }) {
  const m = movimiento;
  const t = m?.tipo ?? tipo;
  return `
    <form id="form-efectivo" novalidate${m ? ` data-mid="${esc(m.id)}"` : ""}>
      <h2>${m ? "Corregir movimiento" : t === "ingreso" ? "Cargar ingreso de efectivo" : "Cargar egreso de efectivo"}</h2>
      <label>Tipo
        <select name="tipo">
          ${["ingreso", "egreso"].map((k) => `<option value="${k}"${k === t ? " selected" : ""}>${ETIQUETAS_TIPO_EFECTIVO[k]} (${k === "ingreso" ? "entra efectivo" : "sale efectivo"})</option>`).join("")}
        </select>
      </label>
      ${campoMonto(m ? numeroConComa(m.monto, { siempreDecimales: false }) : "")}
      <label>Fecha
        <input name="fecha" type="date" min="${EFECTIVO_APERTURA.fecha}" max="${esc(hoy)}" value="${esc(m?.fecha ?? hoy)}" required>
      </label>
      <label>Concepto
        <input name="concepto" maxlength="${CONCEPTO_EFECTIVO_MAX}" autocomplete="off" placeholder="Ej. Caja del sábado, retiro del banco, cadete" value="${esc(m?.concepto ?? "")}" required>
      </label>
      <p class="error" id="error-efectivo" role="alert"></p>
      <div class="acciones">
        ${m ? `<button type="button" class="peligro" data-efe="eliminar">Eliminar</button>` : ""}
        <button type="button" data-efe="cancelar">Cancelar</button>
        <button class="primario">${m ? "Guardar cambios" : "Guardar"}</button>
      </div>
    </form>`;
}

/** Cómo se ve un monto con centavos en el cuadro de aviso al guardar (con centavos si hay). */
export const textoMovimientoCargado = (m) => `${ETIQUETAS_TIPO_EFECTIVO[m.tipo]} de ${formatoPesosCentavos(m.monto).replace(/,00$/, "")} guardado.`;
