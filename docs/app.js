import { crearDatos } from "./datos.js";
import {
  ESTADOS, ETIQUETAS, FORMAS_PAGO, ETIQUETAS_FORMA, etiquetaForma,
  rubrosOrdenados, ETIQUETAS_RUBRO, etiquetaRubro, SIN_RUBRO, coincideBusqueda, coincideRubro,
  hoyISO, estadoEfectivo, ordenar, saldoDe, pagadoDe, importeDeTarjeta,
  mesDe, nombreMes, mesesDisponibles, gastosDelMes, totalesDelMes, diasDelMes,
  expandirRecurrentes, crearSerie, aplicarEdicion, conOcurrencia, dejarDeRepetir, filasDelMes,
  agregarPago, quitarPago, textoVencimiento, formatoPesos, formatoFecha,
  parseMonto, validarGasto, validarPago, venceHoy,
  FUENTES, gastosAPagar, fuentePorDefecto, sugerirPlan, limpiarPlan, errorDelPlan, pagosDelPlan, DIAS_PLAZO_INICIAL, normalizarDias,
  disponibleDespuesDePagar, resumenPlan, parseDisponible, disponiblesDe, eventoDePago, montoAlMarcarPagado,
  esRemito, remitosDe, crearRemito, editarRemito, validarRemito, validarPagoDeuda, repartirPago, validarDeuda, etiquetaComoSePago,
  pagoDeRemitos, remitosSinPago, editarPagoDeRemitos, eliminarPagoDeRemitos, eliminarRemitoConservandoBajas,
  formatoPesosCentavos, sumarDias, DIAS_VENCIMIENTO_REMITO, numeroConComa, agruparRemitos,
  normalizarWhatsApp, mensajeReporteCopani, enlaceWhatsApp, validarContacto,
  COMO_SE_PAGO, ETIQUETAS_COMO_SE_PAGO, etiquetaFuente, filasDePagos, marcarComoPagado, desmarcarPagado,
  resumenEfectivo, validarMovimientoEfectivo, crearMovimientoEfectivo, editarMovimientoEfectivo,
} from "./logica.js";
import { htmlPagosRealizados } from "./vista-pagos.js";
import {
  htmlDeuda, htmlListaRemitos, htmlTotalesRemitos, htmlFormDeuda, htmlFormRemito, htmlFormPago, textoVistaMonto, htmlVistaPago, textoPlazoRemito, textoBotonPago, textoPagoCargado,
} from "./vista-deuda.js";
import { htmlDisponibilidad, htmlConfirmarPagos, partesVivas, conPuntos } from "./vista-disponibilidad.js";
import { htmlEfectivo, htmlFormMovimiento, textoMovimientoCargado } from "./vista-efectivo.js";
import { htmlConfig, htmlEstadoVersion, htmlNotificaciones, textoVistaWhapp } from "./vista-config.js";
import { crearNotificaciones } from "./notificaciones.js";
import { crearReporteXlsx, nombreArchivoReporte, fechaCorta } from "./reporte.js";
import { TIPO_XLSX } from "./xlsx.js";
import { TIPO_PDF, crearReporteDeudaPdf, nombreArchivoReporteDeuda } from "./reporte-deuda.js";
import { VERSION, NUMERO, FECHA } from "./version.js";
import { INTERVALO_MS, actualizarAhora, consultarVersion, hayVersionNueva } from "./actualizacion.js";

const $ = (selector) => document.querySelector(selector);
const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const contenido = $("#contenido");
const dlgDetalle = $("#dlg-detalle");
const dlgForm = $("#dlg-form");
const dlgReportes = $("#dlg-reportes");
const dlgConfig = $("#dlg-config");
const dlgPagos = $("#dlg-pagos");
const dlgDeuda = $("#dlg-deuda");
const dlgHistorial = $("#dlg-historial");
const dlgEfectivo = $("#dlg-efectivo");
const formGasto = $("#form-gasto");

let datos = null;
let usuario = null;
let unicos = []; // gastos de una sola vez (colección "gastos")
let series = []; // gastos recurrentes (colección "recurrentes"), una serie por gasto
let gastos = []; // lo que se muestra: los de una sola vez + los meses que generan las series
let cargando = false;
let errorNube = null;
let errorRecurrentes = null; // no es grave: si falla, igual se ven los gastos comunes
let cierres = []; // meses ya cerrados (colección "cierres"): copias congeladas de donde sale su Excel
let errorCierres = null; // no es grave: si falla, se puede descargar el mes en curso pero no se cierran meses
// Cada colección avisa cuando llegó su primera lectura. Un mes solo se cierra con las tres completas,
// para no guardar un cierre al que le falten gastos recurrentes que todavía no cargaron.
let listoGastos = false;
let listoRec = false;
let listoCierres = false;
let desuscribir = null;
let diaMostrado = hoyISO(); // día con el que se dibujó la pantalla por última vez (para detectar el cambio de día)
let filtro = "todos"; // filtro por estado
let mesSel = mesDe(hoyISO()); // mes elegido ("aaaa-mm") o "todos"; empieza en el mes actual
let detalleId = null;
let editando = null; // gasto que se está editando; null = gasto nuevo
let buscando = false; // ¿está abierta la lupa?
let busqueda = ""; // texto escrito en la lupa
let rubroSel = ""; // filtro por rubro: "" = todos, SIN_RUBRO = sin rubro, o la clave de un rubro
let pestana = "gastos"; // solapa abierta: "gastos", "disponibilidad", "deuda" o "efectivo"
let disp = null; // lo disponible en cada lugar (documento compartido); null = todavía no se cargó nada
let errorDisp = null; // no es grave: si falla, lo demás sigue andando
let deuda = null; // la deuda congelada con Copani ({ monto, fecha, ... }); null = todavía no se cargó
let errorDeuda = null; // no es grave: si falla (reglas sin actualizar), los remitos igual se ven como gastos
let movimientosEfectivo = []; // movimientos de efectivo cargados a mano (colección "efectivo"); los pagos en efectivo salen de los gastos
let errorEfectivo = null; // no es grave: si falla (reglas sin actualizar), el saldo igual se calcula con el saldo inicial y los pagos
let listoEfectivo = false; // ¿ya llegó la primera lectura de los movimientos?
let mesEfectivo = mesDe(hoyISO()); // mes que se mira en la solapa Efectivo ("aaaa-mm" o "todos")
let efectivo = resumenEfectivo([], []); // el Efectivo calculado (se rehace en cada render): saldo, movimientos y totales
let busquedaRemitos = ""; // texto del buscador de remitos
let filtroRemitos = "pendientes"; // botón de filtro de Deuda Copani: "pendientes" (A pagar + Vencidos, al abrir), "a_pagar", "vencido", "pagado" o "todos"
const remitosAbiertos = new Set(); // remitos con el detalle de pagos desplegado
let plan = {}; // lo que se piensa pagar hoy: { [idGasto]: { fuente, monto } }
let planDia = hoyISO(); // día al que corresponde el plan (al cambiar el día se borra)
let diasPlazo = DIAS_PLAZO_INICIAL; // plazo de "Disponibilidad y Pagos": cuántos días hacia adelante se muestran los pagos (0 a 30)
let escrito = {}; // lo que se está escribiendo en los campos de Disponibilidad (para no pisarlo al redibujar)
let puedeCambiarEmail = null; // null = comprobando; true = la persona ya está registrada por identificador; false = las reglas no lo permiten todavía
const CLAVE_PLAN = "copani-plan-v1";
let notif = null; // notificaciones push de este dispositivo (docs/notificaciones.js); null sin sesión o en la demo
let estadoNotif = { tipo: "revisando" }; // "revisando", "no-soportado", "bloqueadas", "apagadas", "por-activar" o "activas"
let errorNotif = null; // no es grave: si falla (p. ej. reglas sin actualizar), el resto sigue andando
let errorEventos = null; // no es grave: si falla, el pago igual se guarda, pero no sale la notificación

// Opciones de forma de pago y de rubro (formulario y buscador)
formGasto.formaPago.innerHTML =
  `<option value="">Sin definir</option>` +
  FORMAS_PAGO.map((k) => `<option value="${k}">${esc(ETIQUETAS_FORMA[k])}</option>`).join("");
const opcionesRubro = rubrosOrdenados().map((k) => `<option value="${k}">${esc(ETIQUETAS_RUBRO[k])}</option>`).join("");
formGasto.rubro.innerHTML = `<option value="">Sin rubro</option>` + opcionesRubro;
$("#sel-rubro").innerHTML =
  `<option value="">Todos los rubros</option><option value="${SIN_RUBRO}">Sin rubro</option>` + opcionesRubro;

// ---- Inicio --------------------------------------------------------------------------------

async function iniciar() {
  contenido.innerHTML = `<p class="vacio">Cargando…</p>`;
  try {
    datos = await crearDatos();
  } catch (e) {
    console.error(e);
    contenido.innerHTML = `<p class="error">No se pudo cargar la app. Revisá la conexión y recargá la página.</p>`;
    programarPortada();
    return;
  }
  $("#aviso-demo").hidden = datos.modo !== "demo";
  datos.alCambiarSesion((u) => {
    usuario = u;
    if (desuscribir) desuscribir();
    desuscribir = null;
    unicos = [];
    series = [];
    cierres = [];
    errorNube = null;
    errorRecurrentes = null;
    errorCierres = null;
    disp = null;
    errorDisp = null;
    deuda = null;
    errorDeuda = null;
    movimientosEfectivo = [];
    errorEfectivo = null;
    listoEfectivo = false;
    mesEfectivo = mesDe(hoyISO());
    busquedaRemitos = "";
    filtroRemitos = "pendientes";
    remitosAbiertos.clear();
    escrito = {};
    puedeCambiarEmail = null;
    errorNotif = null;
    errorEventos = null;
    notif = u && datos.soportaNotificaciones ? crearNotificaciones({ ventana: window, datos, email: u.email }) : null;
    estadoNotif = notif ? { tipo: "revisando" } : { tipo: "no-soportado", motivo: "demo" };
    pintarAvisoNotif();
    diasPlazo = DIAS_PLAZO_INICIAL;
    plan = u ? leerPlan() : {}; // (leerPlan también recupera el plazo elegido hoy)
    listoGastos = listoRec = listoCierres = false;
    cargando = Boolean(u);
    if (u) {
      const dejarDeEscucharGastos = datos.escucharGastos(
        (lista) => {
          unicos = lista;
          listoGastos = true;
          cargando = false;
          render();
        },
        (e) => {
          console.error(e);
          errorNube = e;
          cargando = false;
          render();
        },
      );
      const dejarDeEscucharRecurrentes = datos.escucharRecurrentes(
        (lista) => {
          series = lista;
          listoRec = true;
          errorRecurrentes = null;
          render();
        },
        (e) => {
          console.error(e);
          errorRecurrentes = e;
          render();
        },
      );
      const dejarDeEscucharCierres = datos.escucharCierres(
        (lista) => {
          cierres = lista;
          listoCierres = true;
          errorCierres = null;
          render();
        },
        (e) => {
          console.error(e);
          errorCierres = e;
          render();
        },
      );
      const dejarDeEscucharDisp = datos.escucharDisponibilidad(
        (d) => {
          // Si se está escribiendo en un campo, lo que hay escrito no se pisa con lo que llega de la nube.
          const campo = document.activeElement?.dataset?.disp;
          disp = d && campo && disp ? { ...d, [campo]: disp[campo] } : d;
          errorDisp = null;
          render();
        },
        (e) => {
          console.error(e);
          errorDisp = e;
          render();
        },
      );
      const dejarDeEscucharDeuda = datos.escucharDeuda(
        (d) => {
          deuda = d;
          errorDeuda = null;
          render();
        },
        (e) => {
          console.error(e);
          errorDeuda = e;
          render();
        },
      );
      const dejarDeEscucharEfectivo = datos.escucharEfectivo(
        (lista) => {
          movimientosEfectivo = lista;
          listoEfectivo = true;
          errorEfectivo = null;
          render();
        },
        (e) => {
          console.error(e);
          errorEfectivo = e;
          render();
        },
      );
      // Se registra a la persona por su identificador, para que cambiar el email de ingreso no le quite el acceso.
      datos.inscribirUsuario()
        .then((ok) => { puedeCambiarEmail = Boolean(ok); })
        .catch((e) => { console.error(e); puedeCambiarEmail = false; })
        .finally(() => { if (dlgConfig.open) pintarConfig(); });
      iniciarNotificaciones();
      desuscribir = () => {
        dejarDeEscucharGastos();
        dejarDeEscucharRecurrentes();
        dejarDeEscucharCierres();
        dejarDeEscucharDisp();
        dejarDeEscucharDeuda();
        dejarDeEscucharEfectivo();
      };
    }
    render();
  });
}

// ---- Pantallas -----------------------------------------------------------------------------

/** Junta los gastos de una sola vez con los meses que generan los gastos recurrentes. */
function mezclar() {
  // Los remitos de una misma fecha se ven como UN gasto ("Remitos Copani - fecha"); en Deuda Copani se trabaja con los sueltos (`unicos`).
  const recurrentes = expandirRecurrentes(series, hoyISO());
  gastos = [...agruparRemitos(unicos), ...recurrentes];
  // El Efectivo se calcula con los gastos SIN unificar (así se ve el remito exacto de cada pago) y los movimientos cargados a mano.
  efectivo = resumenEfectivo(movimientosEfectivo, [...unicos, ...recurrentes]);
}

