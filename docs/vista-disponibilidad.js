// Pantalla "Disponibilidad y Pagos": arma el HTML a partir del estado (app.js dibuja y atiende los toques).
//
//  0. Plazo: se elige de 0 (solo hoy) a 30 días hacia adelante (por defecto 10) y se ven los pagos de ese plazo.
//  1. Total a pagar = saldo de los vencidos + los que vencen hoy ("al día") + los que vencen en los próximos días
//     ("por vencer", hasta el plazo elegido). Se muestran los tres grupos y el total.
//  2. Disponible en Mercado Pago, Mercado Pago Futuro, Galicia (lo cargan las personas; es compartido) y Efectivo (se calcula en la
//     solapa Efectivo: saldo inicial + ingresos - egresos - pagos en efectivo; acá solo se ve), su suma, y el saldo o faltante
//     contra el total a pagar.
//  3. Planificador: se tildan los gastos que se van a pagar, con qué fuente y cuánto; se ve cuánto queda en cada una y
//     se registran los pagos juntos.
import {
  DIAS_PLAZO_MAXIMO, FUENTES, disponiblesDe, etiquetaFuente, etiquetaForma, formatoFecha, formatoPesos, gastosAPagar, hoyISO,
  normalizarDias, numeroConComa, pagadoDe, resultadoDisponibilidad, resumenPlan, saldoDe, textoVencimiento, totalesAPagar,
} from "./logica.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** 1234567 -> "1.234.567"; 1500.5 -> "1.500,50" (sin el signo $, para los campos que se escriben). */
export const conPuntos = (n) => numeroConComa(n);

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

/** "Hoy" / "1 día" / "10 días" (lo que dice cada opción del plazo). */
export const textoPlazo = (n) => (n === 0 ? "Hoy" : n === 1 ? "1 día" : `${n} días`);

/** "Hoy", "mañana" o "los próximos 10 días (hasta el 15/12/2026)": cómo se nombra el plazo en los textos. */
function frasePlazo(dias, hasta) {
  if (dias === 0) return "hoy";
  return `${dias === 1 ? "mañana" : `los próximos ${dias} días`} (hasta el ${formatoFecha(hasta)})`;
}

/** El selector del plazo: ‹ [ 10 días ▾ ] › (el selector y los botones de un día; el plazo va de 0 a 30). */
function htmlPlazo(dias, hasta) {
  const opciones = Array.from({ length: DIAS_PLAZO_MAXIMO + 1 }, (_, n) =>
    `<option value="${n}"${n === dias ? " selected" : ""}>${textoPlazo(n)}</option>`).join("");
  return `
    <section class="tarjeta disp-plazo" aria-label="Plazo de los pagos a mostrar">
      <label for="plazo-dias">Pagos a mostrar</label>
      <div class="plazo-control">
        <button type="button" class="plazo-paso" data-plazo-paso="-1" data-foco="plazo-menos" aria-label="Un día menos"${dias <= 0 ? " disabled" : ""}>‹</button>
        <select id="plazo-dias" data-plazo data-foco="plazo">${opciones}</select>
        <button type="button" class="plazo-paso" data-plazo-paso="1" data-foco="plazo-mas" aria-label="Un día más"${dias >= DIAS_PLAZO_MAXIMO ? " disabled" : ""}>›</button>
      </div>
      <p class="nota">${dias === 0 ? "Solo lo vencido y lo que vence hoy." : `Lo vencido, lo que vence hoy y lo que vence en ${frasePlazo(dias, hasta)}.`} Elegí de 0 (hoy) a ${DIAS_PLAZO_MAXIMO} días.</p>
    </section>`;
}

/** Una de las tres cajas de abajo del total: Vencido / Al día / Por vencer. */
function cajaTotal(clase, rotulo, ayuda, grupo) {
  return `
    <div class="caja ${clase}">
      <span class="rotulo">${rotulo}</span>
      <strong>${formatoPesos(grupo.saldo)}</strong>
      <small>${grupo.cantidad} ${grupo.cantidad === 1 ? "gasto" : "gastos"} · ${ayuda}</small>
    </div>`;
}

