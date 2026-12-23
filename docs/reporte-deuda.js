// Reporte de remitos en PDF ("Extraer reporte" de la solapa Deuda Copani). Mismo diseño que el reporte de la otra app:
// portada roja con el logo, resumen (deuda, bajas de la deuda, saldo de remitos), tabla de remitos, detalle de pagos y, si las hay, las
// bajas de la deuda (devoluciones y pagos aplicados a la deuda: no son de ningún remito), con los totales al pie de cada tabla y
// "Página n de N". Si hay muchos remitos o pagos, las tablas siguen en las páginas que hagan falta.
import { LOGO_PDF } from "./logo-pdf.js";
import { A4, DocumentoPdf, desdeBase64, recortarTexto } from "./pdf.js";
import {
  bajasDeLaDeuda, etiquetaComoSePago, formatoFecha, formatoPesosCentavos, numeroConComa, pagosDeRemitos, resumenDeuda, resumenRemitos,
} from "./logica.js";

export const TIPO_PDF = "application/pdf";

const C = {
  rojo: "#e62822",
  fondoResumen: "#fcf0e3",
  cabeceraTabla: "#3b190d",
  zebra: "#fcf7f2",
  linea: "#ebd6c4",
  texto: "#3b1a0e",
  etiqueta: "#7a2a16",
  suave: "#8a6a58",
  verde: "#1f7a4a",
  blanco: "#ffffff",
  subtitulo: "#ffe3e1",
};

const IZQ = 34; // margen izquierdo (pt)
const DER = A4.ancho - 34; // borde derecho del contenido
const ALTO_FILA = 24;
const LIMITE = 800; // hasta dónde llega el contenido (abajo van el pie y la banda roja)

const dos = (n) => String(n).padStart(2, "0");

/** "30/11/2026 04:53 p. m." (hora del dispositivo). */
export function fechaHoraEmision(ahora) {
  const h = ahora.getHours();
  const sufijo = h < 12 ? "a. m." : "p. m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${dos(ahora.getDate())}/${dos(ahora.getMonth() + 1)}/${ahora.getFullYear()} ${dos(h12)}:${dos(ahora.getMinutes())} ${sufijo}`;
}

/** "Reporte_remitos_Copani_30-11-2026.pdf" */
export function nombreArchivoReporteDeuda(ahora = new Date()) {
  return `Reporte_remitos_Copani_${dos(ahora.getDate())}-${dos(ahora.getMonth() + 1)}-${ahora.getFullYear()}.pdf`;
}

/**
 * Arma el PDF. `deuda` es { monto, fecha } (o null), `detalles` lo que devuelve remitosDe(gastos) y `ahora` un Date.
 * Con los mismos datos y la misma hora, el archivo sale idéntico.
 * @returns {Uint8Array}
 */
