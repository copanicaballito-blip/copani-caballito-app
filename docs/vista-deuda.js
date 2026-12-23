// Solapa "Deuda Copani": arma el HTML a partir del estado (app.js dibuja y atiende los toques). Sin DOM: se prueba en Node.
//
//  1. Arriba, grande, la DEUDA con Copani (la cargada menos las bajas de la deuda posteriores) y sus botones
//     "Cargar deuda" y "Extraer reporte" (PDF).
//  2. "Cargar remito" y "Cargar pago". Un pago (o una devolución de mercadería) se imputa a los remitos o a la deuda: a los remitos
//     se reparte del más antiguo al más reciente y lo que sobra (cuando ya no queda ninguno pendiente) baja la deuda congelada;
//     a la deuda, todo el monto la baja y los remitos quedan como están. Cada remito también aparece en Gastos, con vencimiento
//     a los 7 días y estado "A pagar". Un pago se puede editar y eliminar desde "Detalle de pagos".
//  3. "Bajas de la deuda": lo que bajó la deuda congelada (pagos y devoluciones imputados a la deuda, y lo que sobró de un pago), aparte
//     de los remitos: ningún remito lo muestra ni cambia por eso.
//  4. Detalle de remitos (Pagado en verde / Pendiente en naranja), con buscador, y los totales al pie.
import {
  bajasDeLaDeuda, COMO_SE_PAGO, DESTINOS_PAGO_DEUDA, ETIQUETAS, ETIQUETAS_COMO_SE_PAGO, ETIQUETAS_DESTINO_PAGO, ETIQUETAS_TIPO_PAGO, TIPOS_PAGO_DEUDA, claveDePagoRemito, coincideRemito, contarRemitos, estadoDeRemito, filtrarRemitos, esMonto, etiquetaComoSePago, formatoFecha, formatoPesosCentavos,
  DIAS_VENCIMIENTO_REMITO, diasHasta, numeroConComa, parseMonto, repartirPago, resumenDeuda, resumenRemitos, sumarDias, textoVencimiento,
} from "./logica.js";

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const $ = formatoPesosCentavos;

/** "Cargada al 14/11/2026: $ 37.912.714,47" (o el pedido de cargarla). */
function textoCarga(deuda) {
  return deuda
    ? `Cargada al ${formatoFecha(deuda.fecha)}: ${$(deuda.monto)}`
    : "Todavía no cargaste la deuda. Tocá “Cargar deuda”.";
}

/** La parte de arriba: deuda, excedentes y saldo de remitos, con los botones. */
function htmlCabecera(deuda, detalles) {
  const d = resumenDeuda(deuda, detalles);
  const r = resumenRemitos(detalles);
  const aFavor = d.actual !== null && d.actual <= 0;
  return `
    <section class="deuda-hero" aria-label="Deuda con Copani">
      <span class="deuda-rotulo">Deuda con Copani</span>
      <strong class="deuda-monto${aFavor ? " favor" : ""}" id="deuda-actual">${d.actual === null ? "—" : $(d.actual)}</strong>
      <small>${esc(textoCarga(deuda))}</small>
      <div class="deuda-botones">
        <button type="button" data-deuda="reporte">Extraer reporte</button>
        <button type="button" class="primario" data-deuda="cargar-deuda">Cargar deuda</button>
      </div>
      <div class="deuda-botones">
        <button type="button" class="whatsapp" data-deuda="enviar-reporte">Enviar a Contacto Copani</button>
      </div>
    </section>
    <section class="resumen dos" aria-label="Resumen de remitos">
      <div class="dato"><span>Bajas de la deuda</span><strong class="${d.excedentes > 0 ? "verde" : ""}">${$(d.excedentes)}</strong><small>Devoluciones y pagos aplicados a la deuda</small></div>
      <div class="dato${r.saldo > 0 ? " naranja" : ""}"><span>Saldo pendiente remitos</span><strong>${$(r.saldo)}</strong><small>${r.conSaldo} ${r.conSaldo === 1 ? "remito" : "remitos"} con saldo</small></div>
    </section>
    <div class="deuda-acciones">
      <button type="button" class="primario" data-deuda="cargar-remito">+ Cargar remito</button>
      <button type="button" data-deuda="cargar-pago">Cargar pago</button>
    </div>
    <div class="deuda-acciones">
      <button type="button" data-deuda="detalle-pagos">Detalle de pagos</button>
    </div>`;
}