/** Lo disponible con el Efectivo ya puesto: el saldo de la solapa Efectivo reemplaza al campo `efectivo` del documento compartido. */
function dispConEfectivo() {
  return { ...(disp ?? {}), efectivo: efectivo.saldo };
}

/** Si ya se puede confiar en el saldo de efectivo: llegó la lectura de los movimientos o la colección no se puede leer (entonces no hay ninguno). */
const efectivoListo = () => listoEfectivo || Boolean(errorEfectivo);

/** Aviso rojo cuando una colección nueva (recurrentes, cierres) todavía no tiene permiso: lo demás sigue andando. */
function textoAvisoReglas() {
  const faltan = [];
  if (errorRecurrentes?.code === "permission-denied") faltan.push("los gastos recurrentes");
  if (errorCierres?.code === "permission-denied") faltan.push("los reportes de meses cerrados");
  if (errorDisp?.code === "permission-denied") faltan.push("los datos de Disponibilidad y Pagos");
  if (errorDeuda?.code === "permission-denied") faltan.push("los datos de Deuda Copani");
  if (errorEfectivo?.code === "permission-denied") faltan.push("los movimientos de Efectivo");
  if (errorNotif?.code === "permission-denied" || errorEventos?.code === "permission-denied") faltan.push("los avisos de pagos y vencimientos");
  if (faltan.length) {
    return `Todavía no están habilitados ${faltan.join(" ni ")}: falta actualizar las reglas de Firebase (Firestore → Reglas). Lo demás funciona normal.`;
  }
  const otro = errorRecurrentes ?? errorCierres ?? errorDisp ?? errorDeuda ?? errorEfectivo ?? errorNotif ?? errorEventos;
  return `No se pudieron cargar algunos datos (${otro?.code ?? otro?.message ?? "error desconocido"}).`;
}

function render() {
  diaMostrado = hoyISO();
  mezclar();
  programarPortada();
  const hayLista = Boolean(usuario) && !errorNube;
  const enGastos = pestana === "gastos";
  $("#btn-config").hidden = !usuario;
  $("#btn-nuevo").hidden = !hayLista || !enGastos;
  $("#btn-buscar").hidden = !hayLista || !enGastos;
  $("#btn-reportes").hidden = !hayLista || !enGastos;
  $("#buscador").hidden = !(hayLista && enGastos && buscando);
  $("#pestanas").hidden = !hayLista;
  for (const boton of document.querySelectorAll("#pestanas [data-pestana]")) {
    boton.setAttribute("aria-selected", String(boton.dataset.pestana === pestana));
  }
  const conAviso = hayLista && Boolean(errorRecurrentes || errorCierres || errorDisp || errorDeuda || errorEfectivo || errorNotif || errorEventos);
  $("#aviso-reglas").hidden = !conAviso;
  if (conAviso) $("#aviso-reglas").textContent = textoAvisoReglas();
  if (!usuario) return pintarLogin();
  if (errorNube) return pintarError();
  if (cargando) {
    contenido.innerHTML = `<p class="vacio">Cargando gastos…</p>`;
    return;
  }
  if (enGastos) pintarLista();
  else if (pestana === "deuda") pintarDeuda();
  else if (pestana === "efectivo") pintarEfectivo();
  else pintarDisponibilidad();
  if (detalleId) pintarDetalle();
  if (dlgReportes.open) pintarReportes();
  if (dlgHistorial.open) pintarHistorial(); // si otra persona registra un pago mientras se mira, se actualiza
  cerrarMesesTerminados();
}

function pintarLogin() {
  cerrarDialogos();
  contenido.innerHTML = `
    <form id="form-login" class="tarjeta" novalidate>
      <h2>Ingresar</h2>
      <label>Email
        <input type="email" name="email" autocomplete="username" autocapitalize="none" required>
      </label>
      <label>Contraseña
        <input type="password" name="clave" autocomplete="current-password" required>
      </label>
      <p class="error" id="error-login" role="alert"></p>
      <p class="info-login" id="info-login" role="status"></p>
      <button class="primario" style="width:100%">Ingresar</button>
      <p style="text-align:center;margin:12px 0 0"><button type="button" id="btn-olvide" class="enlace">Olvidé mi contraseña</button></p>
    </form>`;
  $("#form-login").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const error = $("#error-login");
    error.textContent = "";
    $("#info-login").textContent = "";
    if (!f.email.value.trim() || !f.clave.value) {
      error.textContent = "Escribí tu email y tu contraseña.";
      return;
    }
    const boton = f.querySelector("button.primario");
    boton.disabled = true;
    try {
      await datos.ingresar(f.email.value.trim(), f.clave.value);
    } catch (e) {
      console.error(e);
      error.textContent = mensajeLogin(e);
      boton.disabled = false;
    }
  });

  // "Olvidé mi contraseña": Firebase manda un correo para crear una nueva.
  $("#btn-olvide").addEventListener("click", async () => {
    const email = $("#form-login").email.value.trim();
    const error = $("#error-login");
    const info = $("#info-login");
    error.textContent = "";
    info.textContent = "";
    if (!email) {
      error.textContent = "Escribí tu email arriba y volvé a tocar “Olvidé mi contraseña”.";
      return;
    }
    try {
      await datos.restablecerClave(email);
      info.textContent = "Listo. Si ese email tiene una cuenta, te enviamos un correo para crear una contraseña nueva. Revisá también la carpeta de spam.";
    } catch (e) {
      console.error(e);
      error.textContent = mensajeLogin(e);
    }
  });
}

function mensajeLogin(e) {
  switch (e?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email o contraseña incorrectos.";
    case "auth/invalid-email":
    case "auth/missing-email":
      return "El email no es válido.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Esperá unos minutos y probá de nuevo.";
    case "auth/network-request-failed":
      return "No hay conexión. Probá de nuevo.";
    case "auth/operation-not-allowed":
      return "El ingreso con email y contraseña no está activado en Firebase (Authentication → Sign-in method).";
    case "auth/user-disabled":
      return "Esta cuenta está deshabilitada en Firebase.";
    case "auth/unauthorized-domain":
      return "Este sitio no está autorizado en Firebase (Authentication → Configuración → Dominios autorizados).";
    case "auth/invalid-api-key":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
      return "La configuración de Firebase de la app no es válida.";
    default:
      // Se muestra el código técnico para poder diagnosticar el problema.
      return `No se pudo ingresar (${e?.code ?? e?.message ?? "error desconocido"}). Probá de nuevo.`;
  }
}

function pintarError() {
  cerrarDialogos();
  const sinPermiso = errorNube?.code === "permission-denied";
  contenido.innerHTML = sinPermiso
    ? `
    <div class="tarjeta">
      <h2>Cuenta no autorizada</h2>
      <p>Ingresaste como <strong>${esc(usuario?.email ?? "")}</strong>, pero esa cuenta no tiene permiso para ver los gastos.</p>
      <p class="nota">Si es tu cuenta: el email tiene que estar escrito igual (en minúsculas) en las reglas de Firebase, y las reglas tienen que estar publicadas. Si usaste otra cuenta, tocá el engranaje (⚙) → “Cerrar sesión” y entrá con la correcta. Si no sos el dueño, pedile acceso.</p>
    </div>`
    : `
    <div class="tarjeta">
      <h2>No se pudieron cargar los gastos</h2>
      <p>Revisá la conexión y recargá la página.</p>
      <p class="nota">Detalle técnico: ${esc(errorNube?.code ?? errorNube?.message ?? "desconocido")}</p>
    </div>`;
}

/** ¿El gasto pasa el texto de la lupa y el filtro por rubro? */
function coincide(gasto) {
  return coincideBusqueda(gasto, busqueda) && coincideRubro(gasto, rubroSel);
}

/** Gastos del mes elegido (con los impagos de meses anteriores arrastrados) o todos. */
function itemsDelMes(hoy) {
  if (mesSel === "todos") return ordenar(gastos).map((gasto) => ({ gasto, arrastradoDe: null }));
  return gastosDelMes(gastos, mesSel, hoy);
}

function listaMeses(hoy) {
  return mesesDisponibles(gastos, hoy, mesSel === "todos" ? [] : [mesSel]);
}

function pintarLista() {
  const hoy = hoyISO();
  const items = itemsDelMes(hoy).filter(({ gasto }) => coincide(gasto));
  const t = totalesDelMes(items, hoy);
  const cuenta = { todos: items.length, estimado: 0, a_pagar: 0, vencido: 0, pagado: 0 };
  for (const { gasto } of items) cuenta[estadoEfectivo(gasto, hoy)] += 1;
  const visibles = items.filter(({ gasto }) => filtro === "todos" || estadoEfectivo(gasto, hoy) === filtro);

  const meses = listaMeses(hoy);
  const pos = meses.indexOf(mesSel); // -1 si se eligió "Todos los meses"
  const barraMes = `
    <div class="mes">
      <button type="button" data-mes-mover="-1" aria-label="Mes anterior" ${pos <= 0 ? "disabled" : ""}>‹</button>
      <select id="sel-mes" aria-label="Mes">
        <option value="todos"${mesSel === "todos" ? " selected" : ""}>Todos los meses</option>
        ${meses.map((m) => `<option value="${m}"${m === mesSel ? " selected" : ""}>${nombreMes(m)}${m === mesDe(hoy) ? " (actual)" : ""}</option>`).join("")}
      </select>
      <button type="button" data-mes-mover="1" aria-label="Mes siguiente" ${pos < 0 || pos >= meses.length - 1 ? "disabled" : ""}>›</button>
    </div>`;

  const chips = [["todos", "Todos"], ["vencido", "Vencido"], ["a_pagar", "A pagar"], ["estimado", "Estimado"], ["pagado", "Pagado"]]
    .map(([clave, texto]) => `<button type="button" data-filtro="${clave}" aria-pressed="${filtro === clave}">${texto} (${cuenta[clave]})</button>`)
    .join("");

  const hayFiltro = busqueda.trim() !== "" || rubroSel !== "";
  let vacio = "No hay gastos en este estado.";
  if (gastos.length === 0) {
    vacio = "Todavía no hay gastos cargados. Tocá “+ Nuevo gasto”.";
  } else if (hayFiltro && items.length === 0) {
    // La búsqueda respeta el mes elegido; si hay coincidencias en otros meses, se ofrece verlas.
    const enOtrosMeses = mesSel === "todos" ? 0 : gastos.filter(coincide).length;
    vacio = enOtrosMeses
      ? `No hay resultados en ${esc(nombreMes(mesSel))}.<br><button type="button" class="enlace" data-accion="ver-todos">Buscar en todos los meses (${enOtrosMeses})</button>`
      : "No hay gastos que coincidan con la búsqueda.";
  } else if (mesSel !== "todos" && items.length === 0) {
    vacio = `No hay gastos que venzan en ${esc(nombreMes(mesSel))}.`;
  }
  const resultados = hayFiltro && visibles.length
    ? `<p class="nota resultados">${visibles.length} ${visibles.length === 1 ? "resultado" : "resultados"}</p>`
    : "";

  contenido.innerHTML = `
    ${barraMes}
    <section class="resumen" aria-label="Resumen">
      <div class="dato"><span>Saldo a pagar</span><strong>${formatoPesos(t.saldo)}</strong></div>
      <div class="dato"><span>Pagado</span><strong>${formatoPesos(t.pagado)}</strong></div>
      <div class="dato rojo"><span>Vencido</span><strong>${formatoPesos(t.saldoVencido)}</strong><small>${t.cantidadVencidos} ${t.cantidadVencidos === 1 ? "gasto" : "gastos"}</small></div>
    </section>
    <div class="barra-pagos"><button type="button" data-accion="ver-pagos">Detalle de pagos</button></div>
    <nav class="filtros" aria-label="Filtrar por estado">${chips}</nav>
    ${resultados}
    ${visibles.length
      ? `<ul class="lista">${visibles.map(({ gasto, arrastradoDe }) => tarjeta(gasto, hoy, arrastradoDe)).join("")}</ul>`
      : `<p class="vacio">${vacio}</p>`}`;
}

