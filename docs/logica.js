// Reglas de la app de gastos. No toca la pantalla ni la base de datos: se prueba con `npm test`.
// Montos: pesos enteros (sin decimales). Fechas: texto "aaaa-mm-dd".

/** Estados que se eligen a mano. "Vencido" no se elige: se calcula según la fecha de pago. */
export const ESTADOS = ["estimado", "a_pagar", "pagado"];

export const ETIQUETAS = {
  estimado: "Estimado",
  a_pagar: "A pagar",
  pagado: "Pagado",
  vencido: "Vencido",
};

/** Formas de pago de un gasto (es opcional: un gasto puede estar "sin definir"). */
export const FORMAS_PAGO = ["manual_mp", "debito_mp", "manual_galicia", "debito_galicia", "efectivo"];

export const ETIQUETAS_FORMA = {
  manual_mp: "Manual - MP",
  debito_mp: "Débito Automático - MP",
  manual_galicia: "Manual - Galicia",
  debito_galicia: "Débito Automático - Galicia",
  efectivo: "Efectivo",
};

export function etiquetaForma(clave) {
  return ETIQUETAS_FORMA[clave] ?? "Sin definir";
}

/** Rubros de un gasto (opcional: un gasto puede estar "sin rubro"). */
// OJO: la clave (izquierda) es lo que se guarda en la base y NO se cambia nunca, para no perder el rubro de
// los gastos ya cargados. Lo que se ve en pantalla es la etiqueta (derecha), que sí se puede renombrar.
export const RUBROS = [
  "productos", "servicio", "alquiler", "compra_insumos", "tarjeta", "gasto_bancario", "impuesto",
  "socios", "prestamos", "empleados",
];

export const ETIQUETAS_RUBRO = {
  productos: "Productos",
  servicio: "Servicios",
  alquiler: "Alquiler",
  compra_insumos: "Compra insumos",
  tarjeta: "Tarjeta",
  gasto_bancario: "Gastos Bancarios",
  impuesto: "Impuesto",
  socios: "Socios",
  prestamos: "Préstamos",
  empleados: "Empleados",
};

export function etiquetaRubro(clave) {
  return ETIQUETAS_RUBRO[clave] ?? "Sin rubro";
}

/** Claves de los rubros en orden alfabético por su nombre (sin importar tildes ni mayúsculas), para los desplegables. */
export function rubrosOrdenados() {
  const nombre = (clave) => normalizar(etiquetaRubro(clave));
  return [...RUBROS].sort((a, b) => (nombre(a) < nombre(b) ? -1 : nombre(a) > nombre(b) ? 1 : 0));
}

/** Valor especial del filtro por rubro para ver los gastos que todavía no tienen rubro. */
export const SIN_RUBRO = "__sin";

/** Fecha de hoy como "aaaa-mm-dd" en hora local. */
export function hoyISO(ahora = new Date()) {
  const mes = String(ahora.getMonth() + 1).padStart(2, "0");
  const dia = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

export function fechaValida(texto) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto ?? "")) return false;
  const [a, m, d] = texto.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

// ---- Montos con centavos -------------------------------------------------------------------
// Los montos son números con hasta 2 decimales (un remito puede ser $ 1.077.271,20). Toda suma se redondea a centavos
// para que 0,1 + 0,2 dé 0,3 y no 0,30000000000000004.

/** Redondea a centavos. */
export const aCentavos = (n) => Math.round(n * 100) / 100;

/** ¿Es un monto válido? Número finito, no negativo y con hasta 2 decimales. */
export function esMonto(n) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && aCentavos(n) === n;
}