/** Cuántos pagos se ven en el detalle de un remito: los que se aplicaron a él (lo que bajó la deuda no es del remito). */
export function pagosVisiblesDeRemito(d) {
  return d.pagos.filter((p) => p.aplicado > 0);
}

/**
 * Los pagos de un remito (se ven al tocar "Detalle"), cada uno con su forma y nota y por lo que se aplicó AL REMITO. Lo que bajó la deuda
 * congelada no se muestra acá: figura en "Bajas de la deuda" (si un pago hizo las dos cosas, una línea lo aclara).
 */
function htmlPagosDeRemito(d) {
  const filas = [];
  if (d.manual > 0) {
    filas.push(`<li><span>Marcado como pagado<small>Sin pagos cargados (se marcó “Pagado” en Gastos)</small></span><strong>${$(d.manual)}</strong><span></span></li>`);
  }
  for (const p of pagosVisiblesDeRemito(d)) {
    const devolucion = p.tipo === "devolucion";
    const partes = [devolucion ? ETIQUETAS_TIPO_PAGO.devolucion : etiquetaComoSePago(p.forma), p.nota].filter(Boolean).map(esc).join(" · ");
    const sobra = p.excedente > 0 ? `<small>Además, ${$(p.excedente)} de este pago bajaron la deuda (ver “Bajas de la deuda”).</small>` : "";
    const que = devolucion ? "la devolución" : "el pago";
    filas.push(`
      <li><span>${formatoFecha(p.fecha)}${partes ? `<small>${partes}</small>` : ""}${sobra}</span><strong>${$(p.aplicado)}</strong>
      <span class="pago-botones">${p.manual ? "" : `<button type="button" data-deuda="editar-pago" data-clave="${esc(claveDePagoRemito(p))}" aria-label="Editar ${que} del ${formatoFecha(p.fecha)} (todas sus partes)">Editar</button>`}<button type="button" data-deuda="quitar-pago" data-rid="${esc(d.id)}" data-indice="${p.indice}" aria-label="Quitar ${que} del ${formatoFecha(p.fecha)} del remito ${esc(d.nro)}">Quitar</button></span></li>`);
  }
  return filas.length
    ? `<ul class="pagos remito-pagos">${filas.join("")}</ul>`
    : `<p class="nota">Todavía no tiene pagos cargados.</p>`;
}

/** Un remito: número, fechas, estado (Pagado verde / A pagar naranja / Vencido rojo), cifras y botones. */
export function htmlRemito(d, { abierto = false, hoy } = {}) {
  const estado = hoy ? estadoDeRemito(d, hoy) : d.estado === "pagado" ? "pagado" : "a_pagar";
  const rel = estado === "pagado" || !hoy ? "" : textoVencimiento(d.gasto, hoy);
  const cantidad = pagosVisiblesDeRemito(d).length + (d.manual > 0 ? 1 : 0);
  return `
    <li class="remito estado-${estado}" data-remito="${esc(d.id)}">
      <div class="fila"><span class="desc">Remito ${esc(d.nro)}</span><span class="badge estado-${estado}">${ETIQUETAS[estado]}</span></div>
      <div class="fecha">${formatoFecha(d.fecha)} · vence ${formatoFecha(d.vence)}${rel ? ` · <b${estado === "vencido" ? ' class="rojo"' : ""}>${esc(rel)}</b>` : ""}</div>
      <dl class="cifras">
        <div><dt>Importe</dt><dd>${$(d.importe)}</dd></div>
        <div><dt>Pago</dt><dd>${$(d.pago)}</dd></div>
        <div><dt>Saldo pendiente</dt><dd class="${d.saldo > 0 ? "naranja" : ""}">${d.saldo > 0 ? $(d.saldo) : "—"}</dd></div>
      </dl>
      <div class="remito-botones">
        <button type="button" class="primario" data-deuda="pago-remito" data-rid="${esc(d.id)}">+ Pago</button>
        <button type="button" data-deuda="detalle" data-rid="${esc(d.id)}" aria-expanded="${abierto}">Detalle (${cantidad})</button>
        <button type="button" data-deuda="editar-remito" data-rid="${esc(d.id)}" aria-label="Editar el remito ${esc(d.nro)}">Editar</button>
        <button type="button" class="peligro" data-deuda="eliminar-remito" data-rid="${esc(d.id)}" aria-label="Eliminar el remito ${esc(d.nro)}">Eliminar</button>
      </div>
      ${abierto ? htmlPagosDeRemito(d) : ""}
    </li>`;
}