function tarjeta(g, hoy, arrastradoDe) {
  const ef = estadoEfectivo(g, hoy);
  const rel = textoVencimiento(g, hoy);
  const etiquetas = [
    g.rubro && etiquetaRubro(g.rubro),
    g.formaPago && etiquetaForma(g.formaPago),
    g.recurrente && "↻ Mensual",
    g.agrupado && `${g.remitoIds.length} ${g.remitoIds.length === 1 ? "remito" : "remitos"}`,
  ].filter(Boolean);
  const forma = etiquetas.length ? `<div class="forma">${etiquetas.map(esc).join(" · ")}</div>` : "";
  // El número grande es lo que FALTA pagar (con un pago parcial, el saldo); debajo se aclara el total y lo ya pagado.
  // (El pago anotado al marcar "Pagado" no es un pago parcial: la tarjeta no lo repite.)
  const { importe, esSaldo } = importeDeTarjeta(g);
  const parcial = esSaldo
    ? `<div class="parcial">Saldo por pagar · Total <span class="nw">${formatoPesos(g.monto)}</span> · Pagado <span class="nw">${formatoPesos(pagadoDe(g))}</span></div>`
    : (g.pagos ?? []).some((p) => !p.manual)
      ? `<div class="parcial">Pagado ${formatoPesos(pagadoDe(g))} · Saldo ${formatoPesos(saldoDe(g))}</div>`
      : "";
  const arrastre = arrastradoDe
    ? `<div class="arrastrado">↪ Impago de ${esc(nombreMes(arrastradoDe).toLowerCase())}, pasa a este mes</div>`
    : "";
  return `
    <li>
      <button type="button" class="gasto estado-${ef}${venceHoy(g, hoy) ? " vence-hoy" : ""}" data-id="${esc(g.id)}">
        <div class="fila"><span class="desc">${esc(g.descripcion)}</span><span class="monto">${formatoPesos(importe)}</span></div>
        <div class="fila">
          <span class="fecha">${formatoFecha(g.fechaPago)}${rel ? ` · ${rel}` : ""}</span>
          <span class="badge estado-${ef}">${ETIQUETAS[ef]}</span>
        </div>
        ${forma}
        ${parcial}
        ${arrastre}
      </button>
    </li>`;
}

contenido.addEventListener("click", (ev) => {
  if (pestana !== "gastos") return;
  if (ev.target.closest('[data-accion="ver-pagos"]')) return abrirHistorial("gastos");
  if (ev.target.closest('[data-accion="ver-todos"]')) {
    mesSel = "todos";
    pintarLista();
    return;
  }
  const mover = ev.target.closest("[data-mes-mover]");
  if (mover) {
    const meses = listaMeses(hoyISO());
    const nuevo = meses[meses.indexOf(mesSel) + Number(mover.dataset.mesMover)];
    if (nuevo) {
      mesSel = nuevo;
      pintarLista();
    }
    return;
  }
  const chip = ev.target.closest("[data-filtro]");
  if (chip) {
    filtro = chip.dataset.filtro;
    pintarLista();
    return;
  }
  const item = ev.target.closest("[data-id]");
  if (item) abrirDetalle(item.dataset.id);
});

contenido.addEventListener("change", (ev) => {
  if (pestana !== "gastos" || ev.target.id !== "sel-mes") return;
  mesSel = ev.target.value;
  pintarLista();
});

// ---- Detalle: estado y pagos parciales -----------------------------------------------------

function abrirDetalle(id) {
  detalleId = id;
  pintarDetalle();
}

function pintarDetalle() {
  const g = gastos.find((x) => x.id === detalleId);
  if (!g) {
    cerrarDetalle();
    return;
  }
  if (g.agrupado) return pintarDetalleUnificado(g);
  const hoy = hoyISO();
  const ef = estadoEfectivo(g, hoy);
  const rel = textoVencimiento(g, hoy);
  const pagos = g.pagos ?? [];
  const serie = g.recurrente ? series.find((s) => s.id === g.serieId) : null;
  const seguiraRepitiendo = g.recurrente && (!serie?.hasta || serie.hasta > g.mes);

  // Si llega un cambio de otro celular mientras se escribe un pago, no se pierde lo escrito.
  const montoEscrito = $("#pago-monto")?.value ?? "";
  const fechaEscrita = $("#pago-fecha")?.value || hoy;
  const formaEscrita = $("#pago-forma")?.value ?? "";

  $("#detalle-cuerpo").innerHTML = `
    <div class="det-cab">
      <h2>${esc(g.descripcion)}</h2>
      <span class="badge estado-${ef}">${ETIQUETAS[ef]}</span>
    </div>
    <dl class="datos">
      <div><dt>Monto</dt><dd>${formatoPesos(g.monto)}</dd></div>
      <div><dt>Fecha de pago</dt><dd>${formatoFecha(g.fechaPago)}${rel ? `<br><small>${rel}</small>` : ""}</dd></div>
      <div><dt>Total pagado</dt><dd>${formatoPesos(pagadoDe(g))}</dd></div>
      <div><dt>Saldo a pagar</dt><dd>${formatoPesos(saldoDe(g))}</dd></div>
      <div><dt>Rubro</dt><dd>${esc(etiquetaRubro(g.rubro))}</dd></div>
      <div><dt>Forma de pago</dt><dd>${esc(etiquetaForma(g.formaPago))}</dd></div>
      ${esRemito(g) ? `<div><dt>Remito</dt><dd>${esc(g.remito)} · ${formatoFecha(g.fechaRemito)}</dd></div>` : ""}
    </dl>
    ${esRemito(g) ? `<p class="nota">Es un remito de Copani: sus pagos y la deuda se ven en la solapa “Deuda Copani” (ahí se puede pagar de más y descontarlo de la deuda).</p>` : ""}
    ${g.recurrente
      ? `<p class="nota repite">↻ Se repite todos los meses${serie?.hasta ? ` · termina en ${esc(nombreMes(serie.hasta))}` : ""}. Si lo editás, el cambio vale para este mes y los siguientes.</p>`
      : ""}

    <h3>Cambiar estado</h3>
    <div class="estados fila-botones">
      ${ESTADOS.map((e) => `<button type="button" class="estado-btn estado-${e}" data-estado="${e}" aria-pressed="${g.estado === e}">${ETIQUETAS[e]}</button>`).join("")}
    </div>
    <p class="nota">“Vencido” se marca solo cuando pasa la fecha de pago y el gasto no está pagado.</p>

    <h3>Pagos parciales</h3>
    ${pagos.length
      ? `<ul class="pagos">${pagos.map((p, i) => `
          <li><span>${formatoFecha(p.fecha)}${[etiquetaComoSePago(p.forma) || (p.fuente ? etiquetaFuente(p.fuente) : ""), p.nota || (p.manual ? "Marcado como pagado" : "")].filter(Boolean).length ? `<small class="aparte">${[etiquetaComoSePago(p.forma) || (p.fuente ? etiquetaFuente(p.fuente) : ""), p.nota || (p.manual ? "Marcado como pagado" : "")].filter(Boolean).map(esc).join(" · ")}</small>` : ""}</span><strong>${formatoPesos(p.monto)}</strong>
          <button type="button" data-quitar="${i}" aria-label="Quitar el pago del ${formatoFecha(p.fecha)}">Quitar</button></li>`).join("")}</ul>`
      : `<p class="nota">Todavía no hay pagos registrados.</p>`}
    <form id="form-pago" class="pago-form" novalidate>
      <label>Monto del pago ($)<input id="pago-monto" inputmode="decimal" autocomplete="off" placeholder="Ej. 50000" value="${esc(montoEscrito)}"></label>
      <label>Fecha<input id="pago-fecha" type="date" value="${esc(fechaEscrita)}"></label>
      <label class="ancho">Cómo se pagó (opcional)
        <select id="pago-forma"><option value="">Sin definir</option>${COMO_SE_PAGO.map((k) => `<option value="${k}"${k === formaEscrita ? " selected" : ""}>${esc(ETIQUETAS_COMO_SE_PAGO[k])}</option>`).join("")}</select>
      </label>
      <button class="primario">Registrar pago</button>
    </form>
    <p class="error" id="error-pago" role="alert"></p>

    <div class="acciones">
      <button type="button" class="peligro" data-accion="eliminar">${g.recurrente ? "Eliminar todo" : "Eliminar"}</button>
      ${seguiraRepitiendo ? `<button type="button" data-accion="dejar">Dejar de repetir</button>` : ""}
      <button type="button" data-accion="editar">Editar</button>
      <button type="button" data-accion="cerrar">Cerrar</button>
    </div>`;
  if (!dlgDetalle.open) dlgDetalle.showModal();
}

/** Detalle de "Remitos Copani - fecha": solo se mira (los pagos, cambios y borrados se hacen remito por remito en Deuda Copani). */
function pintarDetalleUnificado(g) {
  const hoy = hoyISO();
  const ef = estadoEfectivo(g, hoy);
  const rel = textoVencimiento(g, hoy);
  const remitos = remitosDe(unicos.filter((r) => g.remitoIds.includes(r.id)));
  $("#detalle-cuerpo").innerHTML = `
    <div class="det-cab">
      <h2>${esc(g.descripcion)}</h2>
      <span class="badge estado-${ef}">${ETIQUETAS[ef]}</span>
    </div>
    <dl class="datos">
      <div><dt>Monto (suma de los remitos)</dt><dd>${formatoPesos(g.monto)}</dd></div>
      <div><dt>Fecha de pago</dt><dd>${formatoFecha(g.fechaPago)}${rel ? `<br><small>${rel}</small>` : ""}</dd></div>
      <div><dt>Total pagado</dt><dd>${formatoPesos(pagadoDe(g))}</dd></div>
      <div><dt>Saldo a pagar</dt><dd>${formatoPesos(saldoDe(g))}</dd></div>
    </dl>
    <h3>Remitos de esta fecha (${remitos.length})</h3>
    <ul class="pagos">${remitos.map((r) => `
      <li><span>Remito ${esc(r.nro)}<small class="aparte">${r.saldo > 0 ? `Pendiente · saldo ${formatoPesosCentavos(r.saldo)}` : "Pagado"}</small></span><strong>${formatoPesosCentavos(r.importe)}</strong></li>`).join("")}
    </ul>
    <p class="nota">Es la suma de los remitos con esa fecha. Para cargar pagos, editar o eliminar un remito usá la solapa “Deuda Copani”.</p>
    <div class="acciones">
      <button type="button" data-accion="ir-deuda">Ir a Deuda Copani</button>
      <button type="button" data-accion="cerrar">Cerrar</button>
    </div>`;
  if (!dlgDetalle.open) dlgDetalle.showModal();
}

function cerrarDetalle() {
  detalleId = null;
  if (dlgDetalle.open) dlgDetalle.close();
}

function cerrarDialogos() {
  detalleId = null;
  if (dlgDetalle.open) dlgDetalle.close();
  if (dlgForm.open) dlgForm.close();
  if (dlgConfig.open) dlgConfig.close();
  if (dlgPagos.open) dlgPagos.close();
  if (dlgDeuda.open) dlgDeuda.close();
  if (dlgHistorial.open) dlgHistorial.close();
  if (dlgEfectivo.open) dlgEfectivo.close();
}

dlgDetalle.addEventListener("close", () => {
  detalleId = null;
});

dlgDetalle.addEventListener("click", (ev) => {
  const g = gastos.find((x) => x.id === detalleId);
  if (!g) return;
  if (g.agrupado) { // solo se mira: lo único que se puede hacer es cerrar o ir a Deuda Copani
    const accion = ev.target.closest("[data-accion]")?.dataset.accion;
    if (accion === "cerrar") cerrarDetalle();
    if (accion === "ir-deuda") {
      cerrarDetalle();
      pestana = "deuda";
      render();
      window.scrollTo(0, 0);
    }
    return;
  }

  const estado = ev.target.closest("[data-estado]")?.dataset.estado;
  if (estado) {
    // Pasar a "Pagado" es pagar lo que faltaba: queda registrado (notificación de pago / cuenta saldada) y se anota
    // el pago con la fecha de hoy (así figura en el "Detalle de pagos"). Al sacarlo de "Pagado" se descarta ese pago.
    if (estado === "pagado" && g.estado !== "pagado") {
      registrarPago(g, montoAlMarcarPagado(g), 0);
      return guardar(marcarComoPagado(g, hoyISO()));
    }
    if (g.estado === "pagado" && estado !== "pagado") return guardar(desmarcarPagado(g, estado));
    return guardar({ ...g, estado });
  }

  const quitar = ev.target.closest("[data-quitar]")?.dataset.quitar;
  if (quitar !== undefined) return guardar(quitarPago(g, Number(quitar)));

  const accion = ev.target.closest("[data-accion]")?.dataset.accion;
  if (accion === "cerrar") cerrarDetalle();
  if (accion === "editar") {
    cerrarDetalle();
    abrirFormulario(g);
  }
  if (accion === "dejar") {
    const serie = series.find((s) => s.id === g.serieId);
    const texto = `¿Dejar de repetir “${g.descripcion}” después de ${nombreMes(g.mes)}? Los meses siguientes dejan de aparecer; este mes y los anteriores se conservan.`;
    if (serie && confirm(texto)) datos.guardarSerie(dejarDeRepetir(serie, g.mes)).catch(falloAlGuardar);
  }
  if (accion === "eliminar") {
    const texto = g.recurrente
      ? `¿Eliminar “${g.descripcion}” y TODOS sus meses (anteriores y siguientes)? No se puede deshacer. Si solo querés que deje de repetirse, usá “Dejar de repetir”.`
      : `¿Eliminar “${g.descripcion}”? No se puede deshacer.`;
    if (confirm(texto)) {
      cerrarDetalle();
      (g.recurrente ? datos.borrarSerie(g.serieId) : datos.borrar(g.id)).catch(falloAlGuardar);
    }
  }
});

dlgDetalle.addEventListener("submit", (ev) => {
  if (ev.target.id !== "form-pago") return;
  ev.preventDefault();
  const g = gastos.find((x) => x.id === detalleId);
  if (!g) return;
  const pago = { monto: parseMonto($("#pago-monto").value), fecha: $("#pago-fecha").value, forma: $("#pago-forma").value };
  const error = validarPago(g, pago);
  if (error) {
    $("#error-pago").textContent = error;
    return;
  }
  $("#pago-monto").value = "";
  const despues = agregarPago(g, pago);
  registrarPago(g, pago.monto, saldoDe(despues));
  guardar(despues);
});

