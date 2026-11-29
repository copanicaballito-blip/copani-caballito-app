// Pantalla "Disponibilidad y Pagos": arma el HTML a partir del estado (app.js dibuja y atiende los toques).
//
//  1. Total a pagar HOY = saldo de los gastos vencidos + los que vencen hoy.
//  2. Disponible en Mercado Pago, Mercado Pago Futuro, Galicia y Efectivo (lo cargan las personas; es compartido),
//     su suma, y el saldo o faltante contra el total a pagar.
//  3. Planificador: se tildan los gastos que se van a pagar, con qué fuente y cuánto; se ve cuánto queda en cada una y
//     se registran los pagos juntos.
import {
  FUENTES, disponiblesDe, etiquetaFuente, etiquetaForma, formatoFecha, formatoPesos, gastosAPagar, hoyISO,
  pagadoDe, resultadoDisponibilidad, resumenPlan, saldoDe, textoVencimiento, totalesAPagar,
} from "./logica.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** 1234567 -> "1.234.567" (sin el signo $, para los campos que se escriben). */
export const conPuntos = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** "Cargado hoy a las 10:32 por ana@…" / "⚠ Cargado el 27/11/2026…". */
function textoCarga(disp, hoy) {
  if (!disp?.actualizadoEn) return "Todavía no se cargó nada.";
  const cuando = new Date(disp.actualizadoEn);
  if (Number.isNaN(cuando.getTime())) return "";
  const por = disp.por ? ` por ${esc(disp.por)}` : "";
  const dia = hoyISO(cuando);
  if (dia === hoy) {
    const hora = cuando.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `Cargado hoy a las ${hora}${por}.`;
  }
  return `<span class="vieja">⚠ Cargado el ${formatoFecha(dia)}${por}: revisá que sigan siendo los montos de hoy.</span>`;
}

/** Texto de "Queda en…"/"Faltan…" de un gasto elegido (se actualiza mientras se escribe). */
function textoQueda(sel, rp) {
  const queda = rp.porFuente[sel.fuente]?.queda ?? 0;
  const lugar = etiquetaFuente(sel.fuente);
  return { rojo: queda < 0, texto: queda < 0 ? `Faltan ${formatoPesos(-queda)} en ${lugar}` : `Queda en ${lugar}: ${formatoPesos(queda)}` };
}

function itemPlan(g, hoy, plan, rp, escrito) {
  const sel = plan[g.id];
  const vencido = g.fechaPago < hoy;
  const rel = textoVencimiento(g, hoy);
  const parcial = (g.pagos ?? []).length ? ` · Pagado ${formatoPesos(pagadoDe(g))} de ${formatoPesos(g.monto)}` : "";
  const forma = g.formaPago ? ` · ${esc(etiquetaForma(g.formaPago))}` : "";
  const id = esc(g.id);
  let controles = "";
  if (sel) {
    const queda = textoQueda(sel, rp);
    const textoMonto = escrito[`plan:${g.id}`] ?? conPuntos(sel.monto);
    controles = `
      <div class="plan-controles">
        <label>Pagar ($)
          <input data-plan-monto="${id}" data-foco="plan-monto:${id}" inputmode="numeric" autocomplete="off" value="${esc(textoMonto)}">
        </label>
        <label>Con
          <select data-plan-fuente="${id}" data-foco="plan-fuente:${id}">
            ${FUENTES.map((f) => `<option value="${f}"${f === sel.fuente ? " selected" : ""}>${esc(etiquetaFuente(f))}</option>`).join("")}
          </select>
        </label>
        <p class="plan-queda${queda.rojo ? " rojo" : ""}" data-queda="${id}">${esc(queda.texto)}</p>
      </div>`;
  }
  return `
    <li class="plan-item ${vencido ? "vencido" : "hoy"}${sel ? " elegido" : ""}">
      <label class="plan-check">
        <input type="checkbox" data-plan-sel="${id}" data-foco="plan-sel:${id}"${sel ? " checked" : ""}>
        <span class="desc">${esc(g.descripcion)}</span>
        <span class="monto">${formatoPesos(saldoDe(g))}</span>
      </label>
      <p class="plan-detalle"><span class="${vencido ? "vencido" : ""}">${esc(rel)}</span> · ${formatoFecha(g.fechaPago)}${parcial}${forma}</p>
      ${controles}
    </li>`;
}