/**
 * "Bajas de la deuda congelada": una línea por pago o devolución que bajó la deuda (devoluciones y pagos imputados a la deuda, y lo que sobró
 * de un pago después de saldar los remitos), con Editar y Eliminar. Va aparte de los remitos: no cambian el saldo ni el estado de ninguno.
 * `bajas` es lo que devuelve bajasDeLaDeuda. Sin bajas no se muestra nada.
 */
export function htmlBajasDeuda(bajas) {
  if (!bajas.length) return "";
  const filas = bajas.map((b) => {
    const devolucion = b.tipo === "devolucion";
    const que = devolucion ? "la devolución" : "el pago";
    const partes = [devolucion ? ETIQUETAS_TIPO_PAGO.devolucion : etiquetaComoSePago(b.forma), b.nota].filter(Boolean).map(esc).join(" · ");
    const avisos = [
      b.soloDeuda ? "" : `<small>Parte de un pago de ${$(b.total)}: el resto cubrió remitos.</small>`,
      b.cuenta ? "" : `<small>Es anterior a la fecha de la deuda cargada: ya estaba incluida en ese monto y no se descuenta.</small>`,
    ].join("");
    return `
      <li class="${devolucion ? "devolucion" : ""}"><span>${formatoFecha(b.fecha)}${partes ? `<small>${partes}</small>` : ""}${avisos}</span><strong class="verde">− ${$(b.monto)}</strong>
      <span class="pago-botones"><button type="button" data-deuda="editar-pago" data-clave="${esc(b.clave)}" aria-label="Editar ${que} del ${formatoFecha(b.fecha)}">Editar</button><button type="button" class="peligro" data-deuda="eliminar-pago" data-clave="${esc(b.clave)}" aria-label="Eliminar ${que} del ${formatoFecha(b.fecha)}">Eliminar</button></span></li>`;
  });
  return `
    <section class="bajas" aria-label="Bajas de la deuda congelada">
      <h2 class="deuda-titulo">Bajas de la deuda congelada</h2>
      <p class="nota">Devoluciones y pagos aplicados a la deuda. No cambian ningún remito.</p>
      <ul class="pagos bajas-lista">${filas.join("")}</ul>
    </section>`;
}

const TEXTO_FILTRO = { pendientes: "pendientes de pago", a_pagar: "por vencer", vencido: "vencidos", pagado: "pagados", todos: "" };

/** Los botones de filtro (con cuántos remitos tiene cada uno). */
export function htmlFiltrosRemitos(detalles, filtro, hoy) {
  const cuenta = contarRemitos(detalles, hoy);
  const botones = [["pendientes", "Pendientes"], ["a_pagar", "A pagar"], ["vencido", "Vencidos"], ["pagado", "Pagados"], ["todos", "Todos"]];
  return `<nav class="filtros" aria-label="Filtrar remitos">${botones
    .map(([clave, texto]) => `<button type="button" data-filtro-remito="${clave}" aria-pressed="${filtro === clave}">${texto} (${cuenta[clave]})</button>`)
    .join("")}</nav>`;
}

/**
 * La lista de remitos (el más nuevo arriba), según el filtro de los botones y lo escrito en el buscador (las dos cosas juntas),
 * y el cartel de "no hay nada" que corresponda.
 */