// ---- Alta y edición ------------------------------------------------------------------------

function abrirFormulario(gasto) {
  editando = gasto;
  const esRecurrente = Boolean(gasto?.recurrente);
  $("#form-titulo").textContent = gasto ? (esRecurrente ? "Editar gasto recurrente" : "Editar gasto") : "Nuevo gasto";
  $("#error-gasto").textContent = "";
  // En un gasto que ya se repite, la fecha solo puede cambiar de día dentro de su mes, y la casilla queda marcada.
  formGasto.recurrente.checked = esRecurrente;
  formGasto.recurrente.disabled = esRecurrente;
  $("#nota-recurrente").hidden = !esRecurrente;
  formGasto.fechaPago.min = esRecurrente ? `${gasto.mes}-01` : "";
  formGasto.fechaPago.max = esRecurrente ? `${gasto.mes}-${String(diasDelMes(gasto.mes)).padStart(2, "0")}` : "";
  formGasto.descripcion.value = gasto?.descripcion ?? "";
  // Entero: "150000"; con centavos: "1.077.271,20" (así se lee de vuelta sin confundir la coma con el punto)
  formGasto.monto.value = gasto ? (Number.isInteger(gasto.monto) ? String(gasto.monto) : numeroConComa(gasto.monto)) : "";
  formGasto.fechaPago.value = gasto?.fechaPago ?? hoyISO();
  formGasto.rubro.value = gasto?.rubro ?? "";
  formGasto.formaPago.value = gasto?.formaPago ?? "";
  formGasto.estado.value = gasto?.estado ?? "estimado";
  dlgForm.showModal();
}

$("#btn-nuevo").addEventListener("click", () => abrirFormulario(null));
$("#form-cancelar").addEventListener("click", () => dlgForm.close());
// El mensaje de error desaparece en cuanto se corrige el dato.
formGasto.addEventListener("input", () => ($("#error-gasto").textContent = ""));
dlgDetalle.addEventListener("input", () => {
  const error = $("#error-pago");
  if (error) error.textContent = "";
});

formGasto.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const nuevo = {
    descripcion: formGasto.descripcion.value.trim(),
    monto: parseMonto(formGasto.monto.value),
    fechaPago: formGasto.fechaPago.value,
    rubro: formGasto.rubro.value,
    formaPago: formGasto.formaPago.value,
    estado: formGasto.estado.value,
  };
  const error = validarGasto(nuevo);
  if (error) {
    $("#error-gasto").textContent = error;
    return;
  }
  if (editando?.recurrente) return guardarEdicionRecurrente(nuevo);

  let gasto = editando ? { ...editando, ...nuevo } : { ...nuevo, pagos: [] };
  if (!gasto.formaPago) delete gasto.formaPago; // "Sin definir": el campo no se guarda
  if (!gasto.rubro) delete gasto.rubro; // "Sin rubro": el campo no se guarda
  // Un gasto nuevo cargado como "Pagado", o uno que pasa a "Pagado" al editarlo, es un pago: queda registrado y anotado con la
  // fecha de hoy. Si se lo saca de "Pagado", se descarta ese pago.
  if (gasto.estado === "pagado" && editando?.estado !== "pagado") {
    registrarPago(gasto, montoAlMarcarPagado(gasto), 0);
    gasto = marcarComoPagado(gasto, hoyISO());
  } else if (editando?.estado === "pagado" && gasto.estado !== "pagado") {
    gasto = desmarcarPagado(gasto, gasto.estado);
  }
  // Se muestra el mes del gasto guardado para que se vea enseguida (antes de guardar: la lista se redibuja al guardar).
  if (mesSel !== "todos") mesSel = mesDe(gasto.fechaPago);
  if (formGasto.recurrente.checked) {
    // "Se repite todos los meses": este gasto pasa a ser el primer mes de una serie nueva.
    const serie = crearSerie(gasto);
    const pedido = editando ? datos.convertirEnRecurrente(editando.id, serie) : datos.guardarSerie(serie);
    pedido.catch(falloAlGuardar);
  } else {
    guardar(gasto);
  }
  dlgForm.close();
});

/** Edita un mes de un gasto recurrente: el cambio vale para ese mes y los siguientes. */
function guardarEdicionRecurrente(nuevo) {
  const g = editando;
  if (mesDe(nuevo.fechaPago) !== g.mes) {
    $("#error-gasto").textContent = `En un gasto recurrente la fecha tiene que ser de ${nombreMes(g.mes)}: solo se puede cambiar el día.`;
    return;
  }
  const serie = series.find((s) => s.id === g.serieId);
  if (!serie) {
    aviso("No se encontró el gasto recurrente. Recargá la página.");
    dlgForm.close();
    return;
  }
  if (mesSel !== "todos") mesSel = g.mes;
  let nueva = aplicarEdicion(serie, g.mes, nuevo);
  if (nuevo.estado === "pagado" && g.estado !== "pagado") {
    registrarPago({ ...g, ...nuevo }, montoAlMarcarPagado({ monto: nuevo.monto, pagos: g.pagos }), 0);
    // el pago de hoy queda anotado en ese mes (como al marcar "Pagado" con el botón)
    nueva = conOcurrencia(nueva, g.mes, { estado: "pagado", pagos: marcarComoPagado({ monto: nuevo.monto, pagos: g.pagos }, hoyISO()).pagos });
  } else if (g.estado === "pagado" && nuevo.estado !== "pagado") {
    nueva = conOcurrencia(nueva, g.mes, { estado: nuevo.estado, pagos: desmarcarPagado({ pagos: g.pagos }, nuevo.estado).pagos });
  }
  datos.guardarSerie(nueva).catch(falloAlGuardar);
  dlgForm.close();
}

// ---- Pagos realizados (detalle) --------------------------------------------------------------
// Ver docs/vista-pagos.js. Se arma con los gastos SIN unificar, para ver a qué remito fue cada pago.

let historial = { ambito: "gastos", mes: "todos" };

function pintarHistorial() {
  const sueltos = [...unicos, ...expandirRecurrentes(series, hoyISO())];
  const filas = filasDePagos(sueltos, { soloRemitos: historial.ambito === "deuda" });
  $("#historial-cuerpo").innerHTML = htmlPagosRealizados({ filas, mes: historial.mes, ambito: historial.ambito });
}

function abrirHistorial(ambito) {
  historial = { ambito, mes: "todos" };
  pintarHistorial();
  if (!dlgHistorial.open) dlgHistorial.showModal();
}

dlgHistorial.addEventListener("click", (ev) => {
  if (ev.target.closest('[data-accion="cerrar-historial"]')) dlgHistorial.close();
  const boton = ev.target.closest("[data-pago]"); // "Editar" / "Eliminar" un pago de remitos (solo en Deuda Copani)
  if (!boton) return;
  if (boton.dataset.pago === "editar") {
    dlgHistorial.close();
    abrirDeuda("pago-editar", boton.dataset.clave);
  } else if (boton.dataset.pago === "eliminar") {
    eliminarPagoDeuda(boton.dataset.clave);
  }
});
dlgHistorial.addEventListener("change", (ev) => {
  if (ev.target.id !== "sel-mes-pagos") return;
  historial.mes = ev.target.value;
  pintarHistorial();
});

// ---- Reportes mensuales (Excel) ------------------------------------------------------------
// El mes en curso se descarga al momento (con lo que hay hoy). Cuando un mes termina se guarda solo una copia
// congelada ("cierre") y de ahí sale siempre el mismo Excel. No hay un servidor que lo haga a medianoche del
// último día (en el plan gratuito de Firebase no se puede): lo hace la primera persona que abre la app
// después de que el mes terminó.

const intentosCierre = new Set(); // meses que ya se intentaron cerrar en esta sesión
let cerrando = false;

function cerrarMesesTerminados() {
  const completo = listoGastos && listoRec && listoCierres && !errorNube && !errorRecurrentes && !errorCierres;
  if (!usuario || !completo || cerrando) return;
  const hoy = hoyISO();
  const yaCerrados = new Set(cierres.map((c) => c.mes));
  const nuevos = [];
  for (const mes of mesesDisponibles(gastos, hoy)) {
    if (mes >= mesDe(hoy) || yaCerrados.has(mes) || intentosCierre.has(mes)) continue;
    const filas = filasDelMes(gastos, mes, hoy);
    if (filas.length) nuevos.push({ mes, cerradoEn: new Date().toISOString(), filas });
  }
  if (!nuevos.length) return;
  cerrando = true;
  Promise.all(
    nuevos.map(async (cierre) => {
      intentosCierre.add(cierre.mes);
      try {
        await datos.guardarCierre(cierre);
      } catch (e) {
        // "permission-denied": otro celular lo cerró un instante antes (el mes ya existe). No es un problema.
        if (e?.code === "permission-denied") return;
        console.error(e);
        aviso(`No se pudo guardar el cierre de ${nombreMes(cierre.mes)}. Se reintenta en unos minutos.`);
        setTimeout(() => intentosCierre.delete(cierre.mes), 5 * 60 * 1000);
      }
    }),
  ).finally(() => {
    cerrando = false;
  });
}

function pintarReportes() {
  const actual = mesDe(hoyISO());
  const cerrados = [...cierres].sort((a, b) => (a.mes < b.mes ? 1 : -1));
  const problema = errorCierres
    ? `<p class="error">${errorCierres.code === "permission-denied"
        ? "Los meses cerrados todavía no están disponibles: falta actualizar las reglas de Firebase. El mes en curso se puede descargar igual."
        : "No se pudieron cargar los meses cerrados."}</p>`
    : "";
  $("#reportes-cuerpo").innerHTML = `
    <h2>Reportes mensuales</h2>
    <p class="nota">Excel con el detalle de los gastos del mes, el resumen por estado, rubro y forma de pago, y los pagos parciales.
      Cuando un mes termina se guarda solo y ya no cambia; el mes siguiente arranca su propio reporte.</p>
    ${problema}
    <ul class="reportes">
      <li>
        <div><strong>${esc(nombreMes(actual))}</strong><small>En curso · se actualiza cada vez que lo descargás</small></div>
        <button type="button" class="primario" data-descargar="${actual}" data-tipo="vivo">Descargar Excel</button>
      </li>
      ${cerrados.map((c) => `
      <li>
        <div><strong>${esc(nombreMes(c.mes))}</strong><small>Cerrado el ${esc(fechaCorta(c.cerradoEn))}</small></div>
        <button type="button" data-descargar="${esc(c.mes)}" data-tipo="cerrado">Descargar Excel</button>
      </li>`).join("")}
    </ul>
    ${cerrados.length || errorCierres ? "" : `<p class="nota">Todavía no hay meses cerrados: el primero se guarda cuando termine este mes.</p>`}
    <div class="acciones"><button type="button" data-accion="cerrar-reportes">Cerrar</button></div>`;
}

const esIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Entrega el archivo: en iPhone/iPad abre "Compartir" (para guardarlo en Archivos); en el resto, lo descarga. */
async function entregarArchivo(nombre, bytes, tipo = TIPO_XLSX) {
  const archivo = new File([bytes], nombre, { type: tipo });
  if (esIOS() && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombre });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return; // la persona cerró el cuadro de Compartir: no es un error
      // si Compartir falla por otro motivo, se intenta la descarga directa
    }
  }
  descargarArchivo(archivo);
}

/** Descarga normal del navegador (todo se hace en el momento: sirve dentro de un toque, antes de abrir otra pestaña). */
function descargarArchivo(archivo) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = archivo.name;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function descargarReporte(mes, tipo) {
  try {
    let reporte;
    if (tipo === "cerrado") {
      const cierre = cierres.find((c) => c.mes === mes);
      if (!cierre) return aviso("Ese mes todavía no está cerrado.");
      reporte = { mes, filas: cierre.filas, cerradoEn: cierre.cerradoEn };
    } else {
      mezclar();
      reporte = { mes, filas: filasDelMes(gastos, mes, hoyISO()), generadoEn: new Date().toISOString() };
    }
    await entregarArchivo(nombreArchivoReporte(mes), crearReporteXlsx(reporte));
  } catch (e) {
    console.error(e);
    aviso("No se pudo armar el Excel. Probá de nuevo.");
  }
}

$("#btn-reportes").addEventListener("click", () => {
  pintarReportes();
  dlgReportes.showModal();
});

dlgReportes.addEventListener("click", async (ev) => {
  if (ev.target.closest('[data-accion="cerrar-reportes"]')) return dlgReportes.close();
  const boton = ev.target.closest("[data-descargar]");
  if (!boton) return;
  boton.disabled = true;
  try {
    await descargarReporte(boton.dataset.descargar, boton.dataset.tipo);
  } finally {
    boton.disabled = false;
  }
});

// Si la app queda abierta de un día para otro, o vuelve al primer plano, se actualiza y se cierra el mes que terminó.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && usuario) render();
});
let pasadas = 0;
setInterval(() => {
  if (!usuario || cargando) return;
  // Cambió el día (pasó la medianoche con la app abierta): se redibuja para actualizar "Vence hoy", los
  // vencidos y el resaltado de las tarjetas de hoy.
  if (hoyISO() !== diaMostrado) return render();
  // Cada 10 minutos se revisa si hay algún mes terminado para cerrar.
  pasadas += 1;
  if (pasadas % 10 === 0) {
    mezclar();
    cerrarMesesTerminados();
  }
}, 60 * 1000);

