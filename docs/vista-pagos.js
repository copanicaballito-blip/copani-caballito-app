// Cuadro "Pagos realizados" (botón "Detalle de pagos" de Gastos y de Deuda Copani): cada pago con su fecha, monto, forma de pago y
// destino (a qué gasto o remito fue). Arma el HTML a partir de las filas que da `filasDePagos` (logica.js); app.js lo dibuja y atiende
// el filtro por mes. Sin DOM: se prueba en Node.
import { formatoFecha, formatoPesos, formatoPesosCentavos, mesesDePagos, nombreMes, pagosDelMes, totalesDePagos } from "./logica.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * @param filas lo que devuelve filasDePagos
 * @param mes "todos" o un mes "aaaa-mm" (el mes en que se HIZO el pago)
 * @param ambito "gastos" (todos los pagos de la solapa Gastos) o "deuda" (solo los remitos de Copani, con lo que bajó la deuda)
 */
export function htmlPagosRealizados({ filas, mes = "todos", ambito = "gastos" }) {
  const deuda = ambito === "deuda";
  const $ = deuda ? formatoPesosCentavos : formatoPesos;
  const meses = mesesDePagos(filas);
  const elegido = mes === "todos" || meses.includes(mes) ? mes : "todos";
  const visibles = pagosDelMes(filas, elegido);
  const t = totalesDePagos(visibles);
  const cartel = filas.length
    ? `No hay pagos en ${esc(nombreMes(elegido))}.`
    : deuda ? "Todavía no hay pagos de remitos." : "Todavía no hay pagos registrados.";

  return `
    <h2>${deuda ? "Pagos de remitos" : "Pagos realizados"}</h2>
    <p class="nota">${deuda
      ? "Cada pago cargado a los remitos de Copani, con lo que sobró y bajó la deuda congelada."
      : "Cada pago registrado en Gastos y en los remitos de Copani, del más reciente al más antiguo."}</p>
    ${filas.length ? `
    <label class="mes-pagos">Mes en que se pagó
      <select id="sel-mes-pagos" aria-label="Mes en que se pagó">
        <option value="todos"${elegido === "todos" ? " selected" : ""}>Todos los meses</option>
        ${meses.map((m) => `<option value="${m}"${m === elegido ? " selected" : ""}>${esc(nombreMes(m))}</option>`).join("")}
      </select>
    </label>` : ""}
    <section class="resumen ${deuda || t.aDeuda > 0 ? "dos" : "uno"}" aria-label="Total de pagos">
      <div class="dato"><span>Total pagado</span><strong>${$(t.total)}</strong><small>${t.cantidad} ${t.cantidad === 1 ? "pago" : "pagos"}${elegido === "todos" ? "" : ` · ${esc(nombreMes(elegido))}`}</small></div>
      ${deuda || t.aDeuda > 0
        ? `<div class="dato${t.aDeuda > 0 ? " verde" : ""}"><span>Bajó la deuda</span><strong>${$(t.aDeuda)}</strong><small>pagos de más sobre remitos</small></div>`
        : ""}
    </section>
    ${visibles.length
      ? `<ul class="pagos-lista">${visibles.map((f) => `
        <li>
          <div class="fila"><span class="pago-fecha">${f.fecha ? formatoFecha(f.fecha) : "Sin fecha"}</span><strong class="monto">${$(f.monto)}</strong></div>
          <dl class="pago-datos">
            <div><dt>Forma de pago</dt><dd>${esc(f.forma || "—")}</dd></div>
            <div><dt>Destino</dt><dd>${esc(f.destino)}</dd></div>
          </dl>
          ${f.aDeuda > 0 ? `<small class="verde">Incluye ${$(f.aDeuda)} que bajaron la deuda congelada (al remito: ${$(Math.round((f.monto - f.aDeuda) * 100) / 100)}).</small>` : ""}
          ${f.nota ? `<small>${esc(f.nota)}</small>` : ""}
        </li>`).join("")}</ul>`
      : `<p class="vacio">${cartel}</p>`}
    <div class="acciones"><button type="button" data-accion="cerrar-historial">Cerrar</button></div>`;
}