export function htmlListaRemitos(detalles, { busqueda = "", abiertos = new Set(), hoy, filtro = "todos" } = {}) {
  if (!detalles.length) return `<p class="vacio">Todavía no hay remitos. Tocá “+ Cargar remito” cuando llegue un pedido.</p>`;
  const buscados = [...detalles].reverse().filter((d) => coincideRemito(d, busqueda));
  const visibles = hoy ? filtrarRemitos(buscados, filtro, hoy) : buscados;
  if (visibles.length) return `<ul class="lista remitos">${visibles.map((d) => htmlRemito(d, { abierto: abiertos.has(d.id), hoy })).join("")}</ul>`;
  if (String(busqueda).trim()) {
    const enOtros = buscados.length;
    return `<p class="vacio">No hay remitos que coincidan con la búsqueda${filtro === "todos" ? "" : ` entre los ${TEXTO_FILTRO[filtro]}`}.${
      filtro !== "todos" && enOtros ? `<br><button type="button" class="enlace" data-filtro-remito="todos">Buscar en Todos (${enOtros})</button>` : ""}</p>`;
  }
  const sin = { pendientes: "No hay remitos pendientes de pago.", a_pagar: "No hay remitos por vencer.", vencido: "No hay remitos vencidos.", pagado: "Todavía no hay remitos pagados." };
  return `<p class="vacio">${sin[filtro] ?? ""}${filtro !== "todos" ? `<br><button type="button" class="enlace" data-filtro-remito="todos">Ver todos (${detalles.length})</button>` : ""}</p>`;
}

/** Los totales de todos los remitos (no cambian con el buscador). */
export function htmlTotalesRemitos(detalles, { ocultos = 0 } = {}) {
  const r = resumenRemitos(detalles);
  return `
    <div class="deuda-totales" aria-label="Totales de remitos">
      <strong>${r.cantidad} ${r.cantidad === 1 ? "remito" : "remitos"}</strong>
      ${ocultos > 0 ? `<small class="nota">Incluye también ${ocultos === 1 ? "el remito que no se ve" : `los ${ocultos} remitos que no se ven`} con este filtro.</small>` : ""}
      <div><span>Importe</span><b>${$(r.importe)}</b></div>
      <div><span>Pagado</span><b>${$(r.pago)}</b></div>
      <div><span>Saldo</span><b class="${r.saldo > 0 ? "naranja" : ""}">${$(r.saldo)}</b></div>
    </div>`;
}

/**
 * La solapa entera. `busqueda` y `abiertos` (ids de remitos con el detalle desplegado) los guarda app.js.
 * La lista y los totales van en `data-vivo` para poder redibujarlos mientras se escribe sin tocar el buscador.
 */
export function htmlDeuda({ deuda, detalles, busqueda = "", abiertos = new Set(), hoy, filtro = "pendientes" }) {
  const visibles = hoy ? filtrarRemitos(detalles, filtro, hoy).length : detalles.length;
  return `
    <div class="deuda">
      ${htmlCabecera(deuda, detalles)}
      ${htmlBajasDeuda(bajasDeLaDeuda(detalles, deuda))}
      <h2 class="deuda-titulo">Detalle de remitos</h2>
      ${hoy ? htmlFiltrosRemitos(detalles, filtro, hoy) : ""}
      <input id="buscar-remito" type="search" placeholder="Buscar por número, fecha o importe…" autocomplete="off" enterkeyhint="search" aria-label="Buscar remitos" value="${esc(busqueda)}">
      <div data-vivo="remitos">${htmlListaRemitos(detalles, { busqueda, abiertos, hoy, filtro })}</div>
      <div data-vivo="totales-remitos">${detalles.length ? htmlTotalesRemitos(detalles, { ocultos: detalles.length - visibles }) : ""}</div>
    </div>`;
}

// ---- Formularios (se muestran en el cuadro #dlg-deuda) ---------------------------------------

/** Lo que se lee de un monto escrito, para mostrarlo ya formateado y evitar errores de coma/punto. */
export function textoVistaMonto(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return "";
  const valor = parseMonto(t);
  return valor === null ? "No se entiende el monto: usá solo números, con coma para los centavos." : `Se carga como ${$(valor)}`;
}