// ---- Varios --------------------------------------------------------------------------------

function guardar(gasto) {
  if (gasto?.agrupado) return console.error("Un gasto unificado de remitos no se guarda: se paga repartiendo entre sus remitos.");
  // No se espera la respuesta del servidor: la lista se actualiza sola al llegar el cambio.
  if (gasto.recurrente) return guardarMesRecurrente(gasto);
  datos.guardar(gasto).catch(falloAlGuardar);
}

/** Cambio de estado o de pagos en un mes de un gasto recurrente: solo toca ese mes. */
function guardarMesRecurrente(g) {
  const serie = series.find((s) => s.id === g.serieId);
  if (!serie) return;
  const nueva = conOcurrencia(serie, g.mes, { estado: g.estado, pagos: g.pagos });
  datos.guardarOcurrencia(serie.id, g.mes, nueva.meses[g.mes]).catch(falloAlGuardar);
}

/**
 * Deja anotado un pago (qué gasto, cuánto se pagó y cuánto saldo queda). De ahí sale la notificación "Pago registrado" o
 * "Cuenta saldada". Si no se puede anotar, el pago igual se guarda: solo falta la notificación (y se avisa con el cartel rojo).
 */
function registrarPago(gasto, monto, saldo, saldoAntes) {
  if (!(monto > 0) || !datos?.registrarEvento) return;
  const evento = eventoDePago(gasto, { monto, saldo, saldoAntes, ahora: new Date().toISOString(), por: usuario?.email });
  datos.registrarEvento(evento).catch((e) => {
    console.error(e);
    errorEventos = e;
    render();
  });
}

function falloAlGuardar(e) {
  console.error(e);
  aviso(e?.code === "permission-denied"
    ? "No tenés permiso para guardar este cambio. Si es algo nuevo, puede faltar actualizar las reglas de Firebase."
    : "No se pudo guardar. Revisá la conexión.");
}

let temporizadorAviso = null;
function aviso(texto) {
  const toast = $("#toast");
  toast.textContent = texto;
  toast.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => (toast.hidden = true), 6000);
}

// ---- Aviso de versión nueva ----------------------------------------------------------------
// Ver docs/actualizacion.js. Se revisa al abrir la app (también en la pantalla de ingreso), al volver a ella y cada
// 10 minutos. El aviso queda hasta que se actualiza; "Más tarde" lo oculta una hora. Configuración → "Acerca de" muestra
// lo mismo (versión instalada y si hay otra publicada) y permite buscar y actualizar a mano.

const avisoVersion = $("#aviso-version");
const CLAVE_ACTUALIZANDO = "copani-actualizando"; // sessionStorage: versión a la que se intentó actualizar
const OCULTAR_MS = 60 * 60 * 1000;
let versionNueva = null; // { version, numero, fecha, archivos } cuando hay una versión publicada distinta de la cargada
let ocultaHasta = 0;
let ultimaBusqueda = 0;
let consultando = false;
let consultaOk = false; // ¿se pudo comprobar la versión publicada?

function fijarAltoBarra() {
  document.documentElement.style.setProperty("--alto-barra", `${$(".barra").offsetHeight}px`);
}
window.addEventListener("resize", () => { if (!avisoVersion.hidden) fijarAltoBarra(); });

function estadoVersionActual() {
  if (consultando) return { hay: "revisando" };
  if (versionNueva) return { hay: "nueva", remota: versionNueva };
  return { hay: consultaOk ? "al-dia" : "sin-datos" };
}

/** Actualiza la línea de estado de "Acerca de" (si el cuadro está abierto). */
function pintarEstadoVersion() {
  const lugar = $("#cfg-version-estado");
  if (lugar) lugar.innerHTML = htmlEstadoVersion(estadoVersionActual());
}

function pintarAvisoVersion() {
  const mostrar = Boolean(versionNueva) && Date.now() >= ocultaHasta;
  avisoVersion.hidden = !mostrar;
  if (!mostrar) return;
  const cual = [versionNueva.numero, versionNueva.fecha ? formatoFecha(versionNueva.fecha) : ""].filter(Boolean).join(" · ");
  $("#version-fecha").textContent = cual ? ` (${cual})` : "";
  fijarAltoBarra();
}

async function buscarActualizacion({ forzar = false } = {}) {
  if (!forzar && Date.now() - ultimaBusqueda < 60 * 1000) return; // al ir y volver de la app varias veces seguidas, no se insiste
  ultimaBusqueda = Date.now();
  consultando = true;
  pintarEstadoVersion();
  const remota = await consultarVersion();
  consultando = false;
  if (remota) {
    consultaOk = true;
    versionNueva = hayVersionNueva(VERSION, remota) ? remota : null;
  } else if (forzar) {
    consultaOk = false; // sin conexión o respuesta rara: no se puede asegurar nada (el aviso que ya hubiera se conserva)
  }
  pintarAvisoVersion();
  pintarEstadoVersion();
}

/** "Actualizar ahora" (del aviso y de Configuración). `botones` son los botones que se bloquean mientras tanto. */
async function actualizarYa(botones) {
  if (!versionNueva) return;
  const textos = botones.map((b) => b.textContent);
  botones.forEach((b) => { b.disabled = true; b.textContent = "Actualizando…"; });
  try { sessionStorage.setItem(CLAVE_ACTUALIZANDO, versionNueva.version); } catch { /* sin almacenamiento: no pasa nada */ }
  const resultado = await actualizarAhora({ archivos: versionNueva.archivos });
  if (resultado.ok) return; // la página se recarga sola
  try { sessionStorage.removeItem(CLAVE_ACTUALIZANDO); } catch { /* idem */ }
  botones.forEach((b, i) => { b.disabled = false; b.textContent = textos[i]; });
  aviso("No se pudo actualizar. Revisá la conexión e intentá de nuevo.");
}

$("#btn-actualizar").addEventListener("click", (ev) => actualizarYa([ev.currentTarget]));

$("#btn-actualizar-luego").addEventListener("click", () => {
  ocultaHasta = Date.now() + OCULTAR_MS;
  pintarAvisoVersion();
});

// Si recién se intentó actualizar y la página volvió a cargar con la versión vieja (el navegador no soltó la
// copia guardada), se avisa qué hacer en vez de dejar el mismo aviso sin explicación.
try {
  const intento = sessionStorage.getItem(CLAVE_ACTUALIZANDO);
  if (intento) {
    sessionStorage.removeItem(CLAVE_ACTUALIZANDO);
    if (intento !== VERSION) setTimeout(() => aviso("No se pudo completar la actualización. Cerrá la app por completo y volvé a abrirla."), 800);
  }
} catch { /* sin almacenamiento */ }

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") buscarActualizacion();
});
window.addEventListener("online", buscarActualizacion);
setInterval(buscarActualizacion, INTERVALO_MS);
buscarActualizacion();

// ---- Portada --------------------------------------------------------------------------------
// Logo sobre el rojo de Copani y la versión al pie. Se muestra al abrir (sigue a la pantalla de arranque del sistema,
// que no admite texto) y se va sola cuando la app está lista, o al tocarla. El CSS también la oculta pasados unos
// segundos, por si algo fallara.

const portada = $("#portada");
const PORTADA_MS = 1500; // lo mínimo que se ve, para que dé tiempo a leer la versión
let portadaProgramada = false;
$("#portada-version").textContent = NUMERO;

function ocultarPortada() {
  if (!portada.isConnected || portada.classList.contains("oculta")) return;
  portada.classList.add("oculta");
  setTimeout(() => portada.remove(), 500);
}
portada.addEventListener("click", ocultarPortada);

function programarPortada() {
  if (portadaProgramada) return;
  portadaProgramada = true;
  setTimeout(ocultarPortada, Math.max(0, PORTADA_MS - performance.now()));
}

// ---- Solapas ---------------------------------------------------------------------------------

$("#pestanas").addEventListener("click", (ev) => {
  const boton = ev.target.closest("[data-pestana]");
  if (!boton || boton.dataset.pestana === pestana) return;
  pestana = boton.dataset.pestana;
  escrito = {};
  render();
  window.scrollTo(0, 0);
});

// ---- Disponibilidad y Pagos ------------------------------------------------------------------
// Ver docs/vista-disponibilidad.js (cómo se ve) y "Disponibilidad y pagos" en docs/logica.js (las cuentas).

/** Lee el plan guardado (solo vale el de hoy) y, junto con él, el plazo elegido (queda en `diasPlazo`; si no hay, 10 días). */
function leerPlan() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_PLAN) ?? "null");
    const deHoy = guardado?.dia === hoyISO();
    diasPlazo = deHoy ? normalizarDias(guardado.dias) : DIAS_PLAZO_INICIAL;
    return deHoy && guardado.plan && typeof guardado.plan === "object" ? guardado.plan : {};
  } catch {
    diasPlazo = DIAS_PLAZO_INICIAL;
    return {};
  }
}

function guardarPlan() {
  try { localStorage.setItem(CLAVE_PLAN, JSON.stringify({ dia: hoyISO(), plan, dias: diasPlazo })); } catch { /* sin almacenamiento: el plan vive hasta cerrar la app */ }
}

function pintarDisponibilidad() {
  const hoy = hoyISO();
  if (planDia !== hoy) { // pasó la medianoche: el plan y el plazo eran "de hoy"
    plan = {};
    escrito = {};
    planDia = hoy;
    diasPlazo = DIAS_PLAZO_INICIAL;
    guardarPlan();
  }
  plan = limpiarPlan(plan, gastosAPagar(gastos, hoy, diasPlazo)); // sale lo que ya no corresponde (p. ej. lo que pagó otra persona)

  // Mientras se escribe, el campo no pierde el foco ni el cursor al redibujar.
  const activo = document.activeElement;
  const foco = activo?.dataset?.foco ?? null;
  let cursor = null;
  try { cursor = activo?.selectionStart ?? null; } catch { cursor = null; }

  contenido.innerHTML = htmlDisponibilidad({ gastos, hoy, disp: dispConEfectivo(), plan, escrito, dias: diasPlazo, efectivo: { saldo: efectivo.saldo, listo: efectivoListo() } });

  if (foco) {
    const el = [...contenido.querySelectorAll("[data-foco]")].find((e) => e.dataset.foco === foco);
    if (el) {
      el.focus({ preventScroll: true });
      try { if (cursor !== null) el.setSelectionRange(cursor, cursor); } catch { /* checkbox o lista: no tiene cursor */ }
    }
  }
}

/**
 * Redibuja SOLO lo que depende de lo escrito (totales, tabla, barra, "queda en…"), sin tocar los campos. Es lo que se
 * usa mientras se escribe: si el campo se reemplazara con cada tecla, el navegador nunca avisaría que se terminó de
 * escribir y el monto no se guardaría.
 */
function actualizarVivo() {
  const partes = partesVivas({ gastos, hoy: hoyISO(), disp: dispConEfectivo(), plan, dias: diasPlazo });
  const poner = (nombre, html) => {
    const lugar = contenido.querySelector(`[data-vivo="${nombre}"]`);
    if (lugar && lugar.innerHTML !== html) lugar.innerHTML = html;
  };
  poner("total", partes.total);
  poner("resultado", partes.resultado);
  poner("tabla", partes.tabla);
  poner("barra", partes.barra);
  for (const lugar of contenido.querySelectorAll("[data-queda]")) {
    const q = partes.quedas[lugar.dataset.queda];
    if (!q) continue;
    lugar.textContent = q.texto;
    lugar.classList.toggle("rojo", q.rojo);
  }
}

/** Muestra en el campo el monto con puntos de mil (o vacío si es 0). */
function mostrarEnCampo(selector, valor) {
  const campo = contenido.querySelector(selector);
  if (campo) campo.value = valor ? conPuntos(valor) : "";
}

/** Guarda un monto de "Disponible" (al terminar de escribirlo). */
function guardarDisponible(fuente) {
  const clave = `disp:${fuente}`;
  if (!(clave in escrito)) return; // ya se guardó (el navegador avisa por dos caminos: change y focusout)
  const texto = escrito[clave];
  delete escrito[clave];
  const valor = parseDisponible(texto);
  if (valor === null) {
    aviso("Escribí solo números, por ejemplo 150000.");
    mostrarEnCampo(`[data-disp="${fuente}"]`, disponiblesDe(disp)[fuente]); // vuelve a mostrar el último monto válido
    return;
  }
  disp = { ...(disp ?? {}), [fuente]: valor };
  mostrarEnCampo(`[data-disp="${fuente}"]`, valor);
  actualizarVivo();
  datos.guardarDisponibilidad({ [fuente]: valor }).catch(falloAlGuardar);
}

/** Los gastos a pagar con el plazo elegido: vencidos, de hoy y los que vencen en los próximos `diasPlazo` días. */
function pendientesDelPlazo() {
  return gastosAPagar(gastos, hoyISO(), diasPlazo);
}

