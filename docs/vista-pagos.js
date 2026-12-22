// Cuadro "Pagos realizados" (botón "Detalle de pagos" de Gastos y de Deuda Copani): cada pago con su fecha, monto, forma de pago y
// destino (a qué gasto o remito fue). Arma el HTML a partir de las filas que da `filasDePagos` (logica.js); app.js lo dibuja y atiende
// el filtro por mes. En el ámbito "deuda" cada pago de remitos tiene "Editar" y "Eliminar" (corregir un pago repartido, ver `editarPagoDeRemitos`
// en logica.js); una devolución de mercadería figura con su tipo y no suma en "Total pagado". Sin DOM: se prueba en Node.
import { ETIQUETAS_TIPO_PAGO, formatoFecha, formatoPesos, formatoPesosCentavos, mesesDePagos, nombreMes, pagosDelMes, totalesDePagos } from "./logica.js";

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
      ? "Cada pago o devolución de mercadería (una transferencia o un pago en efectivo es uno solo), con los remitos a los que se aplicó y lo que bajó la deuda congelada. Con “Editar” se corrige el monto, la fecha, el tipo o a qué se imputa."
      : "Cada pago realizado, del más reciente al más antiguo. Un pago que se repartió entre varios remitos figura una sola vez."}</p>
    ${filas.length ? `
    <label class="mes-pagos">Mes en que se pagó
      <select id="sel-mes-pagos" aria-label="Mes en que se pagó">
        <option value="todos"${elegido === "todos" ? " selected" : ""}>Todos los meses</option>
        ${meses.map((m) => `<option value="${m}"${m === elegido ? " selected" : ""}>${esc(nombreMes(m))}</option>`).join("")}
      </select>
    </label>` : ""}
    <section class="resumen ${deuda || t.aDeuda > 0 || t.devoluciones > 0 ? "dos" : "uno"}" aria-label="Total de pagos">
      <div class="dato"><span>Total pagado</span><strong>${$(t.total)}</strong><small>${t.cantidad} ${t.cantidad === 1 ? "pago" : "pagos"}${elegido === "todos" ? "" : ` · ${esc(nombreMes(elegido))}`}</small></div>
      ${deuda || t.aDeuda > 0
        ? `<div class="dato${t.aDeuda > 0 ? " verde" : ""}"><span>Bajó la deuda</span><strong>${$(t.aDeuda)}</strong><small>pagos de más o imputados a la deuda</small></div>`
        : ""}
      ${t.devoluciones > 0
        ? `<div class="dato"><span>Devoluciones</span><strong>${$(t.totalDevoluciones)}</strong><small>${t.devoluciones} ${t.devoluciones === 1 ? "devolución" : "devoluciones"} de mercadería (no es plata pagada)</small></div>`
        : ""}
    </section>
    ${visibles.length
      ? `<ul class="pagos-lista">${visibles.map((f) => {
        const unico = f.destinos.length === 1 && f.aDeuda === 0; // un solo destino y nada para la deuda: alcanza con una línea
        const botones = deuda && f.editable && f.clave
          ? `<div class="pago-acciones">
            <button type="button" data-pago="editar" data-clave="${esc(f.clave)}" aria-label="Editar ${f.devolucion ? "la devolución" : "el pago"} del ${formatoFecha(f.fecha)} de ${$(f.monto)}">Editar</button>
            <button type="button" class="peligro" data-pago="eliminar" data-clave="${esc(f.clave)}" aria-label="Eliminar ${f.devolucion ? "la devolución" : "el pago"} del ${formatoFecha(f.fecha)} de ${$(f.monto)}">Eliminar</button>
          </div>`
          : "";
        return `
        <li${f.devolucion ? ` class="devolucion"` : ""}>
          <div class="fila"><span class="pago-fecha">${f.fecha ? formatoFecha(f.fecha) : "Sin fecha"}${f.fechaEstimada ? ` <small class="aprox">(vencimiento)</small>` : ""}</span><strong class="monto">${$(f.monto)}</strong></div>
          <dl class="pago-datos">
            <div><dt>${f.devolucion ? "Tipo" : "Forma de pago"}</dt><dd>${esc(f.forma || "—")}</dd></div>
            ${unico ? `<div><dt>Destino</dt><dd>${esc(f.destinos[0].etiqueta)}</dd></div>` : ""}
          </dl>
          ${unico ? "" : `<div class="aplicado">
            <span class="rotulo">Se aplicó a</span>
            <ul>${f.destinos.map((d) => `<li><span>${esc(d.etiqueta)}</span><b>${$(d.monto)}</b></li>`).join("")}${f.aDeuda > 0 ? `<li class="verde"><span>Deuda congelada</span><b>${$(f.aDeuda)}</b></li>` : ""}</ul>
          </div>`}
          ${f.nota ? `<small>${esc(f.nota)}</small>` : ""}
          ${botones}
        </li>`;
      }).join("")}</ul>
      ${visibles.some((f) => f.juntados) ? `<p class="nota">Los pagos de remitos cargados antes de la versión 1.6.1 con la misma fecha, forma de pago y nota se muestran juntos como un solo pago.</p>` : ""}
      ${visibles.some((f) => f.fechaEstimada) ? `<p class="nota">Los gastos marcados como “Pagado” antes de la versión 1.8.1 no guardaron cuándo se pagaron: figuran con su fecha de vencimiento (“vencimiento”) y se cuentan en ese mes. Los que se marcan ahora guardan el día en que se pagaron.</p>` : ""}`
      : `<p class="vacio">${cartel}</p>`}
    <div class="acciones"><button type="button" data-accion="cerrar-historial">Cerrar</button></div>`;
}