const campoMonto = (nombre, valor, rotulo, placeholder) => `
  <label>${rotulo}
    <input name="${nombre}" inputmode="decimal" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(valor)}" data-vista="${nombre}" required>
  </label>
  <p class="nota vista-monto" data-vista-de="${nombre}" aria-live="polite">${esc(textoVistaMonto(valor))}</p>`;

/** "Cargar deuda": el monto total (editable, con la deuda actual) y la fecha a la que corresponde. */
export function htmlFormDeuda({ deuda, hoy }) {
  return `
    <form id="form-deuda" novalidate>
      <h2>Cargar deuda</h2>
      <p class="nota">Reemplaza el monto de la deuda con Copani. Cargala tal como figura en el último resumen que te pasaron: los pagos de más (excedentes) hechos desde esa fecha en adelante se descuentan solos.</p>
      ${campoMonto("monto", deuda ? numeroConComa(deuda.monto, { siempreDecimales: true }) : "", "Monto total de la deuda ($)", "Ej. 37.912.714,47")}
      <label>Fecha de la deuda
        <input name="fecha" type="date" value="${esc(deuda?.fecha ?? hoy)}" required>
      </label>
      <p class="error" id="error-deuda" role="alert"></p>
      <div class="acciones">
        <button type="button" data-deuda="cancelar">Cancelar</button>
        <button class="primario">Guardar deuda</button>
      </div>
    </form>`;
}

/** Lo que dice debajo del vencimiento: el plazo en días desde la fecha del remito (7 es el habitual). */
export function textoPlazoRemito(fecha, vence) {
  if (!fecha || !vence) return "";
  const n = diasHasta(vence, fecha);
  if (n < 0) return "El vencimiento no puede ser anterior a la fecha del remito.";
  const dias = n === 1 ? "1 día" : `${n} días`;
  return n === DIAS_VENCIMIENTO_REMITO
    ? `Plazo: ${dias} desde la fecha del remito (el habitual).`
    : `Plazo: ${dias} desde la fecha del remito (acuerdo distinto del habitual de ${DIAS_VENCIMIENTO_REMITO}).`;
}

/** "Cargar remito" (o "Editar remito" si viene `detalle`): Nro., fecha, vencimiento (por defecto 7 días después, editable) e importe. */
export function htmlFormRemito({ detalle = null, hoy }) {
  const fecha = detalle?.fecha ?? hoy;
  const vence = detalle?.vence ?? sumarDias(fecha, DIAS_VENCIMIENTO_REMITO);
  const propio = vence !== sumarDias(fecha, DIAS_VENCIMIENTO_REMITO); // un vencimiento ya acordado a mano no se pisa al cambiar la fecha
  return `
    <form id="form-remito" novalidate data-rid="${esc(detalle?.id ?? "")}">
      <h2>${detalle ? `Editar remito ${esc(detalle.nro)}` : "Cargar remito"}</h2>
      <label>Nro. de remito
        <input name="nro" maxlength="20" autocomplete="off" placeholder="Ej. 189 (vacío = N/A)" value="${esc(detalle?.nro === "N/A" ? "" : detalle?.nro ?? "")}">
      </label>
      <label>Fecha del remito
        <input name="fecha" type="date" value="${esc(fecha)}" required>
      </label>
      <label>Vencimiento
        <input name="vence" type="date" value="${esc(vence)}" data-propio="${propio ? "1" : "0"}" required>
      </label>
      <p class="nota" id="vista-vence" aria-live="polite">${esc(textoPlazoRemito(fecha, vence))}</p>
      <button type="button" class="enlace" data-deuda="vence-habitual"${propio ? "" : " hidden"}>Volver a ${DIAS_VENCIMIENTO_REMITO} días después de la fecha del remito</button>
      ${campoMonto("importe", detalle ? numeroConComa(detalle.importe, { siempreDecimales: true }) : "", "Importe ($)", "Ej. 98.640,00")}
      <p class="nota">${detalle
        ? "Si cambiás la fecha del remito, el vencimiento se mueve con ella (salvo que lo hayas fijado a mano). Los pagos cargados no se tocan."
        : `Se agrega también a Gastos, con el vencimiento que elijas (por defecto ${DIAS_VENCIMIENTO_REMITO} días después de la fecha del remito) y estado “A pagar”.`}</p>
      <p class="error" id="error-remito" role="alert"></p>
      <div class="acciones">
        <button type="button" data-deuda="cancelar">Cancelar</button>
        <button class="primario">${detalle ? "Guardar cambios" : "Cargar remito"}</button>
      </div>
    </form>`;
}