/** Cambia el plazo (0 a 30 días). Lo elegido en el plan que queda fuera del nuevo plazo se saca, y se avisa. */
function cambiarPlazo(valor) {
  const nuevo = normalizarDias(valor);
  if (nuevo === diasPlazo) return pintarDisponibilidad();
  diasPlazo = nuevo;
  const antes = Object.keys(plan);
  plan = limpiarPlan(plan, pendientesDelPlazo());
  const quitados = antes.filter((id) => !(id in plan));
  for (const id of quitados) delete escrito[`plan:${id}`];
  guardarPlan();
  pintarDisponibilidad();
  if (quitados.length) {
    aviso(`Se ${quitados.length === 1 ? "quitó 1 gasto elegido que queda" : `quitaron ${quitados.length} gastos elegidos que quedan`} fuera del plazo de ${nuevo === 0 ? "hoy" : `${nuevo} ${nuevo === 1 ? "día" : "días"}`}.`);
  }
}

function alternarGasto(id, marcado) {
  const g = pendientesDelPlazo().find((x) => x.id === id);
  if (!g) return pintarDisponibilidad();
  if (marcado) {
    plan = { ...plan, [id]: { fuente: fuentePorDefecto(g, dispConEfectivo(), plan), monto: saldoDe(g) } };
  } else {
    const { [id]: _quitado, ...resto } = plan;
    plan = resto;
    delete escrito[`plan:${id}`];
  }
  guardarPlan();
  pintarDisponibilidad();
}

/** Confirma lo que se escribió en "Pagar ($)" de un gasto elegido (al terminar de escribirlo). */
function cambiarMontoPlan(id) {
  const clave = `plan:${id}`;
  if (!(clave in escrito)) return;
  const texto = escrito[clave];
  delete escrito[clave];
  const g = pendientesDelPlazo().find((x) => x.id === id);
  if (!g || !plan[id]) return pintarDisponibilidad();
  const valor = parseMonto(texto);
  const saldo = saldoDe(g);
  if (valor === null || valor <= 0) {
    aviso("Escribí cuánto vas a pagar, por ejemplo 50000.");
  } else if (valor > saldo) {
    aviso(`Lo que pagás no puede superar el saldo (${formatoPesos(saldo)}): se ajustó.`);
    plan = { ...plan, [id]: { ...plan[id], monto: saldo } };
  } else {
    plan = { ...plan, [id]: { ...plan[id], monto: valor } };
  }
  guardarPlan();
  const campo = [...contenido.querySelectorAll("[data-plan-monto]")].find((e) => e.dataset.planMonto === id);
  if (campo) campo.value = conPuntos(plan[id].monto); // vuelve a mostrar el monto vigente (con puntos, o el anterior si lo escrito no servía)
  actualizarVivo();
}

// Mientras se escribe se actualizan en vivo los totales (sin guardar todavía: se guarda al salir del campo).
contenido.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.dataset?.disp) {
    escrito[`disp:${t.dataset.disp}`] = t.value;
    const valor = parseDisponible(t.value);
    if (valor !== null) disp = { ...(disp ?? {}), [t.dataset.disp]: valor };
    actualizarVivo();
  } else if (t.dataset?.planMonto !== undefined) {
    const id = t.dataset.planMonto;
    escrito[`plan:${id}`] = t.value;
    const valor = parseMonto(t.value);
    if (valor !== null && valor > 0 && plan[id]) plan = { ...plan, [id]: { ...plan[id], monto: valor } };
    actualizarVivo();
  }
});

// Al terminar de escribir en un campo (el navegador avisa con "change" y/o al perder el foco) se guarda.
const terminarCampo = (ev) => {
  const t = ev.target;
  if (t.dataset?.disp) guardarDisponible(t.dataset.disp);
  else if (t.dataset?.planMonto !== undefined) cambiarMontoPlan(t.dataset.planMonto);
};
contenido.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.dataset?.plazo !== undefined) return cambiarPlazo(t.value);
  if (t.dataset?.planSel !== undefined) return alternarGasto(t.dataset.planSel, t.checked);
  if (t.dataset?.planFuente !== undefined && plan[t.dataset.planFuente] && FUENTES.includes(t.value)) {
    plan = { ...plan, [t.dataset.planFuente]: { ...plan[t.dataset.planFuente], fuente: t.value } };
    guardarPlan();
    return pintarDisponibilidad();
  }
  terminarCampo(ev);
});
contenido.addEventListener("focusout", (ev) => {
  if (ev.target.isConnected) terminarCampo(ev); // (si el campo ya no está en pantalla, no es que la persona terminó de escribir)
});

contenido.addEventListener("click", (ev) => {
  const paso = ev.target.closest("[data-plazo-paso]");
  if (paso) return cambiarPlazo(diasPlazo + Number(paso.dataset.plazoPaso)); // ‹ y › del plazo: un día menos / un día más
  const accion = ev.target.closest("[data-accion]")?.dataset.accion;
  if (accion === "plan-sugerir") {
    plan = sugerirPlan(pendientesDelPlazo(), dispConEfectivo());
    escrito = {};
    guardarPlan();
    pintarDisponibilidad();
    if (!Object.keys(plan).length) aviso("Con lo disponible no alcanza para pagar ningún gasto completo. Cargá lo que tenés o elegí a mano.");
  } else if (accion === "plan-limpiar") {
    plan = {};
    escrito = {};
    guardarPlan();
    pintarDisponibilidad();
  } else if (accion === "plan-registrar") {
    const pendientes = pendientesDelPlazo();
    const error = errorDelPlan(plan, pendientes, dispConEfectivo());
    if (error) return aviso(error);
    $("#pagos-cuerpo").innerHTML = htmlConfirmarPagos({ pagos: pagosDelPlan(plan, pendientes, hoyISO()), disp: dispConEfectivo(), hoy: hoyISO() });
    dlgPagos.showModal();
  }
});

dlgPagos.addEventListener("click", (ev) => {
  const accion = ev.target.closest("[data-accion]")?.dataset.accion;
  if (accion === "pagos-cancelar") return dlgPagos.close();
  if (accion !== "pagos-confirmar") return;
  const hoy = hoyISO();
  const pendientes = pendientesDelPlazo(); // se vuelve a comprobar con lo que hay ahora (otra persona pudo haber pagado algo)
  const error = errorDelPlan(plan, pendientes, dispConEfectivo());
  if (error) {
    $("#error-pagos").textContent = error;
    return;
  }
  // Todo se calcula ANTES de registrar nada: cada pago redibuja la pantalla y el plan cambia sobre la marcha.
  const pagos = pagosDelPlan(plan, pendientes, hoy);
  const total = pagos.reduce((suma, p) => suma + p.monto, 0);
  let descuento = null;
  if ($("#descontar")?.checked) {
    // Solo se tocan los lugares usados, para no pisar lo que otra persona haya cargado en los demás. El Efectivo no se descuenta acá:
    // baja solo, porque cada pago hecho con Efectivo queda registrado y la solapa Efectivo lo resta.
    const usados = resumenPlan(plan, dispConEfectivo()).porFuente;
    const despues = disponibleDespuesDePagar(dispConEfectivo(), plan);
    descuento = {};
    for (const f of FUENTES) if (f !== "efectivo" && usados[f].asignado > 0) descuento[f] = despues[f];
    if (!Object.keys(descuento).length) descuento = null;
  }
  plan = {};
  escrito = {};
  guardarPlan();
  for (const p of pagos) {
    if (p.gasto.agrupado) pagarRemitosUnificados(p.gasto, p.monto, hoy, p.fuente);
    else {
      registrarPago(p.gasto, p.monto, saldoDe(p.despues));
      guardar(p.despues);
    }
  }
  if (descuento) {
    disp = { ...(disp ?? {}), ...descuento };
    datos.guardarDisponibilidad(descuento).catch(falloAlGuardar);
  }
  dlgPagos.close();
  aviso(`Se registraron ${pagos.length} ${pagos.length === 1 ? "pago" : "pagos"} por ${formatoPesos(total)}.`);
  pintarDisponibilidad();
});

/** Identificador de UN pago: lo comparten todas las partes en que se repartió entre varios remitos (así el detalle de pagos lo muestra como uno solo). */
const nuevoPagoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Un pago del planificador a "Remitos Copani - fecha": se reparte entre sus remitos (del más antiguo al más reciente), todos juntos o ninguno. */
function pagarRemitosUnificados(grupo, monto, hoy, fuente) {
  const detalles = remitosDe(unicos.filter((g) => grupo.remitoIds.includes(g.id)));
  const r = repartirPago(detalles, { monto, fecha: hoy, fuente, pagoId: nuevoPagoId() }); // el plan no deja pagar más que el saldo: no hay excedente
  for (const p of r.partes) registrarPago(p.antes, p.parte, p.saldo, p.saldoAntes);
  datos.guardarVarios(r.partes.map((p) => p.gasto)).catch(falloAlGuardar);
}

// ---- Efectivo --------------------------------------------------------------------------------
// Ver docs/vista-efectivo.js (cómo se ve) y "Efectivo" en docs/logica.js (las cuentas). El saldo sale de: saldo inicial + ingresos cargados
// - egresos cargados - pagos en efectivo de los gastos (esos NO se cargan: ya están en los pagos de cada gasto).

function pintarEfectivo() {
  const estado = errorEfectivo?.code === "permission-denied" ? "sin-permiso" : efectivoListo() ? "listo" : "cargando";
  contenido.innerHTML = htmlEfectivo({ resumen: efectivo, mes: mesEfectivo, hoy: hoyISO(), estado });
}

/** Abre el cuadro para cargar un movimiento nuevo (de un tipo) o corregir uno existente (por su id). */
function abrirEfectivo(tipo, id = null) {
  const movimiento = id ? movimientosEfectivo.find((m) => m.id === id) : null;
  if (id && !movimiento) return aviso("No se encontró ese movimiento. Puede que lo haya borrado otra persona.");
  $("#efectivo-cuerpo").innerHTML = htmlFormMovimiento({ movimiento, tipo, hoy: hoyISO() });
  if (!dlgEfectivo.open) dlgEfectivo.showModal();
}

contenido.addEventListener("click", (ev) => {
  if (pestana === "disponibilidad" && ev.target.closest('[data-ir="efectivo"]')) { // "Ver" junto al Efectivo de Disponibilidad
    pestana = "efectivo";
    escrito = {};
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (pestana !== "efectivo") return;
  const boton = ev.target.closest("[data-efe]");
  if (!boton) return;
  if (boton.dataset.efe === "editar") abrirEfectivo(null, boton.dataset.mid);
  else abrirEfectivo(boton.dataset.efe);
});

contenido.addEventListener("change", (ev) => {
  if (ev.target.id !== "sel-mes-efectivo") return;
  mesEfectivo = ev.target.value;
  pintarEfectivo();
});

dlgEfectivo.addEventListener("click", (ev) => {
  const boton = ev.target.closest("[data-efe]");
  if (!boton) return;
  if (boton.dataset.efe === "cancelar") return dlgEfectivo.close();
  if (boton.dataset.efe === "eliminar") {
    const id = boton.closest("form")?.dataset.mid;
    const m = movimientosEfectivo.find((x) => x.id === id);
    if (!m) return dlgEfectivo.close();
    if (!confirm(`¿Eliminar este ${m.tipo === "ingreso" ? "ingreso" : "egreso"} de ${formatoPesos(m.monto)} (“${m.concepto}”)? El efectivo disponible se recalcula. No se puede deshacer.`)) return;
    datos.borrarMovimientoEfectivo(m.id).catch(falloAlGuardar);
    dlgEfectivo.close();
    aviso("Movimiento eliminado.");
  }
});

// Mientras se escribe el monto se muestra cómo se lee (para no equivocarse con la coma y el punto).
dlgEfectivo.addEventListener("input", (ev) => {
  const t = ev.target;
  const vista = t.dataset?.vista && dlgEfectivo.querySelector(`[data-vista-de="${t.dataset.vista}"]`);
  if (vista) vista.textContent = textoVistaMonto(t.value);
  const error = $("#error-efectivo");
  if (error) error.textContent = "";
});

dlgEfectivo.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id !== "form-efectivo") return;
  const valores = { fecha: f.fecha.value, tipo: f.tipo.value, monto: parseMonto(f.monto.value), concepto: f.concepto.value };
  const error = validarMovimientoEfectivo(valores, hoyISO());
  if (error) {
    $("#error-efectivo").textContent = error;
    return;
  }
  const id = f.dataset.mid || null;
  let movimiento;
  if (id) {
    const original = movimientosEfectivo.find((m) => m.id === id);
    if (!original) {
      $("#error-efectivo").textContent = "Este movimiento ya no existe: puede que lo haya borrado otra persona.";
      return;
    }
    movimiento = editarMovimientoEfectivo(original, valores);
  } else {
    movimiento = crearMovimientoEfectivo(valores, { por: usuario?.email ?? "" });
  }
  if (mesEfectivo !== "todos") mesEfectivo = mesDe(valores.fecha); // la vista salta al mes del movimiento
  datos.guardarMovimientoEfectivo(movimiento).catch(falloAlGuardar);
  dlgEfectivo.close();
  aviso(textoMovimientoCargado(movimiento));
});

// ---- Configuración ---------------------------------------------------------------------------