function itemPlan(g, hoy, plan, rp, escrito) {
  const sel = plan[g.id];
  const vencido = g.fechaPago < hoy;
  const clase = vencido ? "vencido" : g.fechaPago === hoy ? "hoy" : "por-vencer";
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
          <input data-plan-monto="${id}" data-foco="plan-monto:${id}" inputmode="decimal" autocomplete="off" value="${esc(textoMonto)}">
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
    <li class="plan-item ${clase}${sel ? " elegido" : ""}">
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
export function partesVivas({ gastos, hoy, disp, plan, dias = 0 }) {
  const plazo = normalizarDias(dias);
  const t = totalesAPagar(gastos, hoy, plazo);
  const resultado = resultadoDisponibilidad(disp, t.total);
  const rp = resumenPlan(plan, disp);
  const quedas = {};
  for (const [id, sel] of Object.entries(plan ?? {})) quedas[id] = textoQueda(sel, rp);

  // Total a pagar = Vencido + Al día + Por vencer (los tres grupos suman exactamente el total).
  const rotuloTotal = plazo === 0
    ? `Total a pagar hoy (${formatoFecha(hoy)})`
    : `Total a pagar hasta el ${formatoFecha(t.hasta)} (${textoPlazo(plazo)})`;
  const total = `
    <span>${rotuloTotal}</span>
    <strong>${formatoPesos(t.total)}</strong>
    <p class="detalle">${t.cantidad} ${t.cantidad === 1 ? "gasto" : "gastos"} por pagar</p>
    <div class="cajas-total">
      ${cajaTotal("vencido", "Total vencido", "ya pasó su fecha", t.vencidos)}
      ${cajaTotal("al-dia", "Total al día", `vencen hoy (${formatoFecha(hoy)})`, t.hoy)}
      ${cajaTotal("por-vencer", "Total por vencer", plazo === 0 ? "sin plazo: elegí más días" : `hasta el ${formatoFecha(t.hasta)}`, t.porVencer)}
    </div>`;

  const rotulo = resultado.tipo === "faltante" ? "Faltante" : "Saldo";
  const queAlcanza = plazo === 0 ? "todo lo vencido y lo de hoy" : `todo lo vencido, lo de hoy y lo que vence ${frasePlazo(plazo, t.hasta).replace(/^los próximos/, "en los próximos")}`;
  const resultadoHtml = `
    <div class="disp-suma"><span>Total disponible</span><strong>${formatoPesos(resultado.disponible)}</strong></div>
    <div class="disp-resultado ${resultado.tipo}" role="status">
      <span>${rotulo}</span><strong>${formatoPesos(resultado.monto)}</strong>
    </div>
    <p class="nota">${resultado.tipo === "faltante"
      ? `Lo disponible no alcanza para pagar ${queAlcanza}.`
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

/** El Efectivo en "Disponible": no se escribe acá, es el saldo de la solapa Efectivo (con un botón para ir a verlo). */
function htmlEfectivoDisponible(efectivo) {
  const saldo = efectivo?.saldo ?? 0;
  const listo = efectivo?.listo !== false;
  return `
      <div class="disp-efectivo">
        <span>${esc(etiquetaFuente("efectivo"))}<small>según la solapa Efectivo${saldo < 0 && listo ? ": se pagó más de lo cargado (acá cuenta como $ 0)" : ""}</small></span>
        <span class="valor${saldo < 0 ? " rojo" : ""}" id="disp-efectivo-valor">${listo ? formatoPesos(saldo) : "…"}</span>
        <button type="button" data-ir="efectivo">Ver</button>
      </div>`;
}

/**
 * @param gastos todos los gastos (los comunes y los meses de los recurrentes)
 * @param disp   { mp, mp_futuro, galicia, efectivo, actualizadoEn, por } o null (`efectivo` ya es el saldo de la solapa Efectivo)
 * @param efectivo { saldo, listo }: el saldo de la solapa Efectivo tal cual (puede ser negativo) y si ya se leyó
 * @param plan   { [idGasto]: { fuente, monto } }
 * @param escrito lo que se está escribiendo ahora en los campos ({ "disp:mp": "1.5", "plan:<id>": "…" })
 */
export function htmlDisponibilidad({ gastos, hoy, disp, plan, escrito = {}, dias = 0, efectivo = null }) {
  const plazo = normalizarDias(dias);
  const pendientes = gastosAPagar(gastos, hoy, plazo);
  const hasta = totalesAPagar([], hoy, plazo).hasta;
  const d = disponiblesDe(disp);
  const rp = resumenPlan(plan, disp);
  const vivas = partesVivas({ gastos, hoy, disp, plan, dias: plazo });

  const campos = FUENTES.filter((f) => f !== "efectivo").map((f) => {
    const valor = escrito[`disp:${f}`] ?? (d[f] ? conPuntos(d[f]) : "");
    return `
      <label>${esc(etiquetaFuente(f))}
        <span class="campo"><b>$</b><input data-disp="${f}" data-foco="disp:${f}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(valor)}"></span>
      </label>`;
  }).join("");

  // La lista, en tres grupos (los mismos de los totales): vencidos, vencen hoy y por vencer.
  const grupos = [
    { titulo: "Vencidos", lista: pendientes.filter((g) => g.fechaPago < hoy) },
    { titulo: "Vencen hoy", lista: pendientes.filter((g) => g.fechaPago === hoy) },
    { titulo: "Por vencer", lista: pendientes.filter((g) => g.fechaPago > hoy) },
  ].filter((x) => x.lista.length);

  const planificador = pendientes.length
    ? `
    <section class="plan" aria-label="Qué pagar${plazo === 0 ? " hoy" : ""}">
      <h2>${plazo === 0 ? "¿Qué pagás hoy?" : `¿Qué pagás? (hasta el ${formatoFecha(hasta)})`}</h2>
      <p class="nota">Tildá los gastos que vas a pagar y elegí con qué. Ves cuánto te queda en cada lugar antes de registrar nada. “Sugerir” paga primero lo más atrasado, con la forma de pago de cada gasto, hasta donde alcance lo disponible. Los pagos se anotan con fecha de hoy, también los de gastos que todavía no vencieron.</p>
      <div class="plan-acciones">
        <button type="button" data-accion="plan-sugerir">Sugerir qué pagar</button>
        <button type="button" data-accion="plan-limpiar"${rp.cantidad ? "" : " disabled"}>Limpiar</button>
      </div>
      <div data-vivo="tabla">${vivas.tabla}</div>
      ${grupos.map((x) => `
      <h3 class="plan-grupo">${x.titulo} (${x.lista.length})</h3>
      <ul class="plan-lista">${x.lista.map((g) => itemPlan(g, hoy, plan, rp, escrito)).join("")}</ul>`).join("")}
    </section>
    <div data-vivo="barra">${vivas.barra}</div>`
    : `<p class="vacio">${plazo === 0
      ? "No hay gastos vencidos ni que venzan hoy. No hay nada para pagar."
      : `No hay gastos vencidos ni que venzan ${frasePlazo(plazo, hasta).replace(/^los próximos/, "en los próximos")}. No hay nada para pagar.`}</p>`;

  return `
    <div class="disp">
      ${htmlPlazo(plazo, hasta)}
      <section class="disp-total" aria-label="Total a pagar" data-vivo="total">${vivas.total}</section>

      <section class="tarjeta disp-fondos" aria-label="Disponible">
        <h2>Disponible</h2>
        <p class="nota">Cargá cuánto hay en Mercado Pago, Mercado Pago Futuro y Galicia. Lo ven todos los usuarios. ${textoCarga(disp, hoy)} El efectivo no se carga acá: se lleva en la solapa Efectivo y se descuenta solo cuando se paga en efectivo.</p>
        ${campos}
        ${htmlEfectivoDisponible(efectivo ?? { saldo: d.efectivo, listo: true })}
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
  const manuales = Object.keys(porFuente).filter((f) => f !== "efectivo"); // el efectivo baja solo: sale de los pagos que se registran
  return `
    <h2>Registrar ${pagos.length} ${pagos.length === 1 ? "pago" : "pagos"}</h2>
    <p class="nota">Se anotan con fecha de hoy (${formatoFecha(hoy)}). Un gasto que se paga completo pasa a “Pagado”; si pagás una parte, sigue pendiente por lo que falta.</p>
    <ul class="pagos-resumen">
      ${pagos.map((p) => `
        <li><span>${esc(p.gasto.descripcion)}<small>con ${esc(etiquetaFuente(p.fuente))}${p.despues.estado === "pagado" ? " · queda pagado" : ` · sigue pendiente por ${formatoPesos(saldoDe(p.despues))}`}</small></span><strong>${formatoPesos(p.monto)}</strong></li>`).join("")}
      <li><span><strong>Total</strong></span><strong>${formatoPesos(total)}</strong></li>
    </ul>
    ${manuales.length
      ? `<label class="check"><input type="checkbox" id="descontar" checked><span>Descontar lo pagado de lo disponible (${manuales.map((f) => `${esc(etiquetaFuente(f))}: ${formatoPesos(d[f])} → ${formatoPesos(Math.max(0, d[f] - porFuente[f]))}`).join(" · ")})</span></label>`
      : ""}
    ${porFuente.efectivo
      ? `<p class="nota">Lo que se paga con Efectivo (${formatoPesos(porFuente.efectivo)}) baja solo el efectivo disponible: Efectivo ${formatoPesos(d.efectivo)} → ${formatoPesos(Math.max(0, d.efectivo - porFuente.efectivo))}.</p>`
      : ""}
    <p class="error" id="error-pagos" role="alert"></p>
    <div class="acciones">
      <button type="button" data-accion="pagos-cancelar">Cancelar</button>
      <button type="button" class="primario" data-accion="pagos-confirmar">Confirmar y registrar</button>
    </div>`;
}