/** 1234567.5 -> "1.234.567,50"; 1500 -> "1.500" (los decimales solo si hay centavos). Sin el signo $. */
export function numeroConComa(n, { siempreDecimales = false } = {}) {
  const c = aCentavos(n);
  const [entero, dec] = Math.abs(c).toFixed(2).split(".");
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${c < 0 ? "-" : ""}${miles}${dec === "00" && !siempreDecimales ? "" : `,${dec}`}`;
}

// ---- Pagos y saldo -------------------------------------------------------------------------

/**
 * Suma de los pagos parciales registrados. Un pago de un remito que se imputó a la DEUDA congelada (`destino: "deuda"`, ver "Deuda
 * Copani") no baja el saldo del remito: baja la deuda, así que no entra en esta suma.
 */
export function totalPagos(gasto) {
  return aCentavos((gasto.pagos ?? []).reduce((suma, p) => suma + (p.destino === "deuda" ? 0 : p.monto), 0));
}

export function estaPagado(gasto) {
  return gasto.estado === "pagado";
}

/** Total pagado: si el gasto está en "Pagado" cuenta completo, si no, lo que suman los pagos parciales. */
export function pagadoDe(gasto) {
  return estaPagado(gasto) ? Math.max(gasto.monto, totalPagos(gasto)) : totalPagos(gasto);
}

/** Saldo a pagar: 0 si está pagado; si no, monto menos pagos parciales (nunca negativo). */
export function saldoDe(gasto) {
  return estaPagado(gasto) ? 0 : Math.max(0, aCentavos(gasto.monto - totalPagos(gasto)));
}

/**
 * El importe GRANDE de la tarjeta de un gasto: lo que falta pagar. Con pagos parciales es el saldo (monto - pagado); sin pagos es el
 * monto completo (que es el saldo); un gasto "Pagado" no tiene nada por pagar, así que sigue mostrando su monto (lo que se pagó).
 * `esSaldo` avisa que hubo pagos parciales y el número grande ya no es el monto total (la tarjeta lo aclara debajo).
 */
export function importeDeTarjeta(gasto) {
  if (estaPagado(gasto)) return { importe: gasto.monto, esSaldo: false };
  const esSaldo = totalPagos(gasto) > 0;
  return { importe: esSaldo ? saldoDe(gasto) : gasto.monto, esSaldo };
}

/**
 * Registra un pago parcial (con "cómo se pagó" y nota si vienen: los usan los remitos). Si con eso se completa el monto,
 * el gasto pasa a "Pagado".
 */
export function agregarPago(gasto, pago) {
  const nuevoPago = { fecha: pago.fecha, monto: pago.monto };
  if (pago.forma) nuevoPago.forma = pago.forma;
  if (pago.fuente) nuevoPago.fuente = pago.fuente; // de qué lugar salió la plata (planificador): "mp", "galicia"…
  if (pago.pagoId) nuevoPago.pagoId = pago.pagoId; // el mismo en todas las partes de UN pago repartido entre varios remitos
  if (pago.nota) nuevoPago.nota = pago.nota;
  if (pago.tipo === "devolucion") nuevoPago.tipo = "devolucion"; // devolución de mercadería (no es plata que salió)
  if (pago.destino === "deuda") nuevoPago.destino = "deuda"; // se imputó a la deuda congelada y no al saldo del remito
  const nuevo = { ...gasto, pagos: [...(gasto.pagos ?? []), nuevoPago] };
  if (gasto.monto > 0 && totalPagos(nuevo) >= gasto.monto) nuevo.estado = "pagado";
  return nuevo;
}

/** Quita un pago. Si el gasto estaba "Pagado" solo por haber completado los pagos y deja de estarlo, vuelve a "A pagar". */
export function quitarPago(gasto, indice) {
  const nuevo = { ...gasto, pagos: (gasto.pagos ?? []).filter((_, i) => i !== indice) };
  const estabaCompleto = totalPagos(gasto) >= gasto.monto;
  if (estaPagado(gasto) && estabaCompleto && totalPagos(nuevo) < gasto.monto) nuevo.estado = "a_pagar";
  return nuevo;
}

/**
 * Pasar un gasto a "Pagado" con el botón (o al cargarlo/editarlo): queda anotado UN pago con la fecha de hoy por lo que faltaba
 * (`manual: true`, para distinguirlo de los pagos que se cargan a mano). Así el "Detalle de pagos" sabe cuándo se pagó.
 * Si ya no faltaba nada (monto 0 o todo pagado en parciales) solo cambia el estado.
 */
export function marcarComoPagado(gasto, hoy) {
  const faltaba = montoAlMarcarPagado(gasto);
  const nuevo = { ...gasto, estado: "pagado" };
  if (faltaba > 0) nuevo.pagos = [...(gasto.pagos ?? []), { fecha: hoy, monto: faltaba, manual: true }];
  return nuevo;
}

/** Saca un gasto de "Pagado" (a `estado`): se descarta el pago anotado al marcarlo; los pagos cargados a mano se conservan. */
export function desmarcarPagado(gasto, estado) {
  return { ...gasto, estado, pagos: (gasto.pagos ?? []).filter((p) => !p.manual) };
}

// ---- Estado, vencimiento, totales ----------------------------------------------------------

/** Estado que se muestra: "pagado", "vencido" (no pagado y con fecha anterior a hoy), "a_pagar" o "estimado". */
export function estadoEfectivo(gasto, hoy) {
  if (estaPagado(gasto)) return "pagado";
  if (gasto.fechaPago < hoy) return "vencido";
  return gasto.estado === "a_pagar" ? "a_pagar" : "estimado";
}

const MS_POR_DIA = 86400000;
function aUTC(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return Date.UTC(a, m - 1, d);
}

/** Días desde hoy hasta la fecha (negativo si ya pasó). */
export function diasHasta(fecha, hoy) {
  return Math.round((aUTC(fecha) - aUTC(hoy)) / MS_POR_DIA);
}

/** "Vence hoy", "Vence en 3 días", "Venció hace 2 días". Vacío si el gasto ya está pagado. */
export function textoVencimiento(gasto, hoy) {
  if (estaPagado(gasto)) return "";
  const n = diasHasta(gasto.fechaPago, hoy);
  if (n < 0) return n === -1 ? "Venció ayer" : `Venció hace ${-n} días`;
  if (n === 0) return "Vence hoy";
  if (n === 1) return "Vence mañana";
  return `Vence en ${n} días`;
}

/** ¿Vence hoy y todavía hay que pagarlo? (Uno de hoy que ya está pagado no se resalta.) */
export function venceHoy(gasto, hoy) {
  return gasto.fechaPago === hoy && !estaPagado(gasto);
}

export function totales(gastos, hoy) {
  const r = { pagado: 0, saldo: 0, saldoVencido: 0, cantidadVencidos: 0 };
  for (const g of gastos) {
    r.pagado += pagadoDe(g);
    r.saldo += saldoDe(g);
    if (estadoEfectivo(g, hoy) === "vencido") {
      r.saldoVencido += saldoDe(g);
      r.cantidadVencidos += 1;
    }
  }
  r.pagado = aCentavos(r.pagado);
  r.saldo = aCentavos(r.saldo);
  r.saldoVencido = aCentavos(r.saldoVencido);
  return r;
}

/** Primero los no pagados (la fecha más próxima arriba) y al final los pagados (el más reciente arriba). */
export function ordenar(gastos) {
  return [...gastos].sort((a, b) => {
    const pa = estaPagado(a);
    const pb = estaPagado(b);
    if (pa !== pb) return pa ? 1 : -1;
    const porFecha = a.fechaPago.localeCompare(b.fechaPago);
    if (porFecha !== 0) return pa ? -porFecha : porFecha;
    return a.descripcion.localeCompare(b.descripcion, "es");
  });
}

// ---- Meses ---------------------------------------------------------------------------------
// Un mes se identifica con el texto "aaaa-mm". Se compara como texto: "2026-11" < "2026-12" < "2027-01".

const NOMBRES_MES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** "2026-12-20" -> "2026-12" */
export function mesDe(fechaISO) {
  return fechaISO.slice(0, 7);
}

/** "2026-12" -> "Diciembre 2026" */
export function nombreMes(clave) {
  const [a, m] = clave.split("-").map(Number);
  return `${NOMBRES_MES[m - 1]} ${a}`;
}

const indiceMes = (clave) => {
  const [a, m] = clave.split("-").map(Number);
  return a * 12 + (m - 1);
};
const claveDeIndice = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

/** Meses para elegir: desde el más antiguo hasta el más lejano, sin huecos. Siempre incluye el mes actual y el siguiente. */
export function mesesDisponibles(gastos, hoy, extra = []) {
  const claves = new Set([mesDe(hoy), claveDeIndice(indiceMes(mesDe(hoy)) + 1), ...extra]);
  for (const g of gastos) claves.add(mesDe(g.fechaPago));
  const indices = [...claves].map(indiceMes);
  const lista = [];
  for (let i = Math.min(...indices); i <= Math.max(...indices); i++) lista.push(claveDeIndice(i));
  return lista;
}

/**
 * Gastos que se muestran al elegir un mes: los que vencen en ese mes, más los impagos de meses anteriores
 * ("arrastrados": pasan al mes siguiente, ya vencidos, hasta que se paguen). El arrastre llega hasta el mes
 * actual; en meses futuros solo se ve lo que vence en ese mes.
 * Devuelve [{ gasto, arrastradoDe }] ordenado; `arrastradoDe` es el mes original ("aaaa-mm") o null.
 */
export function gastosDelMes(gastos, mes, hoy) {
  const actual = mesDe(hoy);
  const resultado = [];
  for (const gasto of ordenar(gastos)) {
    const propio = mesDe(gasto.fechaPago);
    if (propio === mes) resultado.push({ gasto, arrastradoDe: null });
    else if (propio < mes && mes <= actual && !estaPagado(gasto)) resultado.push({ gasto, arrastradoDe: propio });
  }
  return resultado;
}

/** Totales de una lista de gastos del mes. Lo arrastrado suma su saldo, pero no lo que ya se pagó en meses anteriores. */
export function totalesDelMes(items, hoy) {
  const r = { pagado: 0, saldo: 0, saldoVencido: 0, cantidadVencidos: 0 };
  for (const { gasto, arrastradoDe } of items) {
    if (!arrastradoDe) r.pagado += pagadoDe(gasto);
    r.saldo += saldoDe(gasto);
    if (estadoEfectivo(gasto, hoy) === "vencido") {
      r.saldoVencido += saldoDe(gasto);
      r.cantidadVencidos += 1;
    }
  }
  return r;
}

// ---- Gastos recurrentes --------------------------------------------------------------------
// Un gasto recurrente ("serie") se repite todos los meses y se guarda UNA sola vez:
//   desde / hasta: primer y último mes ("aaaa-mm"); sin `hasta` sigue indefinidamente.
//   cambios: la plantilla (descripción, monto, día, rubro, forma de pago, estado inicial) vigente desde cada
//            mes en adelante. Editar un mes agrega un cambio que vale para ese mes y los siguientes.
//   meses: lo propio de cada mes: `estado` y `pagos`. Si el mes ya estaba pagado cuando se cambió la
//          plantilla de un mes anterior, guarda además `datos` (copia de lo que se pagó): el pasado no se reescribe.
// Los gastos de cada mes ("instancias") se CALCULAN a partir de la serie, no se guardan: así no se pueden duplicar.

/** Estados con los que puede arrancar un mes nuevo de un gasto recurrente. */
export const ESTADOS_INICIALES = ["estimado", "a_pagar"];

const pad2 = (n) => String(n).padStart(2, "0");

/** "2026-12" -> "2027-01" */
export function siguienteMes(clave) {
  return claveDeIndice(indiceMes(clave) + 1);
}

export function diasDelMes(clave) {
  const [a, m] = clave.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Fecha del día `dia` en ese mes; si el mes es más corto (ej. 31 en febrero) se usa su último día. */
export function fechaDeMes(clave, dia) {
  return `${clave}-${pad2(Math.min(dia, diasDelMes(clave)))}`;
}

/** Plantilla vigente en un mes: la última cuyo `desde` no sea posterior a ese mes. */
export function plantillaDe(serie, mes) {
  let elegida = serie.cambios[0];
  for (const cambio of serie.cambios) if (cambio.desde <= mes) elegida = cambio;
  return elegida;
}

/** El gasto de un mes de la serie, con la forma de un gasto común (más `serieId`, `mes` y `recurrente`). */
export function instanciaDe(serie, mes) {
  const ocurrencia = serie.meses?.[mes];
  const vigente = plantillaDe(serie, mes);
  const datos = ocurrencia?.datos ?? vigente;
  const gasto = {
    id: `${serie.id}~${mes}`,
    serieId: serie.id,
    mes,
    recurrente: true,
    descripcion: datos.descripcion,
    monto: datos.monto,
    fechaPago: fechaDeMes(mes, datos.dia),
    estado: ocurrencia?.estado ?? vigente.estado ?? "estimado",
    pagos: ocurrencia?.pagos ?? [],
  };
  if (datos.rubro) gasto.rubro = datos.rubro;
  if (datos.formaPago) gasto.formaPago = datos.formaPago;
  return gasto;
}

/** Meses de la serie hasta `tope` (o hasta su `hasta`, si termina antes). */
export function mesesDeSerie(serie, tope) {
  const ultimo = serie.hasta && serie.hasta < tope ? serie.hasta : tope;
  const lista = [];
  for (let i = indiceMes(serie.desde); i <= indiceMes(ultimo); i++) lista.push(claveDeIndice(i));
  return lista;
}

/**
 * Todos los gastos que generan las series: desde su primer mes hasta el mes siguiente al actual
 * (así siempre se ve el mes que viene ya armado). Una serie que arranca más adelante muestra al menos su primer mes.
 */
export function expandirRecurrentes(series, hoy) {
  const horizonte = siguienteMes(mesDe(hoy));
  const gastos = [];
  for (const serie of series) {
    const tope = serie.desde > horizonte ? serie.desde : horizonte;
    for (const mes of mesesDeSerie(serie, tope)) gastos.push(instanciaDe(serie, mes));
  }
  return gastos;
}

/** Crea la serie a partir de un gasto: ese gasto es el primer mes y su día de pago se repite cada mes. */
export function crearSerie(gasto) {
  const mes = mesDe(gasto.fechaPago);
  const plantilla = {
    desde: mes,
    descripcion: gasto.descripcion,
    monto: gasto.monto,
    dia: Number(gasto.fechaPago.slice(8, 10)),
    estado: ESTADOS_INICIALES.includes(gasto.estado) ? gasto.estado : "a_pagar",
  };
  if (gasto.rubro) plantilla.rubro = gasto.rubro;
  if (gasto.formaPago) plantilla.formaPago = gasto.formaPago;
  return { desde: mes, cambios: [plantilla], meses: { [mes]: { estado: gasto.estado, pagos: gasto.pagos ?? [] } } };
}

/** Datos de la plantilla sin sus campos de control (para guardarlos como copia en un mes pagado). */
function datosDe(plantilla) {
  const { desde, estado, ...datos } = plantilla;
  return datos;
}

/**
 * Edita un mes de la serie: los datos nuevos valen para ESE mes y los SIGUIENTES (los anteriores no cambian).
 * Los meses siguientes que ya estaban pagados conservan lo que se pagó (se les guarda una copia de los datos).
 * `nuevo` trae descripcion, monto, fechaPago (de ese mes), rubro, formaPago y el estado de ese mes.
 */
export function aplicarEdicion(serie, mes, nuevo) {
  const anterior = plantillaDe(serie, mes);
  const plantilla = {
    desde: mes,
    descripcion: nuevo.descripcion,
    monto: nuevo.monto,
    dia: Number(nuevo.fechaPago.slice(8, 10)),
    estado: ESTADOS_INICIALES.includes(nuevo.estado) ? nuevo.estado : anterior.estado ?? "a_pagar",
  };
  if (nuevo.rubro) plantilla.rubro = nuevo.rubro;
  if (nuevo.formaPago) plantilla.formaPago = nuevo.formaPago;

  const meses = {};
  for (const [m, ocurrencia] of Object.entries(serie.meses ?? {})) {
    meses[m] = ocurrencia;
    if (m > mes && ocurrencia.estado === "pagado" && !ocurrencia.datos) {
      meses[m] = { ...ocurrencia, datos: datosDe(plantillaDe(serie, m)) };
    }
  }
  const actual = { pagos: [], ...(meses[mes] ?? {}), estado: nuevo.estado };
  delete actual.datos;
  if (nuevo.estado === "pagado") actual.datos = datosDe(plantilla);
  meses[mes] = actual;

  return { ...serie, cambios: [...serie.cambios.filter((c) => c.desde < mes), plantilla], meses };
}

/** Guarda el estado y los pagos de un mes. Si deja de estar pagado, vuelve a seguir la plantilla. */
export function conOcurrencia(serie, mes, { estado, pagos }) {
  const ocurrencia = { ...(serie.meses?.[mes] ?? {}), estado, pagos };
  if (estado !== "pagado") delete ocurrencia.datos;
  return { ...serie, meses: { ...serie.meses, [mes]: ocurrencia } };
}

/** Termina la serie: ese mes es el último; los siguientes dejan de aparecer. */
export function dejarDeRepetir(serie, mes) {
  return { ...serie, hasta: mes };
}

// ---- Búsqueda y filtro por rubro -----------------------------------------------------------

/** Minúsculas y sin tildes: "Córdoba" -> "cordoba". */
function normalizar(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * ¿El gasto coincide con lo que se escribió en la lupa? Todas las palabras tienen que aparecer
 * (en cualquier orden) en la descripción, el rubro, la forma de pago o el monto (el total y, si hubo pagos parciales, el saldo
 * que muestra la tarjeta). Sin importar
 * mayúsculas ni tildes. Un texto vacío coincide con todo.
 */
export function coincideBusqueda(gasto, texto) {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const { importe } = importeDeTarjeta(gasto);
  const pajar = normalizar([
    gasto.descripcion,
    etiquetaRubro(gasto.rubro),
    etiquetaForma(gasto.formaPago),
    String(gasto.monto),
    formatoPesos(gasto.monto),
    String(importe), // lo que muestra la tarjeta (con un pago parcial, el saldo): también se encuentra por ese número
    formatoPesos(importe),
    (gasto.remitoNros ?? []).join(" "),
  ].join(" "));
  return palabras.every((p) => pajar.includes(p));
}

/** Filtro por rubro: "" = todos, SIN_RUBRO = los que no tienen rubro, o la clave de un rubro. */
export function coincideRubro(gasto, rubro) {
  if (!rubro) return true;
  if (rubro === SIN_RUBRO) return !gasto.rubro;
  return gasto.rubro === rubro;
}

// ---- Reporte mensual -----------------------------------------------------------------------
// Las "filas" de un mes son los gastos que muestra la pantalla de ese mes (los que vencen en él + los impagos
// arrastrados), ya con su estado calculado. Son datos simples y autosuficientes: se guardan tal cual al cerrar
// el mes (colección `cierres`) y de ahí sale siempre el mismo Excel, aunque después cambie la app.

/** Filas del reporte de un mes: [{ fechaPago, descripcion, rubro?, formaPago?, estado, monto, pagado, saldo, recurrente?, arrastradoDe?, pagos }] */
export function filasDelMes(gastos, mes, hoy) {
  return gastosDelMes(gastos, mes, hoy).map(({ gasto: g, arrastradoDe }) => {
    const fila = {
      fechaPago: g.fechaPago,
      descripcion: g.descripcion,
      estado: estadoEfectivo(g, hoy),
      monto: g.monto,
      pagado: pagadoDe(g),
      saldo: saldoDe(g),
      // `manual` (el pago que se anota al marcar "Pagado") se conserva para que el Excel no lo cuente como pago parcial.
      pagos: (g.pagos ?? []).map((p) => (p.manual ? { fecha: p.fecha, monto: p.monto, manual: true } : { fecha: p.fecha, monto: p.monto })),
    };
    if (g.rubro) fila.rubro = g.rubro;
    if (g.formaPago) fila.formaPago = g.formaPago;
    if (g.recurrente) fila.recurrente = true;
    if (arrastradoDe) fila.arrastradoDe = arrastradoDe;
    return fila;
  });
}

const totalVacio = () => ({ cantidad: 0, monto: 0, pagado: 0, saldo: 0 });
function sumarFila(total, fila) {
  total.cantidad += 1;
  total.monto += fila.monto;
  total.pagado += fila.pagado;
  total.saldo += fila.saldo;
}

/**
 * Totales del reporte (cantidad, monto, pagado y saldo): del mes / arrastrados / total, por estado,
 * por rubro y por forma de pago. Son sumas simples de las filas.
 */
export function resumenDeFilas(filas) {
  const r = {
    delMes: totalVacio(),
    arrastrados: totalVacio(),
    total: totalVacio(),
    porEstado: { estimado: totalVacio(), a_pagar: totalVacio(), vencido: totalVacio(), pagado: totalVacio() },
    porRubro: [],
    porForma: [],
  };
  const rubros = new Map();
  const formas = new Map();
  for (const fila of filas) {
    sumarFila(fila.arrastradoDe ? r.arrastrados : r.delMes, fila);
    sumarFila(r.total, fila);
    sumarFila(r.porEstado[fila.estado], fila);
    const rubro = fila.rubro ?? "";
    if (!rubros.has(rubro)) rubros.set(rubro, totalVacio());
    sumarFila(rubros.get(rubro), fila);
    const forma = fila.formaPago ?? "";
    if (!formas.has(forma)) formas.set(forma, totalVacio());
    sumarFila(formas.get(forma), fila);
  }
  // Rubros por nombre (A-Z) y "Sin rubro" al final; formas de pago en el orden de la app y "Sin definir" al final.
  r.porRubro = [...rubros]
    .map(([clave, total]) => ({ clave, nombre: etiquetaRubro(clave), ...total }))
    .sort((a, b) => (a.clave === "") - (b.clave === "") || (normalizar(a.nombre) < normalizar(b.nombre) ? -1 : 1));
  const ordenForma = (clave) => (clave === "" ? FORMAS_PAGO.length : FORMAS_PAGO.indexOf(clave));
  r.porForma = [...formas]
    .map(([clave, total]) => ({ clave, nombre: etiquetaForma(clave), ...total }))
    .sort((a, b) => ordenForma(a.clave) - ordenForma(b.clave));
  return r;
}

// ---- Eventos de pago (para las notificaciones) ----------------------------------------------
// Cada vez que se registra un pago la app deja un "evento" en la base (colección `eventos`, con su hora). De ahí sale la
// notificación "Pago registrado" / "Cuenta saldada" que manda el programa de envío (automatizacion/).

/** Lo que faltaba pagar de un gasto: el monto que se paga al pasarlo a "Pagado". */
export function montoAlMarcarPagado(gasto) {
  return Math.max(0, aCentavos(gasto.monto - totalPagos(gasto)));
}

/**
 * El evento de un pago: qué gasto, cuánto se pagó y cuánto saldo queda. Es de tipo "saldada" si con ese pago el gasto
 * quedó en 0 (`saldoAntes` es el saldo previo, si se conoce), y "pago" si todavía falta. `enviado: false` hasta que el programa de envío lo avisa. `ahora` es un texto ISO.
 */
export function eventoDePago(gasto, { monto, saldo, ahora, por, saldoAntes }) {
  const evento = {
    // "Cuenta saldada" solo si este pago la deja en 0; un pago de más sobre una cuenta que ya estaba en 0 es un "pago".
    tipo: saldo === 0 && saldoAntes !== 0 ? "saldada" : "pago",
    creadoEn: ahora,
    descripcion: gasto.descripcion,
    fechaPago: gasto.fechaPago,
    montoGasto: gasto.monto,
    monto,
    saldo,
    enviado: false,
  };
  if (por) evento.por = por;
  return evento;
}

// ---- Disponibilidad y pagos ----------------------------------------------------------------
// Solapa "Disponibilidad y Pagos": cuánto hay que pagar HOY, con cuánta plata se cuenta en cada lugar ("fuente") y
// qué gastos se van a pagar con qué fuente. Un PLAN es { [idGasto]: { fuente, monto } }: lo que se piensa pagar hoy.

export const FUENTES = ["mp", "mp_futuro", "galicia", "efectivo"];
export const ETIQUETAS_FUENTE = {
  mp: "Mercado Pago",
  mp_futuro: "Mercado Pago Futuro",
  galicia: "Galicia",
  efectivo: "Efectivo",
};

export function etiquetaFuente(clave) {
  return ETIQUETAS_FUENTE[clave] ?? "Sin definir";
}

// La forma de pago de un gasto sugiere de dónde sale la plata ("Mercado Pago Futuro" no tiene forma de pago propia).
const FUENTE_DE_FORMA = {
  manual_mp: "mp", debito_mp: "mp", manual_galicia: "galicia", debito_galicia: "galicia", efectivo: "efectivo",
};

/** Fuente que corresponde a la forma de pago de un gasto; "" si no tiene o no se puede saber. */
export function fuenteDeFormaPago(formaPago) {
  return FUENTE_DE_FORMA[formaPago] ?? "";
}

/** Los cuatro disponibles como montos >= 0 (lo que falta o no es un número vale 0). */
export function disponiblesDe(disp) {
  const r = {};
  for (const f of FUENTES) {
    const v = disp?.[f];
    r[f] = esMonto(v) && v > 0 ? v : 0;
  }
  return r;
}

/** Suma de lo disponible en todas las fuentes. */
export function totalDisponible(disp) {
  const d = disponiblesDe(disp);
  return aCentavos(FUENTES.reduce((suma, f) => suma + d[f], 0));
}

/** "15.000" -> 15000; vacío -> 0; algo que no es un número -> null. */
export function parseDisponible(texto) {
  const t = String(texto ?? "").trim();
  return t === "" ? 0 : parseMonto(t);
}

/** Plazo (en días) que muestra "Disponibilidad y Pagos" al abrir, y el máximo que se puede elegir (0 = solo hoy). */
export const DIAS_PLAZO_INICIAL = 10;
export const DIAS_PLAZO_MAXIMO = 30;

/** Lo que se escribió o se guardó como plazo -> entero de 0 a 30; si no es un número, el plazo inicial (10). */
export function normalizarDias(valor) {
  const n = valor == null || (typeof valor === "string" && valor.trim() === "") ? NaN : Number(valor);
  if (!Number.isFinite(n)) return DIAS_PLAZO_INICIAL;
  return Math.min(DIAS_PLAZO_MAXIMO, Math.max(0, Math.round(n)));
}

/**
 * Gastos que hay que pagar: los vencidos, los que vencen hoy y, si `dias` > 0, los que vencen en los próximos `dias` días
 * (sin pagar y con saldo). El más atrasado primero. Con `dias` = 0 (por defecto) son los de HOY.
 */
export function gastosAPagar(gastos, hoy, dias = 0) {
  const limite = sumarDias(hoy, Number.isFinite(dias) && dias > 0 ? Math.trunc(dias) : 0);
  return gastos
    .filter((g) => !estaPagado(g) && g.fechaPago <= limite && saldoDe(g) > 0)
    .sort((a, b) => (a.fechaPago < b.fechaPago ? -1 : a.fechaPago > b.fechaPago ? 1 : a.descripcion.localeCompare(b.descripcion, "es")));
}

/**
 * Total a pagar = vencidos (fecha anterior a hoy) + al día (vencen hoy) + por vencer (desde mañana hasta `dias` días
 * adelante), cada grupo con su cantidad y su saldo (monto menos pagos). `hasta` es la última fecha incluida.
 */
export function totalesAPagar(gastos, hoy, dias = 0) {
  const r = {
    total: 0, cantidad: 0, dias: Number.isFinite(dias) && dias > 0 ? Math.trunc(dias) : 0, hasta: hoy,
    vencidos: { cantidad: 0, saldo: 0 }, hoy: { cantidad: 0, saldo: 0 }, porVencer: { cantidad: 0, saldo: 0 },
  };
  r.hasta = sumarDias(hoy, r.dias);
  for (const g of gastosAPagar(gastos, hoy, r.dias)) {
    const grupo = g.fechaPago < hoy ? r.vencidos : g.fechaPago === hoy ? r.hoy : r.porVencer;
    grupo.cantidad += 1;
    grupo.saldo = aCentavos(grupo.saldo + saldoDe(g));
    r.total = aCentavos(r.total + saldoDe(g));
    r.cantidad += 1;
  }
  return r;
}

/** Lo disponible menos el total a pagar: "saldo" si sobra, "faltante" si falta, "justo" si da exacto. */
export function resultadoDisponibilidad(disp, totalAPagar) {
  const disponible = totalDisponible(disp);
  const diferencia = aCentavos(disponible - totalAPagar);
  return { disponible, totalAPagar, diferencia, monto: Math.abs(diferencia), tipo: diferencia > 0 ? "saldo" : diferencia < 0 ? "faltante" : "justo" };
}

/** Cuánto se asigna a cada fuente con lo elegido en el plan y cuánto queda; `faltan` son las fuentes que se pasan. */
export function resumenPlan(plan, disp) {
  const d = disponiblesDe(disp);
  const porFuente = {};
  for (const f of FUENTES) porFuente[f] = { disponible: d[f], asignado: 0, queda: d[f] };
  let seleccionado = 0;
  let cantidad = 0;
  for (const item of Object.values(plan ?? {})) {
    if (!esMonto(item?.monto) || item.monto <= 0) continue;
    seleccionado = aCentavos(seleccionado + item.monto);
    cantidad += 1;
    if (porFuente[item.fuente]) porFuente[item.fuente].asignado = aCentavos(porFuente[item.fuente].asignado + item.monto);
  }
  for (const f of FUENTES) porFuente[f].queda = aCentavos(porFuente[f].disponible - porFuente[f].asignado);
  const disponible = aCentavos(FUENTES.reduce((suma, f) => suma + d[f], 0));
  return { porFuente, seleccionado, cantidad, disponible, queda: aCentavos(disponible - seleccionado), faltan: FUENTES.filter((f) => porFuente[f].queda < 0) };
}

/**
 * Con qué fuente conviene pagar un gasto al tildarlo: la que corresponde a su forma de pago si alcanza; si no, la
 * primera que alcance (con lo ya elegido en el plan); si ninguna alcanza, la propia o la que más tenga (se verá el faltante).
 */
export function fuentePorDefecto(gasto, disp, plan = {}) {
  const resto = resumenPlan(plan, disp).porFuente;
  const necesario = saldoDe(gasto);
  const propia = fuenteDeFormaPago(gasto.formaPago);
  const candidatas = [...new Set([propia, ...FUENTES].filter(Boolean))];
  const alcanza = candidatas.find((f) => resto[f].queda >= necesario);
  if (alcanza) return alcanza;
  if (propia) return propia;
  return FUENTES.reduce((mejor, f) => (resto[f].queda > resto[mejor].queda ? f : mejor), FUENTES[0]);
}

/**
 * Sugerencia: va del gasto más atrasado al más reciente y paga cada uno completo con la fuente que le corresponde
 * (o con otra que alcance) mientras haya plata; los que no entran en ninguna fuente quedan afuera.
 * `pendientes` es lo que devuelve gastosAPagar (ya ordenado).
 */
export function sugerirPlan(pendientes, disp) {
  const plan = {};
  for (const g of pendientes) {
    const necesario = saldoDe(g);
    const resto = resumenPlan(plan, disp).porFuente;
    const candidatas = [...new Set([fuenteDeFormaPago(g.formaPago), ...FUENTES].filter(Boolean))];
    const fuente = candidatas.find((f) => resto[f].queda >= necesario);
    if (fuente) plan[g.id] = { fuente, monto: necesario };
  }
  return plan;
}

/** Saca del plan lo que ya no corresponde (gasto pagado o borrado) y ajusta los montos que superan el saldo actual. */
export function limpiarPlan(plan, pendientes) {
  const r = {};
  for (const g of pendientes) {
    const item = plan?.[g.id];
    if (!item || !FUENTES.includes(item.fuente)) continue;
    const saldo = saldoDe(g);
    const monto = Math.min(esMonto(item.monto) ? item.monto : saldo, saldo);
    if (monto > 0) r[g.id] = { fuente: item.fuente, monto };
  }
  return r;
}

/** Mensaje de error en español si el plan no se puede registrar, o null. No deja pasarse de lo disponible en una fuente. */
export function errorDelPlan(plan, pendientes, disp) {
  const ids = Object.keys(plan ?? {});
  if (!ids.length) return "Elegí al menos un gasto para pagar.";
  const porId = new Map(pendientes.map((g) => [g.id, g]));
  for (const id of ids) {
    const g = porId.get(id);
    const item = plan[id];
    if (!g) return "Alguno de los gastos elegidos ya no está pendiente (puede que lo haya pagado otra persona). Revisá la lista.";
    if (!FUENTES.includes(item.fuente)) return `Elegí con qué se paga “${g.descripcion}”.`;
    if (!esMonto(item.monto) || item.monto <= 0) return `Escribí cuánto se paga de “${g.descripcion}”.`;
    if (item.monto > saldoDe(g)) return `Lo que se paga de “${g.descripcion}” supera su saldo (${formatoPesos(saldoDe(g))}).`;
  }
  const { porFuente, faltan } = resumenPlan(plan, disp);
  if (faltan.length) {
    const f = faltan[0];
    return `En ${etiquetaFuente(f)} faltan ${formatoPesos(-porFuente[f].queda)}: elegí otra forma de pago, bajá el monto o actualizá lo disponible.`;
  }
  return null;
}

/** Los pagos que genera el plan: cada gasto con el pago de hoy ya agregado (si se completa, pasa a "Pagado"). */
export function pagosDelPlan(plan, pendientes, hoy) {
  const porId = new Map(pendientes.map((g) => [g.id, g]));
  return Object.entries(plan ?? {})
    .filter(([id]) => porId.has(id))
    .map(([id, { fuente, monto }]) => ({ gasto: porId.get(id), fuente, monto, despues: agregarPago(porId.get(id), { fecha: hoy, monto, fuente }) }));
}

/** Lo disponible después de pagar el plan (cada fuente baja lo que se pagó con ella). */
export function disponibleDespuesDePagar(disp, plan) {
  const { porFuente } = resumenPlan(plan, disp);
  const r = {};
  for (const f of FUENTES) r[f] = Math.max(0, porFuente[f].queda);
  return r;
}

// ---- Formato y validación ------------------------------------------------------------------

/** 1234567 -> "$ 1.234.567"; 1077271.2 -> "$ 1.077.271,20" (los centavos solo si hay). */
export function formatoPesos(n) {
  const texto = numeroConComa(Math.abs(n));
  return `${aCentavos(n) < 0 ? "-" : ""}$ ${texto}`;
}

/** Siempre con centavos: 37912714.47 -> "$ 37.912.714,47"; 98640 -> "$ 98.640,00". */
export function formatoPesosCentavos(n) {
  const texto = numeroConComa(Math.abs(n), { siempreDecimales: true });
  return `${aCentavos(n) < 0 ? "-" : ""}$ ${texto}`;
}

/** "2026-12-05" -> "05/12/2026" */
export function formatoFecha(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** "15.000", "$ 15000" o "15000,50" -> pesos con hasta 2 decimales. Devuelve null si no es un número. */
export function parseMonto(texto) {
  const crudo = String(texto ?? "").replace(/[$\s]/g, "");
  // Un punto con 1 o 2 cifras al final y sin coma ("1500.75", como escribe quien tiene el teclado en inglés) es un decimal:
  // los puntos de miles siempre van de a 3 cifras ("1.500"), así que no se confunden.
  if (/^\d+\.\d{1,2}$/.test(crudo)) return aCentavos(Number(crudo));
  const limpio = crudo.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return aCentavos(Number(limpio));
}

/** Devuelve un mensaje de error en español, o null si el gasto es válido. */
export function validarGasto(g) {
  const descripcion = String(g.descripcion ?? "").trim();
  if (!descripcion) return "Escribí una descripción.";
  if (descripcion.length > 120) return "La descripción es muy larga (máximo 120 letras).";
  if (!esMonto(g.monto)) return "El monto tiene que ser un número, por ejemplo 15000 o 15000,50.";
  if (!fechaValida(g.fechaPago)) return "Elegí la fecha de pago.";
  if (!ESTADOS.includes(g.estado)) return "Elegí un estado.";
  if (g.formaPago && !FORMAS_PAGO.includes(g.formaPago)) return "Elegí una forma de pago válida.";
  if (g.rubro && !RUBROS.includes(g.rubro)) return "Elegí un rubro válido.";
  return null;
}

/** Devuelve un mensaje de error en español, o null si el pago es válido para ese gasto. */
export function validarPago(gasto, pago) {
  if (!esMonto(pago.monto) || pago.monto <= 0) return "Escribí el monto del pago, por ejemplo 50000.";
  if (!fechaValida(pago.fecha)) return "Elegí la fecha del pago.";
  if (pago.forma && !COMO_SE_PAGO.includes(pago.forma)) return "Elegí cómo se pagó.";
  if (estaPagado(gasto)) return "Este gasto ya está pagado.";
  if (pago.monto > saldoDe(gasto)) return `El pago supera el saldo (${formatoPesos(saldoDe(gasto))}).`;
  return null;
}

// ---- Deuda Copani ---------------------------------------------------------------------------
// Seguimiento de la deuda con el proveedor principal (Cabaña San Ignacio, "Copani"). Hay dos cosas:
//  1. La DEUDA CONGELADA: un monto con su fecha ("Cargada al 14/11/2026"), que una persona carga a mano (colección
//     `deuda`, documento `copani`: { monto, fecha, cargadoEn, por }).
//  2. Los REMITOS: cada pedido que llega. Un remito ES un gasto común (colección `gastos`) con dos campos más:
//     `remito` (el número, "N/A" si no tiene) y `fechaRemito`. Así aparece en Gastos con su vencimiento (7 días después
//     de la fecha del remito, estado "A pagar") y todo lo demás (Disponibilidad y Pagos, avisos, Excel) lo trata como
//     cualquier gasto. Los pagos del remito son los pagos parciales del gasto, con "cómo se pagó" y una nota.
// REGLA DE LOS PAGOS: un pago se REPARTE entre los remitos, del más antiguo al más reciente, cubriendo cada uno completo
// (`repartirPago`); recién cuando no queda ninguno con saldo, lo que sobra (el "excedente") baja la deuda congelada y se
// anota en el remito más nuevo.
// Solo cuentan los excedentes de pagos con fecha igual o posterior a la de la deuda cargada: los anteriores ya están
// dentro del monto que se cargó.

export const PROVEEDOR_COPANI = "Copani";
export const DIAS_VENCIMIENTO_REMITO = 7;
export const RUBRO_REMITO = "productos";
export const NRO_SIN_NUMERO = "N/A";
export const NRO_MAX = 20;
export const NOTA_MAX = 120;

/** Cómo se pagó un remito (se muestra en el reporte). Para agregar una forma, sumarla acá. */
export const COMO_SE_PAGO = ["efectivo", "transferencia", "cheque", "otro"];
export const ETIQUETAS_COMO_SE_PAGO = { efectivo: "Efectivo", transferencia: "Transferencia", cheque: "Cheque", otro: "Otro" };

export function etiquetaComoSePago(clave) {
  return ETIQUETAS_COMO_SE_PAGO[clave] ?? "";
}

/** "2026-11-02" + 7 -> "2026-11-09" (pasa de mes y de año sin problema). */
export function sumarDias(fechaISO, dias) {
  const [a, m, d] = fechaISO.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + dias));
  const dos = (n) => String(n).padStart(2, "0");
  return `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}`;
}

/** ¿Es un remito? (un gasto de una sola vez con número de remito) */
export function esRemito(gasto) {
  return typeof gasto?.remito === "string" && !gasto.recurrente;
}

/** "Remito 189 · Copani" (así se lee en la lista de Gastos y se busca con la lupa). */
export function descripcionDeRemito(nro) {
  return `Remito ${nro} · ${PROVEEDOR_COPANI}`;
}

const normalizarNro = (nro) => (String(nro ?? "").trim() || NRO_SIN_NUMERO);

/**
 * Mensaje de error en español si los datos del remito no sirven, o null. `remitos` son los ya cargados; `idActual` es el
 * remito que se está editando (para no compararlo consigo mismo). Dos remitos no pueden tener el mismo número (salvo "N/A").
 */
export function validarRemito({ nro, fecha, importe, vence }, remitos = [], idActual = null) {
  const numero = normalizarNro(nro);
  if (numero.length > NRO_MAX) return `El número de remito es muy largo (máximo ${NRO_MAX} letras).`;
  if (!fechaValida(fecha)) return "Elegí la fecha del remito.";
  if (vence !== undefined) {
    if (!fechaValida(vence)) return "Elegí el vencimiento del remito.";
    if (vence < fecha) return "El vencimiento no puede ser anterior a la fecha del remito.";
  }
  if (!esMonto(importe) || importe <= 0) return "Escribí el importe del remito, por ejemplo 98640 o 98640,50.";
  const repetido = numero !== NRO_SIN_NUMERO
    && remitos.some((r) => r.id !== idActual && String(r.remito).toLowerCase() === numero.toLowerCase());
  if (repetido) return `Ya cargaste el remito ${numero}. Si es otro pedido, usá otro número (o “${NRO_SIN_NUMERO}”).`;
  return null;
}

/** El gasto que se guarda al cargar un remito: vence 7 días después de la fecha del remito y arranca en "A pagar". */
export function crearRemito({ nro, fecha, importe, vence }, ahora) {
  const numero = normalizarNro(nro);
  return {
    descripcion: descripcionDeRemito(numero),
    monto: importe,
    fechaPago: vence || sumarDias(fecha, DIAS_VENCIMIENTO_REMITO), // el plazo habitual son 7 días; `vence` es el acordado si es otro
    estado: "a_pagar",
    rubro: RUBRO_REMITO,
    pagos: [],
    remito: numero,
    fechaRemito: fecha,
    cargadoEn: ahora,
  };
}

/**
 * Cambia el número, la fecha, el importe o el vencimiento de un remito ya cargado. Con `vence` (lo que manda el formulario) el
 * vencimiento es ese; sin `vence`, se recalcula (fecha + 7 días) solo si cambió la fecha del remito. Si el importe cambia, el estado se
 * reacomoda: con los pagos completos pasa a "Pagado" y, si deja de estar completo, vuelve a "A pagar".
 */
export function editarRemito(gasto, { nro, fecha, importe, vence }) {
  const numero = normalizarNro(nro);
  const nuevo = { ...gasto, remito: numero, fechaRemito: fecha, monto: importe };
  if (gasto.descripcion === descripcionDeRemito(gasto.remito)) nuevo.descripcion = descripcionDeRemito(numero);
  if (vence) nuevo.fechaPago = vence; // el vencimiento que se eligió (el formulario siempre lo manda)
  else if (fecha !== gasto.fechaRemito) nuevo.fechaPago = sumarDias(fecha, DIAS_VENCIMIENTO_REMITO);
  const pagado = totalPagos(nuevo);
  if (estaPagado(nuevo) && pagado > 0 && pagado < importe && totalPagos(gasto) >= gasto.monto) nuevo.estado = "a_pagar";
  else if (!estaPagado(nuevo) && pagado > 0 && pagado >= importe) nuevo.estado = "pagado";
  return nuevo;
}

/** Del más viejo al más nuevo: por fecha del remito y, si es la misma, por el momento en que se cargó. */
function porAntiguedad(a, b) {
  return (a.fecha ?? "").localeCompare(b.fecha ?? "")
    || (a.cargadoEn ?? "").localeCompare(b.cargadoEn ?? "")
    || String(a.nro).localeCompare(String(b.nro), "es", { numeric: true });
}

/**
 * Todo lo que se muestra de un remito: importe, lo pagado, el saldo y cada pago con su parte APLICADA al remito y su parte de excedente.
 * Los pagos se recorren por fecha: cada uno completa lo que faltaba del remito (`aplicado`) y lo que sobra es excedente, que no es del remito:
 * baja la deuda congelada (si se imputó a la deuda, todo es excedente y no toca el remito). `pago` es solo lo aplicado al remito (nunca más que su
 * importe); el `excedente` queda en el detalle porque es lo que resumenDeuda resta, pero las pantallas no lo muestran dentro del remito: se ve
 * aparte, en "Bajas de la deuda" (bajasDeLaDeuda). Un remito que se
 * marcó "Pagado" a mano sin pagos cuenta como pagado en su totalidad ("manual"): ese monto no tiene fecha ni forma.
 */
export function detalleRemito(gasto) {
  const manual = estaPagado(gasto) ? Math.max(0, aCentavos(gasto.monto - totalPagos(gasto))) : 0;
  const ordenados = (gasto.pagos ?? [])
    .map((p, indice) => ({ ...p, indice }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.indice - b.indice);
  let acumulado = manual;
  const pagos = ordenados.map((p) => {
    if (p.destino === "deuda") return { ...p, aplicado: 0, excedente: aCentavos(p.monto) }; // imputado a la deuda: todo es excedente y el remito no cambia
    const falta = Math.max(0, aCentavos(gasto.monto - acumulado));
    acumulado = aCentavos(acumulado + p.monto);
    const excedente = aCentavos(p.monto - Math.min(p.monto, falta));
    return { ...p, aplicado: aCentavos(p.monto - excedente), excedente };
  });
  const saldo = saldoDe(gasto);
  return {
    id: gasto.id,
    gasto,
    nro: gasto.remito,
    fecha: gasto.fechaRemito,
    vence: gasto.fechaPago,
    cargadoEn: gasto.cargadoEn ?? "",
    importe: gasto.monto,
    pago: aCentavos(manual + pagos.reduce((suma, p) => suma + p.aplicado, 0)),
    manual,
    excedente: aCentavos(pagos.reduce((suma, p) => suma + p.excedente, 0)),
    saldo,
    estado: saldo === 0 ? "pagado" : "pendiente",
    pagos,
  };
}

/** Los remitos con su detalle, del más viejo al más nuevo. */
export function remitosDe(gastos) {
  return gastos.filter(esRemito).map(detalleRemito).sort(porAntiguedad);
}

/** Totales de la tabla de remitos. */
export function resumenRemitos(detalles) {
  const r = { cantidad: detalles.length, importe: 0, pago: 0, excedente: 0, saldo: 0, conSaldo: 0, pagos: 0 };
  for (const d of detalles) {
    r.importe += d.importe;
    r.pago += d.pago;
    r.excedente += d.excedente;
    r.saldo += d.saldo;
    if (d.saldo > 0) r.conSaldo += 1;
    r.pagos += d.pagos.length + (d.manual > 0 ? 1 : 0);
  }
  for (const k of ["importe", "pago", "excedente", "saldo"]) r[k] = aCentavos(r[k]);
  return r;
}

/**
 * Los pagos APLICADOS A LOS REMITOS para el reporte, agrupados por remito (en el orden de los remitos) y por fecha dentro de cada uno.
 * Lo que bajó la deuda congelada no figura acá (no es de ningún remito): sale aparte, en bajasDeLaDeuda. Un remito marcado "Pagado"
 * a mano aparece con una línea "Marcado como pagado" por lo que no tiene pagos.
 */
export function pagosDeRemitos(detalles) {
  const filas = [];
  for (const d of detalles) {
    if (d.manual > 0) filas.push({ nro: d.nro, fecha: "", forma: "", nota: "Marcado como pagado", monto: d.manual, manual: true, tipo: "pago" });
    for (const p of d.pagos) {
      if (!(p.aplicado > 0)) continue; // un pago imputado a la deuda no es de este remito
      filas.push({ nro: d.nro, fecha: p.fecha, forma: p.forma ?? "", nota: p.nota ?? "", monto: p.aplicado, manual: false, tipo: p.tipo === "devolucion" ? "devolucion" : "pago" });
    }
  }
  return filas;
}

/**
 * Los remitos en el orden en que reciben un pago: primero el elegido (si todavía tiene saldo) y después los demás con saldo,
 * del MÁS ANTIGUO al más reciente. Sin elegir ninguno, es simplemente del más antiguo al más reciente.
 */
export function ordenDePago(detalles, empezarPor = null) {
  const conSaldo = [...detalles].sort(porAntiguedad).filter((d) => d.saldo > 0);
  const primero = conSaldo.find((d) => d.id === empezarPor);
  return primero ? [primero, ...conSaldo.filter((d) => d !== primero)] : conSaldo;
}

/** Filtros de la lista de remitos (botones de Deuda Copani). "pendientes" = A pagar + Vencidos y es lo que se ve al abrir. */
export const FILTROS_REMITO = ["pendientes", "a_pagar", "vencido", "pagado", "todos"];

/** Estado de un remito para la lista: "pagado", "vencido" (con saldo y ya pasó su vencimiento) o "a_pagar" (con saldo y todavía en fecha). */
export function estadoDeRemito(detalle, hoy) {
  if (detalle.saldo === 0) return "pagado";
  return detalle.vence < hoy ? "vencido" : "a_pagar";
}

/** Los remitos que muestra un filtro (en el mismo orden que vienen). */
export function filtrarRemitos(detalles, filtro, hoy) {
  if (filtro === "todos") return detalles;
  return detalles.filter((d) => {
    const estado = estadoDeRemito(d, hoy);
    return filtro === "pendientes" ? estado !== "pagado" : estado === filtro;
  });
}

/** Cuántos remitos hay en cada filtro (para los números de los botones). */
export function contarRemitos(detalles, hoy) {
  const cuenta = { pendientes: 0, a_pagar: 0, vencido: 0, pagado: 0, todos: detalles.length };
  for (const d of detalles) {
    const estado = estadoDeRemito(d, hoy);
    cuenta[estado] += 1;
    if (estado !== "pagado") cuenta.pendientes += 1;
  }
  return cuenta;
}

/** ¿El remito pasa lo escrito en el buscador? Todas las palabras tienen que estar (número, fecha o importe). */
export function coincideRemito(detalle, texto) {
  const palabras = quitarTildes(String(texto ?? "").toLowerCase()).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const pajar = quitarTildes([
    detalle.nro,
    detalle.fecha ? formatoFecha(detalle.fecha) : "",
    numeroConComa(detalle.importe, { siempreDecimales: true }),
    String(detalle.importe).replace(".", ","),
    detalle.estado,
  ].join(" ").toLowerCase());
  return palabras.every((p) => pajar.includes(p));
}

function quitarTildes(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** A qué remito se anota el remanente de un pago (el excedente): el MÁS NUEVO (nunca uno marcado "Pagado" a mano sin pagos cargados). */
function destinoDelExcedente(detalles) {
  return [...detalles].sort(porAntiguedad).reverse().find((d) => d.manual === 0) ?? null;
}

/**
 * Qué es lo que se carga en "Cargar pago" (versión 1.10.0): un PAGO (plata que salió) o una DEVOLUCIÓN DE MERCADERÍA (no mueve plata: no
 * cuenta como efectivo ni como "pagado"), y A QUÉ SE IMPUTA: a los remitos pendientes (se reparte del más antiguo al más nuevo y lo que
 * sobra baja la deuda) o directamente a la deuda congelada (los remitos quedan como están). Se guardan dentro de cada pago (`tipo`, `destino`).
 */
export const TIPOS_PAGO_DEUDA = ["pago", "devolucion"];
export const ETIQUETAS_TIPO_PAGO = { pago: "Pago", devolucion: "Devolución de mercadería" };
export const DESTINOS_PAGO_DEUDA = ["remitos", "deuda"];
export const ETIQUETAS_DESTINO_PAGO = { remitos: "A los remitos pendientes", deuda: "A la deuda congelada" };

/** Mensaje de error en español si el pago no se puede cargar, o null. `detalles` son los remitos (remitosDe). */
export function validarPagoDeuda({ monto, fecha, forma, nota, tipo = "pago", destino = "remitos" }, detalles) {
  if (!detalles.length) return "Primero cargá un remito.";
  if (!TIPOS_PAGO_DEUDA.includes(tipo)) return "Elegí si es un pago o una devolución de mercadería.";
  if (!DESTINOS_PAGO_DEUDA.includes(destino)) return "Elegí si se imputa a los remitos o a la deuda.";
  if (!esMonto(monto) || monto <= 0) return "Escribí el monto del pago, por ejemplo 98640 o 98640,50.";
  if (!fechaValida(fecha)) return "Elegí la fecha del pago.";
  if (forma && !COMO_SE_PAGO.includes(forma)) return "Elegí cómo se pagó.";
  if (String(nota ?? "").trim().length > NOTA_MAX) return `La nota es muy larga (máximo ${NOTA_MAX} letras).`;
  if (!destinoDelExcedente(detalles)) {
    return "No hay ningún remito al que cargarle el pago (los marcados “Pagado” en Gastos no admiten pagos). Para bajar la deuda usá “Cargar deuda”.";
  }
  return null;
}

/**
 * REPARTE UN PAGO entre los remitos: cada uno se cubre completo, del MÁS ANTIGUO al más reciente (o empezando por `empezarPor`),
 * y lo que sobra de un remito pasa al siguiente, hasta que no quede ninguno con saldo. Recién el remanente baja la deuda
 * congelada: se anota como excedente del remito MÁS NUEVO (si ya estaba cubierto por este pago, se suma a su parte; si estaba
 * pagado, recibe una parte aparte). Así los remitos más antiguos quedan saldados y el remanente figura en el más nuevo.
 * Con `destino: "deuda"` NO se reparte: todo el monto baja la deuda congelada (se anota en el remito más nuevo, marcado `destino: "deuda"`)
 * y los remitos quedan como están. Con `tipo: "devolucion"` el pago es una devolución de mercadería (sin forma de pago ni lugar).
 * Cada parte lleva el remito con su pago ya agregado (con `forma` y `nota`), cuánto se aplicó, el excedente y el saldo antes y después.
 * `detalles` son los remitos (remitosDe) y `pago` es { monto, fecha, forma?, nota?, tipo?, destino? } (ya validado con validarPagoDeuda).
 */
export function repartirPago(detalles, { monto, fecha, forma, nota, fuente, pagoId, tipo, destino }, empezarPor = null) {
  const aLaDeuda = destino === "deuda";
  const devolucion = tipo === "devolucion";
  let resto = monto;
  const partes = [];
  if (!aLaDeuda) {
    for (const d of ordenDePago(detalles, empezarPor)) {
      if (resto <= 0) break;
      const aplicado = Math.min(resto, d.saldo);
      partes.push({ detalle: d, parte: aplicado, aplicado, excedente: 0 });
      resto = aCentavos(resto - aplicado);
    }
  }
  if (resto > 0) {
    const masNuevo = destinoDelExcedente(detalles);
    const ya = masNuevo && partes.find((p) => p.detalle.id === masNuevo.id);
    if (ya) {
      ya.excedente = aCentavos(ya.excedente + resto);
      ya.parte = aCentavos(ya.parte + resto);
    } else if (masNuevo) {
      partes.push({ detalle: masNuevo, parte: resto, aplicado: 0, excedente: resto });
    }
  }
  const pago = { fecha };
  if (devolucion) pago.tipo = "devolucion";
  else if (forma) pago.forma = forma;
  if (fuente && !devolucion) pago.fuente = fuente;
  if (pagoId) pago.pagoId = pagoId;
  if (aLaDeuda) pago.destino = "deuda";
  if (String(nota ?? "").trim()) pago.nota = String(nota).trim();
  const final = partes.map((p) => {
    const despues = agregarPago(p.detalle.gasto, { ...pago, monto: p.parte });
    return {
      id: p.detalle.id, nro: p.detalle.nro, antes: p.detalle.gasto, gasto: despues, parte: p.parte,
      aplicado: p.aplicado, excedente: p.excedente, saldoAntes: p.detalle.saldo, saldo: saldoDe(despues),
    };
  });
  return {
    partes: final,
    aplicado: aCentavos(final.reduce((suma, p) => suma + p.aplicado, 0)),
    excedente: aCentavos(final.reduce((suma, p) => suma + p.excedente, 0)),
  };
}

// ---- Editar y eliminar un pago de remitos (versión 1.10.0) ------------------------------------
// Un pago que se repartió entre varios remitos está guardado como una PARTE en cada remito. Para corregirlo se sacan todas sus partes y se
// vuelve a repartir con los datos nuevos (otro monto, fecha, tipo o imputación), todo junto o nada. Las partes se reconocen por su `pagoId`
// (pagos desde la 1.6.1) o, en los anteriores, por coincidir fecha, forma, lugar y nota (los mismos que el detalle junta como un solo pago).

/** La clave que identifica a "un pago" entre las partes guardadas en los remitos. */
export function claveDePagoRemito(p) {
  if (p?.pagoId) return `id:${p.pagoId}`;
  return `h:${p?.fecha}|${p?.forma ?? ""}|${p?.fuente ?? ""}|${p?.nota ?? ""}|${p?.tipo ?? ""}|${p?.destino ?? ""}|${p?.manual ? "m" : ""}`;
}

/** Todas las partes de un pago en los remitos de `gastos`: [{ gasto, pago, indice }]. */
function partesDePago(gastos, clave) {
  const partes = [];
  for (const g of gastos) {
    if (!esRemito(g)) continue;
    (g.pagos ?? []).forEach((pago, indice) => {
      if (claveDePagoRemito(pago) === clave) partes.push({ gasto: g, pago, indice });
    });
  }
  return partes;
}

/**
 * El pago entero (suma de sus partes) tal como se cargó, para llenar el formulario de edición; null si ya no existe.
 * { clave, pagoId, fecha, monto, tipo, destino, forma, fuente, nota, remitos, juntados }
 */
export function pagoDeRemitos(gastos, clave) {
  const partes = partesDePago(gastos, clave);
  if (!partes.length) return null;
  const primero = partes[0].pago;
  return {
    clave,
    pagoId: primero.pagoId ?? null,
    fecha: primero.fecha,
    monto: aCentavos(partes.reduce((suma, x) => suma + x.pago.monto, 0)),
    tipo: primero.tipo === "devolucion" ? "devolucion" : "pago",
    destino: partes.some((x) => x.pago.destino === "deuda") ? "deuda" : "remitos",
    forma: primero.forma ?? "",
    fuente: primero.fuente ?? "",
    nota: primero.nota ?? "",
    remitos: [...new Set(partes.map((x) => x.gasto.remito))],
    juntados: !primero.pagoId && partes.length > 1,
  };
}

/** Los remitos sin las partes de ese pago, como un Map id → remito (solo los que cambian; los pagados solo por ese pago vuelven a "A pagar"). */
function sinElPago(gastos, clave) {
  const cambiados = new Map();
  const partes = partesDePago(gastos, clave).sort((a, b) => b.indice - a.indice); // de atrás para adelante: los índices siguen valiendo
  for (const { gasto, indice } of partes) cambiados.set(gasto.id, quitarPago(cambiados.get(gasto.id) ?? gasto, indice));
  return cambiados;
}

/** Los remitos (con su detalle) como quedarían sin ese pago: sobre ellos se calcula el reparto al editarlo. */
export function remitosSinPago(gastos, clave) {
  const sin = sinElPago(gastos, clave);
  return remitosDe(gastos.map((g) => sin.get(g.id) ?? g));
}

/** Eliminar un pago: los remitos que cambian (con todas sus partes del pago ya sacadas). */
export function eliminarPagoDeRemitos(gastos, clave) {
  return [...sinElPago(gastos, clave).values()];
}

/**
 * Editar un pago: saca todas sus partes y lo vuelve a repartir con `nuevo` ({ monto, fecha, forma, nota, tipo, destino }). Conserva su
 * `pagoId` (o usa `pagoId` si era un pago anterior a la 1.6.1) y el lugar del planificador (`fuente`). Devuelve { error } o
 * { gastos (todos los remitos que hay que guardar), reparto (lo que devuelve repartirPago), anterior (el pago antes de editarlo) }.
 */
export function editarPagoDeRemitos(gastos, clave, nuevo, { empezarPor = null, pagoId = null } = {}) {
  const anterior = pagoDeRemitos(gastos, clave);
  if (!anterior) return { error: "No se encontró ese pago. Puede que lo haya borrado otra persona." };
  const sin = sinElPago(gastos, clave);
  const detalles = remitosDe(gastos.map((g) => sin.get(g.id) ?? g));
  const error = validarPagoDeuda(nuevo, detalles);
  if (error) return { error };
  const reparto = repartirPago(detalles, { ...nuevo, fuente: anterior.fuente || undefined, pagoId: anterior.pagoId ?? pagoId ?? undefined }, empezarPor);
  const aGuardar = new Map(sin);
  for (const p of reparto.partes) aGuardar.set(p.id, p.gasto);
  return { error: null, gastos: [...aGuardar.values()], reparto, anterior };
}

/** Mensaje de error en español si la deuda a cargar no sirve, o null. */
export function validarDeuda({ monto, fecha }) {
  if (!esMonto(monto)) return "Escribí el monto de la deuda, por ejemplo 37912714,47.";
  if (!fechaValida(fecha)) return "Elegí la fecha de la deuda.";
  return null;
}

/**
 * La deuda con Copani hoy: el monto cargado menos los excedentes de pagos con fecha igual o posterior a la de la carga.
 * `deuda` es { monto, fecha } (o null si todavía no se cargó). `actual` es null mientras no haya deuda cargada.
 */
export function resumenDeuda(deuda, detalles) {
  const desde = deuda?.fecha ?? "";
  let excedentes = 0;
  for (const d of detalles) {
    for (const p of d.pagos) if (p.excedente > 0 && p.fecha >= desde) excedentes += p.excedente;
  }
  excedentes = aCentavos(excedentes);
  const cargada = deuda ? deuda.monto : null;
  return { cargada, fecha: deuda?.fecha ?? null, excedentes, actual: cargada === null ? null : aCentavos(cargada - excedentes) };
}

/**
 * BAJAS DE LA DEUDA (versión 1.10.1): lo que bajó la deuda congelada, UNA fila por pago o devolución, aparte de los remitos. Son los pagos imputados
 * a la deuda y lo que sobró de un pago después de saldar los remitos (excedente). Aunque se guardan junto a un remito (no hace falta tocar la base),
 * no son de ese remito: no cambian su saldo ni su estado y las pantallas no se los muestran ahí.
 * Fila: { clave, pagoId, fecha, tipo "pago"|"devolucion", forma, fuente, nota, monto (lo que bajó la deuda), total (el pago entero),
 * soloDeuda (todo el pago bajó la deuda; si no, el resto cubrió remitos), cuenta (su fecha no es anterior a la de la deuda cargada) }.
 * Del más reciente al más antiguo.
 */
export function bajasDeLaDeuda(detalles, deuda = null) {
  const desde = deuda?.fecha ?? "";
  const porPago = new Map();
  for (const d of detalles) {
    for (const p of d.pagos) {
      const clave = claveDePagoRemito(p);
      const fila = porPago.get(clave) ?? {
        clave, pagoId: p.pagoId ?? null, fecha: p.fecha, tipo: p.tipo === "devolucion" ? "devolucion" : "pago",
        forma: p.forma ?? "", fuente: p.fuente ?? "", nota: p.nota ?? "", monto: 0, total: 0,
      };
      fila.total = aCentavos(fila.total + p.monto);
      fila.monto = aCentavos(fila.monto + p.excedente);
      porPago.set(clave, fila);
    }
  }
  return [...porPago.values()]
    .filter((f) => f.monto > 0)
    .map((f) => ({ ...f, soloDeuda: f.monto >= f.total, cuenta: f.fecha >= desde }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/**
 * Elimina un remito SIN que cambie la deuda: lo que bajó la deuda y estaba anotado en él (pagos imputados a la deuda y excedentes) se pasa, como
 * baja de la deuda (`destino: "deuda"`, con el mismo `pagoId`), al remito más nuevo que quede. Devuelve { cambiados, perdido }: los remitos que hay que
 * guardar junto con el borrado y, si no queda ningún remito que pueda recibirlas, cuánto dejará de contar (la deuda sube ese monto).
 */
export function eliminarRemitoConservandoBajas(gastos, id) {
  const gasto = gastos.find((g) => g.id === id);
  if (!gasto) return { cambiados: [], perdido: 0 };
  const bajas = detalleRemito(gasto).pagos
    .filter((p) => p.excedente > 0)
    .map(({ indice, aplicado, excedente, ...pago }) => ({ ...pago, monto: excedente, destino: "deuda" }));
  if (!bajas.length) return { cambiados: [], perdido: 0 };
  const destino = destinoDelExcedente(remitosDe(gastos.filter((g) => g.id !== id)));
  if (!destino) return { cambiados: [], perdido: aCentavos(bajas.reduce((suma, b) => suma + b.monto, 0)) };
  const nuevo = bajas.reduce((g, b) => agregarPago(g, b), destino.gasto);
  return { cambiados: [nuevo], perdido: 0 };
}

// ---- Remitos unificados en Gastos ------------------------------------------------------------
// En la solapa Gastos los remitos de la misma fecha se ven como UN solo gasto, "Remitos Copani - 14/11/2026", que es la suma
// de todos (si no, la lista se llena de remitos). Es solo una VISTA: los remitos siguen siendo gastos sueltos en la base (la
// solapa Deuda Copani trabaja con ellos uno por uno). El gasto unificado se arma al vuelo, no se guarda: tiene `agrupado: true`
// y nunca hay que escribirlo en la base (los pagos que le toquen se reparten entre sus remitos con `repartirPago`).

export const PREFIJO_REMITOS = "Remitos Copani";

/**
 * Reemplaza los remitos de `lista` por un gasto unificado por fecha de remito y vencimiento (los demás gastos quedan como están; si los
 * remitos de una misma fecha tienen vencimientos distintos, hay un gasto por vencimiento y el nombre aclara "(vence dd/mm/aaaa)").
 * El unificado suma los importes; lo pagado es lo aplicado a cada remito (sin los excedentes, que bajan la deuda y no el
 * remito); queda "Pagado" solo si TODOS sus remitos están pagados, y si no "A pagar". Su id es `remitos~aaaa-mm-dd~aaaa-mm-dd` (fecha del remito y vencimiento).
 */
export function agruparRemitos(lista) {
  const resto = [];
  const porFecha = new Map();
  for (const g of lista) {
    if (!esRemito(g)) {
      resto.push(g);
    } else {
      // Un gasto unificado es de UNA fecha de remito y UN vencimiento: si un remito tiene otro plazo acordado, queda en su propio gasto
      // (así lo que vence cada día es exacto: no se cobra antes de tiempo lo que vence después).
      const clave = `${g.fechaRemito}~${g.fechaPago}`;
      if (porFecha.has(clave)) porFecha.get(clave).push(g);
      else porFecha.set(clave, [g]);
    }
  }
  const vencimientosPorFecha = new Map(); // cuántos vencimientos distintos hay para cada fecha de remito
  for (const clave of porFecha.keys()) {
    const fecha = clave.split("~")[0];
    vencimientosPorFecha.set(fecha, (vencimientosPorFecha.get(fecha) ?? 0) + 1);
  }
  const unificados = [...porFecha.entries()].map(([clave, miembros]) => {
    const fechaRemito = clave.split("~")[0];
    const detalles = miembros.map(detalleRemito).sort(porAntiguedad);
    const pagos = [];
    for (const d of detalles) {
      if (d.manual > 0) pagos.push({ fecha: d.vence, monto: d.manual }); // marcado "Pagado" a mano: cuenta como pagado
      for (const p of d.pagos) {
        const aplicado = aCentavos(p.monto - p.excedente);
        if (aplicado > 0) pagos.push({ fecha: p.fecha, monto: aplicado });
      }
    }
    return {
      id: `remitos~${clave}`,
      descripcion: `${PREFIJO_REMITOS} - ${formatoFecha(fechaRemito)}${vencimientosPorFecha.get(fechaRemito) > 1 ? ` (vence ${formatoFecha(miembros[0].fechaPago)})` : ""}`,
      monto: aCentavos(detalles.reduce((suma, d) => suma + d.importe, 0)),
      fechaPago: miembros[0].fechaPago,
      estado: detalles.every((d) => d.saldo === 0) ? "pagado" : "a_pagar",
      rubro: RUBRO_REMITO,
      pagos,
      agrupado: true,
      fechaRemito,
      remitoIds: detalles.map((d) => d.id),
      remitoNros: detalles.map((d) => d.nro),
    };
  });
  return [...resto, ...unificados];
}

// ---- Contacto Copani (WhatsApp) ---------------------------------------------------------------
// Configuración → "Contacto Copani": nombre y número de WhatsApp de la persona a quien se le manda el reporte de remitos.

export const NOMBRE_CONTACTO_MAX = 40;

/**
 * Un celular argentino escrito como sea ("11 2345-6789", "011 15 2345 6789", "+54 9 11 2345-6789", "5491123456789") al número
 * que pide WhatsApp: código de país y sin signos ni ceros ("5491123456789"). Un número de otro país se acepta si trae su código
 * de país (11 a 15 cifras). Devuelve null si no se puede interpretar.
 */
export function normalizarWhatsApp(texto) {
  let d = String(texto ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) {
    d = d.slice(2);
    if (d.startsWith("9")) d = d.slice(1);
  } else {
    if (d.startsWith("0")) d = d.slice(1);
    if (d.length === 12) { // código de área + "15" + número (de 8 cifras): se saca el 15
      for (const area of [2, 3, 4]) {
        if (d.slice(area, area + 2) === "15") {
          d = d.slice(0, area) + d.slice(area + 2);
          break;
        }
      }
    }
    if (d.length === 11 && d.startsWith("9")) d = d.slice(1);
    if (d.length > 10) return d.length <= 15 ? d : null; // de otro país: ya trae su código
  }
  return d.length === 10 ? `549${d}` : null;
}

/** "Hola Carolina te paso el reporte al día de hoy" */
export function mensajeReporteCopani(nombre) {
  return `Hola ${String(nombre ?? "").trim()} te paso el reporte al día de hoy`;
}

/** Link que abre el chat de WhatsApp con ese número y el mensaje ya escrito (no puede adjuntar archivos). */
export function enlaceWhatsApp(numero, mensaje) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

/** Mensaje de error en español si el contacto no se puede guardar, o null. Los dos campos vacíos = borrar el contacto. */
export function validarContacto({ nombre, whapp }) {
  const n = String(nombre ?? "").trim();
  const w = String(whapp ?? "").trim();
  if (!n && !w) return null;
  if (!n) return "Escribí el nombre del contacto.";
  if (n.length > NOMBRE_CONTACTO_MAX) return `El nombre es muy largo (máximo ${NOMBRE_CONTACTO_MAX} letras).`;
  if (!w) return "Escribí el número de WhatsApp del contacto.";
  if (!normalizarWhatsApp(w)) return "El número de WhatsApp no parece válido: escribilo con código de área, por ejemplo 11 2345-6789.";
  return null;
}

// ---- Pagos realizados (detalle) --------------------------------------------------------------
// Botón "Detalle de pagos" de Gastos y de Deuda Copani: cada pago con su fecha, monto, forma de pago y destino (a qué gasto o remito
// fue). Sale de los pagos que ya guardan los gastos (`pagos`), no hay nada nuevo en la base.

/**
 * La forma de pago de un pago: la que se eligió al cargarlo (Efectivo, Transferencia…), o el lugar del que salió la plata si lo
 * cargó el planificador (Mercado Pago, Galicia…) o, si no hay nada de eso, la forma de pago PREVISTA del gasto ("Manual - Galicia",
 * aclarando que es la prevista). Vacío si no se sabe.
 */
export function formaDelPago(pago, gasto) {
  if (pago?.tipo === "devolucion") return ETIQUETAS_TIPO_PAGO.devolucion;
  const elegida = etiquetaComoSePago(pago?.forma);
  if (elegida) return elegida;
  if (pago?.fuente && ETIQUETAS_FUENTE[pago.fuente]) return ETIQUETAS_FUENTE[pago.fuente];
  if (gasto?.formaPago && ETIQUETAS_FORMA[gasto.formaPago]) return `${ETIQUETAS_FORMA[gasto.formaPago]} (prevista)`;
  return "";
}

const NOTA_MARCADO = "Marcado como pagado";

/**
 * Los PAGOS de una lista de gastos (uno por pago real, no uno por remito), el más reciente primero. Cada fila: { fecha, monto, forma, nota,
 * destinos, aDeuda, manual, fechaEstimada, tipo, juntados, efectivo, devolucion, clave, editable }. `efectivo`: el pago salió del efectivo (ver "Efectivo"
 *    más abajo). `devolucion`: es una devolución de mercadería (no es plata que salió: no cuenta como efectivo ni en "Total pagado"). `clave`
 *    identifica un pago de remitos para editarlo o eliminarlo (`claveDePagoRemito`); `editable` es true en los pagos de remitos cargados a mano.
 *  - Un gasto marcado "Pagado" desde la versión 1.8.1 guarda un pago con la fecha del día (`manual: true`). Los marcados ANTES no guardaron
 *    nada: figuran igual, por lo que faltaba, con la fecha de VENCIMIENTO del gasto como aproximación (`fechaEstimada: true`), así entran en el
 *    mes y el total del detalle. Solo si el gasto no tuviera fecha de vencimiento la fila queda sin fecha (""), al final.
 *  - `destinos` son los gastos o remitos a los que se aplicó: [{ etiqueta, monto }]. Un pago a varios remitos (una transferencia que se
 *    repartió) es UNA fila con un destino por remito; `monto` es el total del pago.
 *  - `aDeuda` es lo que sobró de los remitos y bajó la deuda congelada (ya está incluido en `monto`; no figura en `destinos`).
 *  - Las partes de un pago repartido llevan el mismo `pagoId` (desde la versión 1.6.1). Los pagos de remitos anteriores no lo tienen: se
 *    juntan los que coinciden en fecha, forma de pago, lugar y nota (`juntados: true`); es lo más parecido que se puede saber.
 * Los pagos de gastos comunes se muestran uno por uno. Con `soloRemitos` solo los de remitos de Copani. Pasarle los gastos SIN unificar
 * ("Remitos Copani - fecha"): se quiere ver a qué remito fue cada parte.
 */
export function filasDePagos(gastos, { soloRemitos = false } = {}) {
  const filas = [];
  const porClave = new Map(); // un pago repartido entre varios remitos → su fila
  const sumarDestino = (fila, etiqueta, monto) => {
    if (monto <= 0) return;
    const ya = fila.destinos.find((d) => d.etiqueta === etiqueta);
    if (ya) ya.monto = aCentavos(ya.monto + monto);
    else fila.destinos.push({ etiqueta, monto });
  };
  for (const g of gastos) {
    if (esRemito(g)) {
      const d = detalleRemito(g);
      if (d.manual > 0) filas.push({ fecha: g.fechaPago ?? "", monto: d.manual, forma: formaDelPago({}, g), nota: NOTA_MARCADO, destinos: [{ etiqueta: g.descripcion, monto: d.manual }], aDeuda: 0, manual: true, fechaEstimada: Boolean(g.fechaPago), tipo: "remito", juntados: false, efectivo: esPagoEnEfectivo({}, g), devolucion: false, clave: null, editable: false });
      for (const p of d.pagos) {
        const clave = claveDePagoRemito(p);
        let fila = porClave.get(clave);
        if (fila) {
          fila.monto = aCentavos(fila.monto + p.monto);
          fila.aDeuda = aCentavos(fila.aDeuda + p.excedente);
          if (!p.pagoId) fila.juntados = true;
        } else {
          fila = { fecha: p.fecha, monto: aCentavos(p.monto), forma: formaDelPago(p, g), nota: p.nota ?? "", destinos: [], aDeuda: aCentavos(p.excedente), manual: false, fechaEstimada: false, tipo: "remito", juntados: false, efectivo: esPagoEnEfectivo(p, g), devolucion: p.tipo === "devolucion", clave, editable: !p.manual };
          porClave.set(clave, fila);
          filas.push(fila);
        }
        sumarDestino(fila, g.descripcion, aCentavos(p.monto - p.excedente));
      }
    } else if (!soloRemitos && !g.agrupado) {
      for (const p of g.pagos ?? []) {
        filas.push({ fecha: p.fecha, monto: p.monto, forma: formaDelPago(p, g), nota: p.nota ?? (p.manual ? NOTA_MARCADO : ""), destinos: [{ etiqueta: g.descripcion, monto: p.monto }], aDeuda: 0, manual: Boolean(p.manual), fechaEstimada: false, tipo: "gasto", juntados: false, efectivo: esPagoEnEfectivo(p, g), devolucion: false, clave: null, editable: false });
      }
      const faltaba = aCentavos(g.monto - totalPagos(g));
      if (estaPagado(g) && faltaba > 0) filas.push({ fecha: g.fechaPago ?? "", monto: faltaba, forma: formaDelPago({}, g), nota: NOTA_MARCADO, destinos: [{ etiqueta: g.descripcion, monto: faltaba }], aDeuda: 0, manual: true, fechaEstimada: Boolean(g.fechaPago), tipo: "gasto", juntados: false, efectivo: esPagoEnEfectivo({}, g), devolucion: false, clave: null, editable: false });
    }
  }
  return filas
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (b.f.fecha || "").localeCompare(a.f.fecha || "") || a.i - b.i)
    .map(({ f }) => f);
}

/** Los meses ("aaaa-mm", del más nuevo al más viejo) en los que hay pagos con fecha. */
export function mesesDePagos(filas) {
  return [...new Set(filas.filter((f) => f.fecha).map((f) => mesDe(f.fecha)))].sort().reverse();
}

/** Los pagos de un mes ("aaaa-mm") o todos ("todos", incluso los que no tienen fecha). */
export function pagosDelMes(filas, mes) {
  return mes === "todos" ? filas : filas.filter((f) => f.fecha && mesDe(f.fecha) === mes);
}

/**
 * Cuántos pagos hay, cuánto suman y cuánto de eso bajó la deuda congelada. Las devoluciones de mercadería no son plata pagada: van aparte
 * (`devoluciones` = cuántas, `totalDevoluciones` = cuánto) y no entran en `cantidad` ni en `total`; lo que bajó la deuda (`aDeuda`) sí las incluye.
 */
export function totalesDePagos(filas) {
  const pagos = filas.filter((f) => !f.devolucion);
  const devoluciones = filas.filter((f) => f.devolucion);
  return {
    cantidad: pagos.length,
    total: aCentavos(pagos.reduce((suma, f) => suma + f.monto, 0)),
    aDeuda: aCentavos(filas.reduce((suma, f) => suma + f.aDeuda, 0)),
    devoluciones: devoluciones.length,
    totalDevoluciones: aCentavos(devoluciones.reduce((suma, f) => suma + f.monto, 0)),
  };
}

// ---- Efectivo ---------------------------------------------------------------------------------
// Solapa "Efectivo": cuánto efectivo hay disponible. EFECTIVO DISPONIBLE = saldo inicial + ingresos cargados - egresos cargados - pagos en
// efectivo. Los ingresos y egresos son movimientos que carga la gente (colección `efectivo`). Los pagos en efectivo NO se cargan dos veces:
// se toman de los pagos que ya guardan los gastos y los remitos (`pagos`), así que si se quita un pago el efectivo vuelve solo y no hay
// nada que sincronizar. Un pago es en efectivo si se eligió "Efectivo" al cargarlo, si el planificador lo pagó con Efectivo o, si no se
// dijo nada, si la forma de pago del gasto es Efectivo (también al marcar un gasto como "Pagado").

/** Saldo inicial del Efectivo y desde cuándo se cuentan los pagos (los anteriores ya estaban dentro de ese saldo). */
export const EFECTIVO_APERTURA = { monto: 1000000, fecha: "2026-12-21" };
export const TIPOS_EFECTIVO = ["ingreso", "egreso"];
export const ETIQUETAS_TIPO_EFECTIVO = { ingreso: "Ingreso", egreso: "Egreso" };
export const CONCEPTO_EFECTIVO_MAX = 120;
export const MONTO_EFECTIVO_MAX = 100000000000; // tope razonable por movimiento (lo repiten las reglas de Firestore)

/** ¿Este pago salió del efectivo? Manda lo elegido al cargarlo ("Cómo se pagó"), después el lugar del planificador y, si no, la forma de pago del gasto. */
export function esPagoEnEfectivo(pago, gasto) {
  if (pago?.tipo === "devolucion") return false; // una devolución de mercadería no mueve plata
  if (pago?.forma) return pago.forma === "efectivo";
  if (pago?.fuente) return pago.fuente === "efectivo";
  return gasto?.formaPago === "efectivo";
}

/** Mensaje de error en español si el movimiento no se puede guardar, o null. No se aceptan fechas anteriores al saldo inicial ni futuras. */
export function validarMovimientoEfectivo(m, hoy, apertura = EFECTIVO_APERTURA) {
  if (!TIPOS_EFECTIVO.includes(m?.tipo)) return "Elegí si es un ingreso o un egreso.";
  if (!esMonto(m.monto) || m.monto <= 0) return "Escribí el monto, por ejemplo 50000 o 50000,50.";
  if (m.monto > MONTO_EFECTIVO_MAX) return "El monto es demasiado grande.";
  if (!fechaValida(m.fecha)) return "Elegí la fecha del movimiento.";
  if (m.fecha < apertura.fecha) return `El saldo inicial es del ${formatoFecha(apertura.fecha)}: cargá movimientos de esa fecha en adelante.`;
  if (m.fecha > hoy) return "La fecha no puede ser futura.";
  const concepto = String(m.concepto ?? "").trim();
  if (!concepto) return "Escribí el concepto (para qué fue el movimiento).";
  if (concepto.length > CONCEPTO_EFECTIVO_MAX) return `El concepto es muy largo (máximo ${CONCEPTO_EFECTIVO_MAX} letras).`;
  return null;
}

/** El documento de un movimiento nuevo (sin id): { fecha, tipo, monto, concepto, creadoEn, por? }. */
export function crearMovimientoEfectivo({ fecha, tipo, monto, concepto }, { por = "", ahora = new Date() } = {}) {
  const mov = { fecha, tipo, monto: aCentavos(monto), concepto: String(concepto).trim(), creadoEn: ahora.toISOString() };
  if (por) mov.por = por;
  return mov;
}

/** Un movimiento editado: cambia fecha, tipo, monto y concepto; conserva su id y quién y cuándo lo cargó. */
export function editarMovimientoEfectivo(mov, { fecha, tipo, monto, concepto }) {
  return { ...mov, fecha, tipo, monto: aCentavos(monto), concepto: String(concepto).trim() };
}

/** Los pagos en efectivo que cuentan: con fecha real (no la de vencimiento que se usa de aproximación) y desde la fecha del saldo inicial. */
export function pagosEnEfectivo(gastos, apertura = EFECTIVO_APERTURA) {
  return filasDePagos(gastos).filter((f) => f.efectivo && f.fecha && !f.fechaEstimada && f.fecha >= apertura.fecha);
}

/**
 * El Efectivo completo. `movimientos` son los cargados a mano ({ id, fecha, tipo, monto, concepto, creadoEn?, por? }) y `gastos` los gastos
 * SIN unificar (los de una sola vez + los meses de los recurrentes). Devuelve:
 *  - saldo: el efectivo disponible (puede ser negativo si se pagó más de lo que había).
 *  - filas: cada movimiento con su saldo después de aplicarlo, el más reciente primero. Cada fila: { origen: "apertura" | "manual" | "pago",
 *    id?, fecha, tipo, monto, concepto, saldo, nota?, por? }.
 *  - ingresos y egresos: lo cargado a mano y lo pagado en efectivo, sin contar el saldo inicial.
 */
export function resumenEfectivo(movimientos, gastos, apertura = EFECTIVO_APERTURA) {
  const entradas = [{ origen: "apertura", fecha: apertura.fecha, tipo: "ingreso", monto: apertura.monto, concepto: "Saldo inicial", rango: 0, orden: "" }];
  for (const m of movimientos ?? []) {
    if (!TIPOS_EFECTIVO.includes(m?.tipo) || !esMonto(m.monto) || !fechaValida(m.fecha)) continue; // un documento raro no rompe la pantalla
    const e = { origen: "manual", id: m.id, fecha: m.fecha, tipo: m.tipo, monto: m.monto, concepto: String(m.concepto ?? ""), rango: m.tipo === "ingreso" ? 1 : 2, orden: m.creadoEn ?? "" };
    if (m.por) e.por = m.por;
    entradas.push(e);
  }
  for (const f of pagosEnEfectivo(gastos, apertura)) {
    const destinos = [...f.destinos.map((d) => d.etiqueta), ...(f.aDeuda > 0 ? ["Deuda congelada"] : [])];
    entradas.push({ origen: "pago", fecha: f.fecha, tipo: "egreso", monto: f.monto, concepto: `Pago de ${destinos.join(", ")}`, nota: f.nota, rango: 3, orden: "" });
  }
  // De más viejo a más nuevo (en un mismo día: el saldo inicial, los ingresos, los egresos y al final los pagos) para ir sumando el saldo.
  const cronologico = entradas
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.fecha.localeCompare(b.e.fecha) || a.e.rango - b.e.rango || a.e.orden.localeCompare(b.e.orden) || a.i - b.i)
    .map(({ e }) => e);
  let saldo = 0;
  let ingresos = 0;
  let egresos = 0;
  const filas = cronologico.map(({ rango: _r, orden: _o, ...fila }) => {
    saldo = aCentavos(saldo + (fila.tipo === "ingreso" ? fila.monto : -fila.monto));
    if (fila.origen !== "apertura") {
      if (fila.tipo === "ingreso") ingresos = aCentavos(ingresos + fila.monto);
      else egresos = aCentavos(egresos + fila.monto);
    }
    return { ...fila, saldo };
  });
  return { saldo, filas: filas.reverse(), ingresos, egresos };
}

/** Los meses ("aaaa-mm", del más nuevo al más viejo) con movimientos; siempre incluye el mes de `hoy`. */
export function mesesDeEfectivo(filas, hoy) {
  return [...new Set([mesDe(hoy), ...filas.map((f) => mesDe(f.fecha))])].sort().reverse();
}

/** Lo que entró y lo que salió en un mes ("aaaa-mm") o en todos ("todos"), sin contar el saldo inicial. */
export function totalesDeEfectivo(filas, mes) {
  const r = { ingresos: 0, egresos: 0, cantidad: 0 };
  for (const f of filas) {
    if (f.origen === "apertura" || (mes !== "todos" && mesDe(f.fecha) !== mes)) continue;
    if (f.tipo === "ingreso") r.ingresos = aCentavos(r.ingresos + f.monto);
    else r.egresos = aCentavos(r.egresos + f.monto);
    r.cantidad += 1;
  }
  return r;
}