// Contacto Copani (Configuración): a quién se le manda el reporte por WhatsApp. Se guarda en ESTE dispositivo.
const CLAVE_CONTACTO = "copani-contacto-v1";

function leerContacto() {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CONTACTO) ?? "null");
    return { nombre: String(c?.nombre ?? ""), whapp: String(c?.whapp ?? "") };
  } catch {
    return { nombre: "", whapp: "" };
  }
}

function guardarContactoLocal(contacto) {
  try {
    localStorage.setItem(CLAVE_CONTACTO, JSON.stringify(contacto));
    return true;
  } catch {
    return false;
  }
}

function pintarConfig() {
  $("#config-cuerpo").innerHTML = htmlConfig({
    contacto: leerContacto(),
    modo: datos.modo,
    email: usuario?.email ?? "",
    puedeCambiarEmail: puedeCambiarEmail === true,
    version: { numero: NUMERO, fecha: FECHA },
    estadoVersion: estadoVersionActual(),
    estadoNotif,
  });
}

$("#btn-config").addEventListener("click", () => {
  pintarConfig();
  dlgConfig.showModal();
  buscarActualizacion({ forzar: true }); // para que "Acerca de" diga si está al día
  notif?.estado().then((e) => { estadoNotif = e; pintarEstadoNotif(); }).catch(() => {}); // por si cambió el permiso en los ajustes
});

function mensajeCambioCuenta(e) {
  switch (e?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "La contraseña actual no es correcta.";
    case "auth/weak-password":
      return "La contraseña nueva es muy débil: usá al menos 6 caracteres.";
    case "auth/email-already-in-use":
      return "Ese email ya lo usa otra cuenta.";
    case "auth/invalid-email":
      return "El email nuevo no es válido.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Esperá unos minutos y probá de nuevo.";
    case "auth/network-request-failed":
      return "No hay conexión. Probá de nuevo.";
    case "auth/requires-recent-login":
    case "auth/user-token-expired":
    case "auth/no-current-user":
      return "Por seguridad, cerrá sesión, volvé a ingresar y probá de nuevo.";
    case "auth/operation-not-allowed":
      return "Firebase no permite este cambio (Authentication → Configuración de la consola).";
    default:
      return `No se pudo hacer el cambio (${e?.code ?? e?.message ?? "error desconocido"}). Probá de nuevo.`;
  }
}

dlgConfig.addEventListener("click", (ev) => {
  const accion = ev.target.closest("[data-config]")?.dataset.config;
  if (accion === "cerrar") dlgConfig.close();
  if (accion === "salir") {
    dlgConfig.close();
    datos.salir();
  }
  if (accion === "buscar") buscarActualizacion({ forzar: true });
  if (accion === "notif-probar") {
    notif?.probar().catch((e) => {
      console.error(e);
      aviso("No se pudo mostrar la notificación de prueba.");
    });
  }
  if (accion === "actualizar") actualizarYa([ev.target.closest("[data-config]")]);
});

dlgConfig.addEventListener("change", async (ev) => {
  if (ev.target.dataset?.config !== "notif" || !notif) return;
  if (ev.target.checked) {
    await activarNotificaciones();
  } else {
    try {
      estadoNotif = await notif.desactivar();
    } catch (e) {
      console.error(e);
      aviso("No se pudieron apagar las notificaciones. Probá de nuevo.");
    }
    pintarEstadoNotif();
  }
});

dlgConfig.addEventListener("input", (ev) => {
  if (ev.target.name === "whapp") $("#vista-whapp").textContent = textoVistaWhapp(ev.target.value);
  if (ev.target.form?.id === "form-contacto") {
    $("#error-contacto").textContent = "";
    $("#ok-contacto").textContent = "";
  }
});

dlgConfig.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id === "form-contacto") {
    const contacto = { nombre: f.nombre.value.trim(), whapp: f.whapp.value.trim() };
    const error = validarContacto(contacto);
    $("#ok-contacto").textContent = "";
    if (error) {
      $("#error-contacto").textContent = error;
      return;
    }
    if (!guardarContactoLocal(contacto)) {
      $("#error-contacto").textContent = "No se pudo guardar en este dispositivo (¿navegación privada?).";
      return;
    }
    $("#error-contacto").textContent = "";
    $("#ok-contacto").textContent = contacto.nombre ? `Listo: el reporte se le manda a ${contacto.nombre}.` : "Contacto borrado.";
    return;
  }
  const boton = f.querySelector("button.primario");

  if (f.id === "form-clave") {
    const error = $("#error-clave");
    const ok = $("#ok-clave");
    error.textContent = "";
    ok.textContent = "";
    if (!f.actual.value || !f.nueva.value || !f.repetir.value) error.textContent = "Completá los tres campos.";
    else if (f.nueva.value.length < 6) error.textContent = "La contraseña nueva tiene que tener al menos 6 caracteres.";
    else if (f.nueva.value !== f.repetir.value) error.textContent = "Las contraseñas nuevas no coinciden.";
    else if (f.nueva.value === f.actual.value) error.textContent = "La contraseña nueva tiene que ser distinta de la actual.";
    if (error.textContent) return;
    boton.disabled = true;
    try {
      await datos.cambiarClave(f.actual.value, f.nueva.value);
      f.reset();
      ok.textContent = "Listo: cambiaste tu contraseña. La próxima vez ingresá con la nueva.";
    } catch (e) {
      console.error(e);
      error.textContent = mensajeCambioCuenta(e);
    } finally {
      boton.disabled = false;
    }
  }

  if (f.id === "form-email") {
    const error = $("#error-email");
    const ok = $("#ok-email");
    error.textContent = "";
    ok.textContent = "";
    const nuevo = f.nuevo.value.trim();
    if (!nuevo || !f.clave.value) error.textContent = "Completá el email nuevo y tu contraseña.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevo)) error.textContent = "El email nuevo no es válido.";
    else if (nuevo.toLowerCase() === (usuario?.email ?? "").toLowerCase()) error.textContent = "Ese ya es tu email de ingreso.";
    if (error.textContent) return;
    boton.disabled = true;
    try {
      await datos.pedirCambioEmail(f.clave.value, nuevo);
      f.reset();
      ok.textContent = `Te enviamos un mail a ${nuevo}. Abrí el link que trae para confirmar el cambio (revisá también spam). Hasta entonces seguís ingresando con ${usuario?.email ?? "tu email de siempre"}.`;
    } catch (e) {
      console.error(e);
      error.textContent = mensajeCambioCuenta(e);
    } finally {
      boton.disabled = false;
    }
  }
});

// ---- Notificaciones --------------------------------------------------------------------------
// Ver docs/notificaciones.js. Por defecto están ACTIVAS: al ingresar, si falta el permiso de este dispositivo, un cartel
// lo ofrece (el navegador exige un toque de la persona para pedirlo). En Configuración se pueden apagar y encender.

const avisoNotif = $("#aviso-notif");

function pintarAvisoNotif() {
  avisoNotif.hidden = !(notif && estadoNotif.tipo === "por-activar" && !notif.estaPospuesta());
}

/** Actualiza la sección "Notificaciones" de Configuración (si el cuadro está abierto) y el cartel. */
function pintarEstadoNotif() {
  const lugar = $("#cfg-notif");
  if (lugar) lugar.innerHTML = htmlNotificaciones(estadoNotif);
  pintarAvisoNotif();
}

async function iniciarNotificaciones() {
  if (!notif) return pintarAvisoNotif();
  const actual = notif; // por si cambia la sesión mientras se espera
  try {
    estadoNotif = await actual.iniciar();
  } catch (e) {
    console.error(e);
    errorNotif = e;
    estadoNotif = await actual.estado().catch(() => ({ tipo: "por-activar" }));
    render();
  }
  if (notif === actual) pintarEstadoNotif();
}

/** Activar (desde el cartel o desde Configuración): hay que llamarla desde un toque de la persona. */
async function activarNotificaciones() {
  if (!notif) return;
  try {
    estadoNotif = await notif.activar();
    errorNotif = null;
    render();
  } catch (e) {
    console.error(e);
    errorNotif = e;
    estadoNotif = await notif.estado().catch(() => ({ tipo: "por-activar" }));
    aviso(e?.code === "permission-denied"
      ? "No se pudieron activar: falta actualizar las reglas de Firebase."
      : "No se pudieron activar las notificaciones. Probá de nuevo.");
    render();
  }
  pintarEstadoNotif();
}

$("#btn-notif-activar").addEventListener("click", activarNotificaciones);
$("#btn-notif-luego").addEventListener("click", () => {
  notif?.posponer();
  pintarAvisoNotif();
});

// ---- Deuda Copani ----------------------------------------------------------------------------
// Ver docs/vista-deuda.js (cómo se ve) y "Deuda Copani" en docs/logica.js (las cuentas). Un remito es un gasto común con
// `remito` y `fechaRemito`: se guarda en la colección de gastos (por eso también sale en Gastos con su vencimiento).

function pintarDeuda() {
  // Mientras se escribe en el buscador de remitos, el campo no pierde el foco ni el cursor al redibujar.
  const activo = document.activeElement;
  const enBuscador = activo?.id === "buscar-remito";
  let cursor = null;
  try { cursor = activo?.selectionStart ?? null; } catch { cursor = null; }

  contenido.innerHTML = htmlDeuda({ deuda, detalles: remitosDe(unicos), busqueda: busquedaRemitos, abiertos: remitosAbiertos, hoy: hoyISO(), filtro: filtroRemitos });

  if (enBuscador) {
    const campo = $("#buscar-remito");
    campo?.focus({ preventScroll: true });
    try { if (cursor !== null) campo?.setSelectionRange(cursor, cursor); } catch { /* sin cursor */ }
  }
}

/** Redibuja solo la lista de remitos (se usa mientras se escribe en el buscador). */
function pintarListaRemitos() {
  const detalles = remitosDe(unicos);
  const lista = contenido.querySelector('[data-vivo="remitos"]');
  if (lista) lista.innerHTML = htmlListaRemitos(detalles, { busqueda: busquedaRemitos, abiertos: remitosAbiertos, hoy: hoyISO(), filtro: filtroRemitos });
}

const remitoPorId = (id) => unicos.find((g) => g.id === id && esRemito(g));

/**
 * Abre el cuadro con el formulario que corresponda ("deuda", "remito", "pago" o "pago-editar"). `id` es el remito (para "remito" y para elegir con
 * cuál arrancar un "pago") o, en "pago-editar", la clave del pago que se corrige (`claveDePagoRemito`).
 */
function abrirDeuda(tipo, id = null) {
  const hoy = hoyISO();
  const detalles = remitosDe(unicos);
  let html;
  if (tipo === "deuda") {
    html = htmlFormDeuda({ deuda, hoy });
  } else if (tipo === "remito") {
    const g = id ? remitoPorId(id) : null;
    if (id && !g) return aviso("No se encontró ese remito. Puede que lo haya borrado otra persona.");
    html = htmlFormRemito({ detalle: g ? detalles.find((d) => d.id === g.id) : null, hoy });
  } else if (tipo === "pago-editar") {
    const pago = pagoDeRemitos(unicos, id);
    if (!pago) return aviso("No se encontró ese pago. Puede que lo haya borrado otra persona.");
    html = htmlFormPago({ detalles: remitosSinPago(unicos, id), hoy, pago }); // se vuelve a repartir sobre los remitos SIN ese pago
  } else {
    if (!detalles.length) return aviso("Primero cargá un remito.");
    html = htmlFormPago({ detalles, idSel: id, hoy });
  }
  $("#deuda-cuerpo").innerHTML = html;
  if (!dlgDeuda.open) dlgDeuda.showModal();
  if (tipo === "pago" || tipo === "pago-editar") actualizarVistaPago();
}

/**
 * Lo que dice debajo del monto del pago: cómo se reparte entre los remitos y cuánto baja la deuda (o, si se imputa a la deuda, que los remitos
 * quedan igual). También muestra u oculta "Empezar por" (solo si va a los remitos) y "Cómo se pagó" (solo si es un pago, no una devolución).
 * Al editar un pago se calcula sobre los remitos SIN ese pago.
 */
function actualizarVistaPago() {
  const f = $("#form-pago-remito");
  if (!f) return;
  const tipo = f.tipo.value;
  const destino = f.destino.value;
  const detalles = f.dataset.clave ? remitosSinPago(unicos, f.dataset.clave) : remitosDe(unicos);
  $("#vista-pago").innerHTML = htmlVistaPago(detalles, parseMonto(f.monto.value), destino === "deuda" ? null : f.empezar.value || null, { tipo, destino });
  $("#campo-empezar").hidden = destino === "deuda";
  $("#campo-forma").hidden = tipo === "devolucion";
  $("#btn-guardar-pago").textContent = textoBotonPago({ tipo, editando: Boolean(f.dataset.clave) });
}