/**
 * Cómo se aplica un pago o una devolución (HTML; se muestra debajo del monto mientras se escribe). Imputado a los remitos: cada remito que
 * se cubre, lo que le queda y, al final, lo que sobra y baja la deuda congelada. Imputado a la deuda: todo el monto baja la deuda y los
 * remitos no cambian.
 */
export function htmlVistaPago(detalles, monto, empezarPor = null, { tipo = "pago", destino = "remitos" } = {}) {
  const palabra = tipo === "devolucion" ? "La devolución" : "El pago";
  if (!esMonto(monto) || monto <= 0) {
    return `<p class="nota">Escribí el monto para ver ${destino === "deuda" ? "cómo baja la deuda" : "cómo se reparte entre los remitos"}.</p>`;
  }
  const r = repartirPago(detalles, { monto, fecha: "2000-01-01", tipo, destino }, empezarPor); // la fecha no importa para la vista previa
  if (!r.partes.length) return `<p class="nota">No hay ningún remito al que aplicar el pago.</p>`;
  if (destino === "deuda") {
    return `<p class="nota">${palabra} se imputa a la deuda congelada:</p><ul class="reparto"><li class="verde"><span>Deuda congelada</span><b>− ${$(monto)}</b><small>Los remitos quedan como están.</small></li></ul>`;
  }
  const lineas = r.partes
    .filter((p) => p.aplicado > 0)
    .map((p) => `<li><span>Remito ${esc(p.nro)}</span><b>${$(p.aplicado)}</b><small>${p.saldo > 0 ? `le quedan ${$(p.saldo)} de saldo` : "queda pagado"}</small></li>`);
  if (r.excedente > 0) {
    const motivo = r.aplicado > 0 ? "lo que sobra después de saldar los remitos" : "no hay remitos pendientes: todo baja la deuda";
    lineas.push(`<li class="verde"><span>Deuda congelada</span><b>− ${$(r.excedente)}</b><small>${motivo}</small></li>`);
  }
  return `<p class="nota">${palabra} se reparte así:</p><ul class="reparto">${lineas.join("")}</ul>`;
}

/** El texto del botón de guardar del formulario de pago, según lo que se esté cargando. */
export function textoBotonPago({ tipo = "pago", editando = false } = {}) {
  if (editando) return "Guardar cambios";
  return tipo === "devolucion" ? "Registrar devolución" : "Registrar pago";
}

/** El aviso que se muestra al guardar un pago o una devolución nuevos. `r` es lo que devolvió repartirPago. */
export function textoPagoCargado({ monto, tipo = "pago", destino = "remitos" }, r) {
  const devolucion = tipo === "devolucion";
  const que = devolucion ? "Devolución" : "Pago";
  if (destino === "deuda") return `${que} de ${$(monto)} imputad${devolucion ? "a" : "o"} a la deuda congelada: los remitos quedan como estaban.`;
  const nros = r.partes.map((p) => p.nro);
  const cuales = nros.length > 1 ? `a los remitos ${nros.slice(0, -1).join(", ")} y ${nros.at(-1)}` : `al remito ${nros[0]}`;
  const sobra = r.excedente > 0 ? ` Sobraron ${$(r.excedente)}: se descuentan de la deuda.` : "";
  return `${que} de ${$(monto)} cargad${devolucion ? "a" : "o"} ${cuales}.${sobra}`;
}

const opcionesDe = (claves, etiquetas, elegida) =>
  claves.map((k) => `<option value="${k}"${k === elegida ? " selected" : ""}>${esc(etiquetas[k])}</option>`).join("");