/**
 * Las partes que dependen de lo escrito y se pueden redibujar mientras se escribe, SIN reemplazar los campos
 * (si un campo se reemplaza mientras se tipea, el navegador no avisa cuando se termina de escribir).
 */
export function partesVivas({ gastos, hoy, disp, plan }) {
  const t = totalesAPagar(gastos, hoy);
  const resultado = resultadoDisponibilidad(disp, t.total);
  const rp = resumenPlan(plan, disp);
  const quedas = {};
  for (const [id, sel] of Object.entries(plan ?? {})) quedas[id] = textoQueda(sel, rp);

  const total = `
    <span>Total a pagar hoy (${formatoFecha(hoy)})</span>
    <strong>${formatoPesos(t.total)}</strong>
    <p class="detalle">Vencidos: ${formatoPesos(t.vencidos.saldo)} (${t.vencidos.cantidad}) · Vencen hoy: ${formatoPesos(t.hoy.saldo)} (${t.hoy.cantidad})</p>`;

  const rotulo = resultado.tipo === "faltante" ? "Faltante" : "Saldo";
  const resultadoHtml = `
    <div class="disp-suma"><span>Total disponible</span><strong>${formatoPesos(resultado.disponible)}</strong></div>
    <div class="disp-resultado ${resultado.tipo}" role="status">
      <span>${rotulo}</span><strong>${formatoPesos(resultado.monto)}</strong>
    </div>
    <p class="nota">${resultado.tipo === "faltante"
      ? "Lo disponible no alcanza para pagar todo lo vencido y lo de hoy."
      : "Lo disponible menos el total a pagar."}</p>`;

  const tabla = rp.cantidad
    ? `<table class="plan-fuentes" aria-label="Lo elegido por cada lugar">
        <tr><th>Lugar</th><th>Disponible</th><th>A pagar</th><th>Queda</th></tr>
        ${FUENTES.map((f) => {
          const x = rp.porFuente[f];
          return `<tr><td>${esc(etiquetaFuente(f))}</td><td>${formatoPesos(x.disponible)}</td><td>${formatoPesos(x.asignado)}</td><td class="${x.queda < 0 ? "rojo" : ""}">${formatoPesos(x.queda)}</td></tr>`;
        }).join("")}
      </table>`
    : "";

  // Lo que dice la barra de abajo: si un lugar se pasa se avisa cuál, aunque en total alcance.
  const estado = rp.faltan.length
    ? `<b class="rojo">⚠ ${rp.faltan.map((f) => `En ${esc(etiquetaFuente(f))} faltan ${formatoPesos(-rp.porFuente[f].queda)}`).join(" · ")}</b>`
    : `Queda disponible: ${formatoPesos(rp.queda)}`;
  const barra = rp.cantidad
    ? `<div class="plan-barra" role="region" aria-label="Resumen de lo elegido">
        <div class="totales"><span>Elegido para pagar</span><strong>${formatoPesos(rp.seleccionado)}</strong><span>${estado}</span></div>
        <button type="button" class="primario" data-accion="plan-registrar">Registrar ${rp.cantidad} ${rp.cantidad === 1 ? "pago" : "pagos"}</button>
      </div>`
    : "";

  return { total, resultado: resultadoHtml, tabla, barra, quedas, cantidad: rp.cantidad };
}

/**
 * @param gastos todos los gastos (los comunes y los meses de los recurrentes)
 * @param disp   { mp, mp_futuro, galicia, efectivo, actualizadoEn, por } o null
 * @param plan   { [idGasto]: { fuente, monto } }
 * @param escrito lo que se está escribiendo ahora en los campos ({ "disp:mp": "1.5", "plan:<id>": "…" })
 */