contenido.addEventListener("click", (ev) => {
  if (pestana !== "deuda") return;
  const chip = ev.target.closest("[data-filtro-remito]");
  if (chip) {
    filtroRemitos = chip.dataset.filtroRemito;
    return pintarDeuda();
  }
  const boton = ev.target.closest("[data-deuda]");
  if (!boton) return;
  const id = boton.dataset.rid;
  switch (boton.dataset.deuda) {
    case "cargar-deuda": return abrirDeuda("deuda");
    case "cargar-remito": return abrirDeuda("remito");
    case "cargar-pago": return abrirDeuda("pago");
    case "pago-remito": return abrirDeuda("pago", id);
    case "editar-remito": return abrirDeuda("remito", id);
    case "reporte": return descargarReporteDeuda(boton);
    case "enviar-reporte": return enviarReporteContacto(boton);
    case "detalle-pagos": return abrirHistorial("deuda");
    case "editar-pago": return abrirDeuda("pago-editar", boton.dataset.clave);
    case "eliminar-pago": return eliminarPagoDeuda(boton.dataset.clave);
    case "detalle":
      if (remitosAbiertos.has(id)) remitosAbiertos.delete(id);
      else remitosAbiertos.add(id);
      return pintarDeuda();
    case "quitar-pago": {
      const g = remitoPorId(id);
      if (g) guardar(quitarPago(g, Number(boton.dataset.indice)));
      return;
    }
    case "eliminar-remito": {
      const g = remitoPorId(id);
      if (!g) return;
      // Lo que bajó la deuda y estaba anotado en este remito (no es del remito) se pasa al remito más nuevo que quede: eliminarlo no cambia la deuda.
      const { cambiados, perdido } = eliminarRemitoConservandoBajas(unicos, g.id);
      const textoDeuda = perdido > 0 ? ` Además, ${formatoPesosCentavos(perdido)} que bajaron la deuda dejarán de contar (la deuda sube), porque no queda otro remito donde conservarlos.` : "";
      if (confirm(`¿Eliminar el remito ${g.remito}? También se borra de Gastos, con todos sus pagos.${textoDeuda} No se puede deshacer.`)) {
        remitosAbiertos.delete(id);
        (cambiados.length ? datos.guardarVariosYBorrar(cambiados, g.id) : datos.borrar(g.id)).catch(falloAlGuardar);
      }
      return;
    }
    default:
  }
});

contenido.addEventListener("input", (ev) => {
  if (ev.target.id !== "buscar-remito") return;
  busquedaRemitos = ev.target.value;
  pintarListaRemitos();
});

dlgDeuda.addEventListener("click", (ev) => {
  if (ev.target.closest('[data-deuda="cancelar"]')) dlgDeuda.close();
  if (ev.target.closest('[data-deuda="vence-habitual"]')) { // vuelve al plazo habitual (7 días)
    const f = $("#form-remito");
    f.vence.dataset.propio = "0";
    if (f.fecha.value) f.vence.value = sumarDias(f.fecha.value, DIAS_VENCIMIENTO_REMITO);
    ajustarVencimiento(f.vence);
  }
});

// Mientras se escribe un monto se muestra cómo se lee (para no equivocarse con la coma y el punto).
dlgDeuda.addEventListener("input", (ev) => {
  const t = ev.target;
  const vista = t.dataset?.vista && dlgDeuda.querySelector(`[data-vista-de="${t.dataset.vista}"]`);
  if (vista) vista.textContent = textoVistaMonto(t.value);
  for (const error of dlgDeuda.querySelectorAll(".error")) error.textContent = "";
  if (t.form?.id === "form-pago-remito") actualizarVistaPago();
  if (t.form?.id === "form-remito") ajustarVencimiento(t);
});

/**
 * En el formulario del remito: al cambiar la fecha del remito el vencimiento se mueve con ella (fecha + 7 días) mientras no se haya
 * fijado a mano; al elegir un vencimiento propio queda fijo. Debajo se dice el plazo resultante.
 */
function ajustarVencimiento(campo) {
  const f = campo.form;
  if (campo.name === "fecha" && f.vence.dataset.propio !== "1" && f.fecha.value) {
    f.vence.value = sumarDias(f.fecha.value, DIAS_VENCIMIENTO_REMITO);
  } else if (campo.name === "vence") {
    f.vence.dataset.propio = f.fecha.value && f.vence.value && f.vence.value !== sumarDias(f.fecha.value, DIAS_VENCIMIENTO_REMITO) ? "1" : "0";
  }
  const propio = f.vence.dataset.propio === "1";
  const volver = f.querySelector('[data-deuda="vence-habitual"]');
  if (volver) volver.hidden = !propio;
  $("#vista-vence").textContent = textoPlazoRemito(f.fecha.value, f.vence.value);
}
dlgDeuda.addEventListener("change", (ev) => {
  if (ev.target.form?.id === "form-pago-remito" && ["empezar", "tipo", "destino"].includes(ev.target.name)) actualizarVistaPago();
});

dlgDeuda.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id === "form-deuda") return guardarDeudaCongelada(f);
  if (f.id === "form-remito") return guardarRemito(f);
  if (f.id === "form-pago-remito") return guardarPagoDeuda(f);
});

function guardarDeudaCongelada(f) {
  const nueva = { monto: parseMonto(f.monto.value), fecha: f.fecha.value };
  const error = validarDeuda(nueva);
  if (error) {
    $("#error-deuda").textContent = error;
    return;
  }
  datos.guardarDeuda(nueva).catch(falloAlGuardar);
  dlgDeuda.close();
  aviso(`Deuda cargada: ${formatoPesosCentavos(nueva.monto)} al ${formatoFecha(nueva.fecha)}.`);
}

function guardarRemito(f) {
  const id = f.dataset.rid || null;
  const entrada = { nro: f.nro.value, fecha: f.fecha.value, importe: parseMonto(f.importe.value), vence: f.vence.value };
  const error = validarRemito(entrada, unicos.filter(esRemito), id);
  if (error) {
    $("#error-remito").textContent = error;
    return;
  }
  if (id) {
    const g = remitoPorId(id);
    if (!g) {
      dlgDeuda.close();
      return aviso("No se encontró ese remito. Puede que lo haya borrado otra persona.");
    }
    datos.guardar(editarRemito(g, entrada)).catch(falloAlGuardar);
    aviso("Remito actualizado.");
  } else {
    datos.guardar(crearRemito(entrada, new Date().toISOString())).catch(falloAlGuardar);
    aviso(`Remito cargado: vence el ${formatoFecha(entrada.vence)} y ya figura en Gastos como “A pagar”.`);
  }
  dlgDeuda.close();
}

function guardarPagoDeuda(f) {
  const clave = f.dataset.clave || null; // con clave se está EDITANDO un pago que ya existe
  const tipo = f.tipo.value;
  const destino = f.destino.value;
  const pago = { monto: parseMonto(f.monto.value), fecha: f.fecha.value, forma: tipo === "devolucion" ? "" : f.forma.value, nota: f.nota.value, tipo, destino };
  const empezarPor = destino === "deuda" ? null : f.empezar.value || null;
  if (clave) return guardarPagoEditado(f, clave, pago, empezarPor);
  const detalles = remitosDe(unicos);
  const error = validarPagoDeuda(pago, detalles);
  if (error) {
    $("#error-pago-remito").textContent = error;
    return;
  }
  // Todo se calcula antes de guardar: al guardar, la pantalla se redibuja con los remitos ya cambiados.
  const r = repartirPago(detalles, { ...pago, pagoId: nuevoPagoId() }, empezarPor);
  // Una devolución de mercadería no es un pago: no deja aviso de "Pago registrado". Un pago deja un aviso por remito tocado.
  if (tipo === "pago") for (const p of r.partes) registrarPago(p.antes, p.parte, p.saldo, p.saldoAntes);
  datos.guardarVarios(r.partes.map((p) => p.gasto)).catch(falloAlGuardar); // todos los remitos juntos, o ninguno
  dlgDeuda.close();
  aviso(textoPagoCargado(pago, r));
}

/** Guarda los cambios de un pago ya cargado: se sacan todas sus partes y se vuelve a repartir (todo junto, o nada). No deja aviso de pago nuevo. */
function guardarPagoEditado(f, clave, pago, empezarPor) {
  if (!pagoDeRemitos(unicos, clave)) {
    dlgDeuda.close();
    return aviso("No se encontró ese pago. Puede que lo haya borrado otra persona.");
  }
  const r = editarPagoDeRemitos(unicos, clave, pago, { empezarPor, pagoId: f.dataset.pagoId || nuevoPagoId() });
  if (r.error) {
    $("#error-pago-remito").textContent = r.error;
    return;
  }
  datos.guardarVarios(r.gastos).catch(falloAlGuardar);
  dlgDeuda.close();
  aviso(`${pago.tipo === "devolucion" ? "Devolución corregida" : "Pago corregido"}. ${textoPagoCargado(pago, r.reparto)}`);
}

/** Elimina un pago entero (todas sus partes en los remitos) después de confirmar. */
function eliminarPagoDeuda(clave) {
  const p = pagoDeRemitos(unicos, clave);
  if (!p) return aviso("No se encontró ese pago. Puede que lo haya borrado otra persona.");
  const que = p.tipo === "devolucion" ? "la devolución" : "el pago";
  const efecto = p.destino === "deuda"
    ? "La deuda vuelve a subir ese monto; los remitos no cambian."
    : `Los remitos ${p.remitos.join(", ")} vuelven a tener el saldo de antes del pago (y la deuda, si el pago la había bajado, vuelve a subir).`;
  if (!confirm(`¿Eliminar ${que} del ${formatoFecha(p.fecha)} de ${formatoPesosCentavos(p.monto)}? ${efecto} No se puede deshacer.`)) return;
  datos.guardarVarios(eliminarPagoDeRemitos(unicos, clave)).catch(falloAlGuardar);
  aviso(`${p.tipo === "devolucion" ? "Devolución eliminada" : "Pago eliminado"}.`);
}

/** "Extraer reporte": arma el PDF con lo que hay en este momento (deuda, remitos y pagos) y lo descarga o lo comparte. */
async function descargarReporteDeuda(boton) {
  boton.disabled = true;
  try {
    const ahora = new Date();
    const bytes = crearReporteDeudaPdf({ deuda, detalles: remitosDe(unicos), ahora });
    await entregarArchivo(nombreArchivoReporteDeuda(ahora), bytes, TIPO_PDF);
  } catch (e) {
    console.error(e);
    aviso("No se pudo armar el PDF. Probá de nuevo.");
  } finally {
    boton.disabled = false;
  }
}

/**
 * "Enviar a Contacto Copani": arma el PDF y lo manda por WhatsApp con el mensaje "Hola {nombre} te paso el reporte al día de hoy".
 * WhatsApp no deja que una página elija el chat cuando lleva un archivo adjunto: con "Compartir" se abre la lista de apps, se elige
 * WhatsApp y ahí el chat del contacto (el PDF y el mensaje ya vienen cargados). Donde el navegador no puede compartir archivos
 * (computadora, navegadores viejos) se descarga el PDF y se abre el chat del contacto con el mensaje escrito, para adjuntarlo.
 */
async function enviarReporteContacto(boton) {
  const contacto = leerContacto();
  const numero = normalizarWhatsApp(contacto.whapp);
  if (!contacto.nombre.trim() || !numero) {
    aviso("Primero cargá el Contacto Copani (nombre y WhatsApp) en Configuración.");
    pintarConfig();
    if (!dlgConfig.open) dlgConfig.showModal();
    setTimeout(() => $("#form-contacto [name=\"nombre\"]")?.focus(), 60);
    return;
  }
  boton.disabled = true;
  try {
    const ahora = new Date();
    const archivo = new File([crearReporteDeudaPdf({ deuda, detalles: remitosDe(unicos), ahora })], nombreArchivoReporteDeuda(ahora), { type: TIPO_PDF });
    const mensaje = mensajeReporteCopani(contacto.nombre);
    let copiado = false;
    // WhatsApp a veces descarta el texto cuando se comparte un archivo: el mensaje queda copiado para pegarlo.
    navigator.clipboard?.writeText(mensaje).then(() => { copiado = true; }, () => {});
    if (navigator.canShare?.({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], text: mensaje, title: archivo.name });
        aviso(`Elegí WhatsApp y el chat de ${contacto.nombre}.${copiado ? " Si el mensaje no aparece, pegalo: quedó copiado." : ""}`);
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // se cerró la lista de apps: no es un error
        console.error(e); // si Compartir falla por otro motivo, se prueba el camino de abajo
      }
    }
    descargarArchivo(archivo);
    window.open(enlaceWhatsApp(numero, mensaje), "_blank", "noopener");
    aviso(`Se descargó el PDF y se abrió el chat de ${contacto.nombre} con el mensaje. Adjuntá el PDF (clip → Documento).`);
  } catch (e) {
    console.error(e);
    aviso("No se pudo armar el reporte. Probá de nuevo.");
  } finally {
    boton.disabled = false;
  }
}

// ---- Lupa: buscar y filtrar por rubro ------------------------------------------------------

$("#btn-buscar").addEventListener("click", () => {
  buscando = !buscando;
  $("#btn-buscar").setAttribute("aria-expanded", String(buscando));
  if (!buscando) {
    // Al cerrar la lupa se borra la búsqueda, para no dejar gastos ocultos sin que se note.
    busqueda = "";
    rubroSel = "";
    $("#buscar").value = "";
    $("#sel-rubro").value = "";
  }
  render();
  if (buscando) $("#buscar").focus();
});

$("#buscar").addEventListener("input", (ev) => {
  busqueda = ev.target.value;
  render();
});

$("#sel-rubro").addEventListener("change", (ev) => {
  rubroSel = ev.target.value;
  render();
});

iniciar();