/**
 * "Cargar pago" (o "Editar pago" si viene `pago`, lo que devuelve pagoDeRemitos): se elige si es un PAGO o una DEVOLUCIÓN DE MERCADERÍA y a qué
 * se imputa: a los REMITOS pendientes (se reparte solo, del más antiguo al más reciente; con "Empezar por" se puede arrancar por otro) o a la
 * DEUDA congelada (los remitos quedan como están). Después fecha, monto, cómo se pagó (solo si es un pago) y una nota. `detalles` son los remitos;
 * al editar, los remitos SIN ese pago (remitosSinPago), que es sobre lo que se vuelve a repartir.
 */
export function htmlFormPago({ detalles, idSel = null, hoy, pago = null }) {
  const tipo = pago?.tipo ?? "pago";
  const destino = pago?.destino ?? "remitos";
  const opciones = [...detalles].reverse()
    .filter((d) => d.saldo > 0 || d.id === idSel)
    .map((d) => `
      <option value="${esc(d.id)}"${d.id === idSel ? " selected" : ""}>${esc(`Remito ${d.nro} · ${formatoFecha(d.fecha).slice(0, 5)} · ${d.saldo > 0 ? `saldo ${$(d.saldo)}` : "pagado"}`)}</option>`).join("");
  const montoTexto = pago ? numeroConComa(pago.monto, { siempreDecimales: true }) : "";
  return `
    <form id="form-pago-remito" novalidate data-clave="${esc(pago?.clave ?? "")}" data-pago-id="${esc(pago?.pagoId ?? "")}">
      <h2>${pago ? (tipo === "devolucion" ? "Editar devolución" : "Editar pago") : "Cargar pago o devolución"}</h2>
      <p class="nota">${pago
        ? `Al guardar, se vuelve a repartir con estos datos (los remitos que tocaba antes quedan como estaban). ${pago.juntados ? "Este pago se ve junto con otros de la misma fecha, forma de pago y nota (cargados antes de la 1.6.1): se editan juntos. " : ""}`
        : ""}A los remitos: cubre cada remito completo, empezando por el más antiguo, y lo que sobra baja la deuda congelada. A la deuda: los remitos quedan como están y todo el monto baja la deuda.</p>
      <label>Tipo
        <select name="tipo">${opcionesDe(TIPOS_PAGO_DEUDA, ETIQUETAS_TIPO_PAGO, tipo)}</select>
      </label>
      <label>Se imputa
        <select name="destino">${opcionesDe(DESTINOS_PAGO_DEUDA, ETIQUETAS_DESTINO_PAGO, destino)}</select>
      </label>
      <label>Fecha
        <input name="fecha" type="date" value="${esc(pago?.fecha ?? hoy)}" required>
      </label>
      ${campoMonto("monto", montoTexto, "Monto ($)", "Ej. 98.640,00")}
      <div id="vista-pago" class="vista-pago" aria-live="polite">${htmlVistaPago(detalles, pago?.monto ?? null, idSel, { tipo, destino })}</div>
      <label id="campo-empezar"${destino === "deuda" ? " hidden" : ""}>Empezar por
        <select name="empezar"><option value="">Automático: el más antiguo</option>${opciones}</select>
      </label>
      <label id="campo-forma"${tipo === "devolucion" ? " hidden" : ""}>Cómo se pagó
        <select name="forma"><option value="">Sin definir</option>${COMO_SE_PAGO.map((k) => `<option value="${k}"${k === pago?.forma ? " selected" : ""}>${esc(ETIQUETAS_COMO_SE_PAGO[k])}</option>`).join("")}</select>
      </label>
      <label>Nota (opcional)
        <input name="nota" maxlength="120" autocomplete="off" placeholder="Ej. Informado a Carolina 15/11" value="${esc(pago?.nota ?? "")}">
      </label>
      <p class="error" id="error-pago-remito" role="alert"></p>
      <div class="acciones">
        <button type="button" data-deuda="cancelar">Cancelar</button>
        <button class="primario" id="btn-guardar-pago">${textoBotonPago({ tipo, editando: Boolean(pago) })}</button>
      </div>
    </form>`;
}