export function crearReporteDeudaPdf({ deuda, detalles, ahora = new Date() }) {
  const doc = new DocumentoPdf({ titulo: "Reporte de remitos - Copani Caballito", autor: "Copani Caballito", fecha: ahora });
  doc.agregarImagen("Logo", { ancho: LOGO_PDF.ancho, alto: LOGO_PDF.alto, datos: desdeBase64(LOGO_PDF.datos) });

  const resumen = resumenDeuda(deuda, detalles);
  const totales = resumenRemitos(detalles);
  const pagos = pagosDeRemitos(detalles);
  const bajas = bajasDeLaDeuda(detalles, deuda);
  const totalBajas = bajas.filter((b) => b.cuenta).reduce((suma, b) => suma + b.monto, 0); // solo las que se descuentan de la deuda cargada
  // Una devolución de mercadería figura en el detalle pero no es plata pagada: no suma en el total.
  const devoluciones = pagos.filter((p) => p.tipo === "devolucion").length;
  const totalPagos = pagos.filter((p) => p.tipo !== "devolucion").reduce((suma, p) => suma + p.monto, 0);
  const cantidadPagos = pagos.length - devoluciones;

  let pagina = null;
  let y = 0;

  // ---- Portada de la primera página: banda roja con logo, título y fecha de emisión; resumen
  function primeraPagina() {
    pagina = doc.nuevaPagina();
    pagina.rect(0, 0, A4.ancho, 96, { relleno: C.rojo });
    pagina.imagen("Logo", 31, 1, 100, 100, { recorte: { x: 0, y: 0, ancho: A4.ancho, alto: 96 } }); // el fondo del logo es del mismo rojo que la banda
    pagina.texto("Reporte de remitos", DER, 49.5, { tam: 20, negrita: true, color: C.blanco, alinear: "der" });
    pagina.texto(`Copani Caballito · Emitido el ${fechaHoraEmision(ahora)}`, DER, 72.5, { tam: 10, color: C.subtitulo, alinear: "der" });

    pagina.rect(IZQ, 124.5, DER - IZQ, 85, { relleno: C.fondoResumen, radio: 11 });
    const columnas = [
      {
        x: 51, rotulo: "DEUDA CON COPANI",
        valor: resumen.actual === null ? "—" : formatoPesosCentavos(resumen.actual),
        colorValor: resumen.actual === null ? C.suave : resumen.actual > 0 ? C.rojo : C.verde,
        nota: deuda ? `Cargada al ${formatoFecha(deuda.fecha)}: ${formatoPesosCentavos(deuda.monto)}` : "Todavía no se cargó la deuda",
      },
      {
        x: 238, rotulo: "BAJAS DE LA DEUDA", valor: formatoPesosCentavos(resumen.excedentes), colorValor: C.verde,
        nota: "Devoluciones y pagos aplicados a la deuda",
      },
      {
        x: 414, rotulo: "SALDO PENDIENTE REMITOS", valor: formatoPesosCentavos(totales.saldo), colorValor: C.texto,
        nota: `${totales.conSaldo} ${totales.conSaldo === 1 ? "remito" : "remitos"} con saldo`,
      },
    ];
    for (const c of columnas) {
      pagina.texto(c.rotulo, c.x, 150, { tam: 8, negrita: true, color: C.etiqueta });
      pagina.texto(c.valor, c.x, 176, { tam: 16, negrita: true, color: c.colorValor });
      pagina.texto(c.nota, c.x, 195, { tam: 8, color: C.suave });
    }
    y = 238.5; // línea base del título de la primera tabla
  }

  // ---- Páginas siguientes: solo una banda roja fina arriba
  function paginaNueva() {
    pagina = doc.nuevaPagina();
    pagina.rect(0, 0, A4.ancho, 10, { relleno: C.rojo });
    y = 50;
  }

  // ---- Una tabla: título, encabezado y filas (con encabezado repetido en cada página)
  // columnas: { x, alinear: "izq"|"der", titulo, ancho? }. Los importes llevan "$" en `desdeX` y el número alineado a la derecha.
  function tabla({ titulo, columnas, filas, total, vacio }) {
    const dibujarEncabezado = () => {
      pagina.rect(IZQ, y + 8, DER - IZQ, ALTO_FILA, { relleno: C.cabeceraTabla });
      for (const c of columnas) pagina.texto(c.titulo, c.x, y + 23.5, { tam: 8.5, negrita: true, color: C.blanco, alinear: c.alinear });
      y += 8 + ALTO_FILA;
    };
    const asegurarLugar = (alto) => {
      if (y + alto <= LIMITE) return false;
      paginaNueva();
      pagina.texto(`${titulo} (continuación)`, IZQ, y, { tam: 11, negrita: true, color: C.texto });
      dibujarEncabezado();
      return true;
    };

    // El título y el encabezado no se quedan solos al final de una página: tienen que entrar con al menos una fila.
    if (y + 8 + ALTO_FILA + ALTO_FILA > LIMITE) paginaNueva();
    pagina.texto(titulo, IZQ, y, { tam: 12, negrita: true, color: C.texto });
    dibujarEncabezado();

    const fila = (celdas, { relleno = null, negrita = false } = {}) => {
      asegurarLugar(ALTO_FILA);
      if (relleno) pagina.rect(IZQ, y, DER - IZQ, ALTO_FILA, { relleno });
      pagina.linea(IZQ, y + ALTO_FILA, DER, y + ALTO_FILA, { color: C.linea, ancho: 0.5 });
      const base = y + 14.8;
      celdas.forEach((celda, i) => {
        const col = columnas[i];
        if (celda == null || celda === "") return;
        if (celda.importe !== undefined) {
          const sinDato = celda.importe === null;
          if (!sinDato) {
            pagina.texto("$", col.desdeX, base, { tam: 9, negrita, color: C.texto });
            pagina.texto(numeroConComa(celda.importe, { siempreDecimales: true }), col.x, base, { tam: 9, negrita, color: C.texto, alinear: "der" });
          } else {
            pagina.texto("—", col.x, base, { tam: 9, color: C.suave, alinear: "der" });
          }
          return;
        }
        const texto = col.max ? recortarTexto(String(celda), col.max, 9, negrita || col.negrita) : String(celda);
        pagina.texto(texto, col.x, base, { tam: 9, negrita: negrita || col.negrita, color: texto === "—" ? C.suave : C.texto, alinear: col.alinear });
      });
      y += ALTO_FILA;
    };

    if (!filas.length) {
      fila([vacio], { relleno: C.zebra });
    } else {
      filas.forEach((celdas, i) => fila(celdas, { relleno: i % 2 === 0 ? C.zebra : null }));
    }
    fila(total, { relleno: C.fondoResumen, negrita: true });
    y += 34; // aire antes del título de la tabla siguiente
  }

  primeraPagina();

  tabla({
    titulo: "Remitos",
    columnas: [
      { x: 40, alinear: "izq", titulo: "Remito", negrita: true },
      { x: 114, alinear: "izq", titulo: "Fecha" },
      { x: 330, desdeX: 269, alinear: "der", titulo: "Importe" },
      { x: 442, desdeX: 381, alinear: "der", titulo: "Pago" },
      { x: 554, desdeX: 494, alinear: "der", titulo: "Saldo pendiente" },
    ],
    filas: detalles.map((d) => [
      d.nro,
      formatoFecha(d.fecha),
      { importe: d.importe },
      { importe: d.pago },
      { importe: d.saldo > 0 ? d.saldo : null },
    ]),
    total: [
      `${totales.cantidad} ${totales.cantidad === 1 ? "remito" : "remitos"}`, "",
      { importe: totales.importe }, { importe: totales.pago }, { importe: totales.saldo },
    ],
    vacio: "Todavía no hay remitos cargados.",
  });

  tabla({
    titulo: "Detalle de pagos",
    columnas: [
      { x: 40, alinear: "izq", titulo: "Remito", negrita: true },
      { x: 104, alinear: "izq", titulo: "Fecha de pago" },
      { x: 206, alinear: "izq", titulo: "Cómo se pagó", max: 92 },
      { x: 306, alinear: "izq", titulo: "Nota", max: 178 },
      { x: 554, desdeX: 494, alinear: "der", titulo: "Monto" },
    ],
    filas: pagos.map((p) => [
      p.nro,
      p.fecha ? formatoFecha(p.fecha) : "—",
      p.tipo === "devolucion" ? "Devolución" : p.forma ? etiquetaComoSePago(p.forma) : "—",
      p.nota,
      { importe: p.monto },
    ]),
    total: [
      `${cantidadPagos} ${cantidadPagos === 1 ? "pago" : "pagos"}${devoluciones ? ` y ${devoluciones} ${devoluciones === 1 ? "devolución" : "devoluciones"}` : ""}`,
      "", "", "", { importe: totalPagos },
    ],
    vacio: "Todavía no hay pagos cargados.",
  });

  // Lo que bajó la deuda congelada no es de ningún remito: va en su propia tabla (solo si hubo).
  if (bajas.length) {
    tabla({
      titulo: "Bajas de la deuda",
      columnas: [
        { x: 40, alinear: "izq", titulo: "Fecha", negrita: true },
        { x: 112, alinear: "izq", titulo: "Tipo / Cómo se pagó", max: 130 },
        { x: 252, alinear: "izq", titulo: "Nota", max: 232 },
        { x: 554, desdeX: 494, alinear: "der", titulo: "Baja" },
      ],
      filas: bajas.map((b) => [
        formatoFecha(b.fecha),
        b.tipo === "devolucion" ? "Devolución" : b.forma ? etiquetaComoSePago(b.forma) : "—",
        [b.nota, b.soloDeuda ? "" : `Parte de un pago de ${formatoPesosCentavos(b.total)}`, b.cuenta ? "" : "Anterior a la deuda cargada: no se descuenta"].filter(Boolean).join(" · "),
        { importe: b.monto },
      ]),
      total: [`${bajas.length} ${bajas.length === 1 ? "baja" : "bajas"}`, "", "", { importe: totalBajas }],
      vacio: "",
    });
  }

  // ---- Pie de cada página (ahora que se sabe cuántas son) y banda roja de abajo
  const cantidad = doc.paginas.length;
  doc.paginas.forEach((p, i) => {
    p.texto("Copani Caballito · Reporte de remitos", IZQ, 818, { tam: 8, color: C.suave });
    p.texto(`Página ${i + 1} de ${cantidad}`, DER, 818, { tam: 8, color: C.suave, alinear: "der" });
    p.rect(0, 831, A4.ancho, A4.alto - 831, { relleno: C.rojo });
  });

  return doc.bytes();
}