export function htmlDisponibilidad({ gastos, hoy, disp, plan, escrito = {} }) {
  const pendientes = gastosAPagar(gastos, hoy);
  const d = disponiblesDe(disp);
  const rp = resumenPlan(plan, disp);
  const vivas = partesVivas({ gastos, hoy, disp, plan });

  const campos = FUENTES.map((f) => {
    const valor = escrito[`disp:${f}`] ?? (d[f] ? conPuntos(d[f]) : "");
    return `
      <label>${esc(etiquetaFuente(f))}
        <span class="campo"><b>$</b><input data-disp="${f}" data-foco="disp:${f}" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(valor)}"></span>
      </label>`;
  }).join("");

  const planificador = pendientes.length
    ? `
    <section class="plan" aria-label="Qué pagar hoy">
      <h2>¿Qué pagás hoy?</h2>
      <p class="nota">Tildá los gastos que vas a pagar y elegí con qué. Ves cuánto te queda en cada lugar antes de registrar nada. “Sugerir” paga primero lo más atrasado, con la forma de pago de cada gasto, hasta donde alcance lo disponible.</p>
      <div class="plan-acciones">
        <button type="button" data-accion="plan-sugerir">Sugerir qué pagar</button>
        <button type="button" data-accion="plan-limpiar"${rp.cantidad ? "" : " disabled"}>Limpiar</button>
      </div>
      <div data-vivo="tabla">${vivas.tabla}</div>
      <ul class="plan-lista">${pendientes.map((g) => itemPlan(g, hoy, plan, rp, escrito)).join("")}</ul>
    </section>
    <div data-vivo="barra">${vivas.barra}</div>`
    : `<p class="vacio">No hay gastos vencidos ni que venzan hoy. No hay nada para pagar.</p>`;

  return `
    <div class="disp">
      <section class="disp-total" aria-label="Total a pagar" data-vivo="total">${vivas.total}</section>

      <section class="tarjeta disp-fondos" aria-label="Disponible">
        <h2>Disponible</h2>
        <p class="nota">Cargá cuánto hay en cada lugar. Lo ven todos los usuarios. ${textoCarga(disp, hoy)}</p>
        ${campos}
        <div data-vivo="resultado">${vivas.resultado}</div>
      </section>

      ${planificador}
    </div>`;
}

/** Cuadro de confirmación antes de registrar los pagos del plan. */
export function htmlConfirmarPagos({ pagos, disp, hoy }) {
  const total = pagos.reduce((suma, p) => suma + p.monto, 0);
  const porFuente = {};
  for (const p of pagos) porFuente[p.fuente] = (porFuente[p.fuente] ?? 0) + p.monto;
  const d = disponiblesDe(disp);
  return `
    <h2>Registrar ${pagos.length} ${pagos.length === 1 ? "pago" : "pagos"}</h2>
    <p class="nota">Se anotan con fecha de hoy (${formatoFecha(hoy)}). Un gasto que se paga completo pasa a “Pagado”; si pagás una parte, sigue pendiente por lo que falta.</p>
    <ul class="pagos-resumen">
      ${pagos.map((p) => `
        <li><span>${esc(p.gasto.descripcion)}<small>con ${esc(etiquetaFuente(p.fuente))}${p.despues.estado === "pagado" ? " · queda pagado" : ` · sigue pendiente por ${formatoPesos(saldoDe(p.despues))}`}</small></span><strong>${formatoPesos(p.monto)}</strong></li>`).join("")}
      <li><span><strong>Total</strong></span><strong>${formatoPesos(total)}</strong></li>
    </ul>
    <label class="check"><input type="checkbox" id="descontar" checked><span>Descontar lo pagado de lo disponible (${Object.keys(porFuente).map((f) => `${esc(etiquetaFuente(f))}: ${formatoPesos(d[f])} → ${formatoPesos(Math.max(0, d[f] - porFuente[f]))}`).join(" · ")})</span></label>
    <p class="error" id="error-pagos" role="alert"></p>
    <div class="acciones">
      <button type="button" data-accion="pagos-cancelar">Cancelar</button>
      <button type="button" class="primario" data-accion="pagos-confirmar">Confirmar y registrar</button>
    </div>`;
}
