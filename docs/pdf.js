// Escritor de PDF sin dependencias (igual que docs/xlsx.js para el Excel): páginas con texto, rectángulos, líneas e
// imágenes, con las fuentes estándar Helvetica y Helvetica-Bold (todo lector de PDF las trae, no hace falta incrustarlas).
// Es lo mínimo para armar reportes; las coordenadas son en puntos (1 pt = 1/72 de pulgada), con el origen ARRIBA a la
// izquierda y la Y hacia abajo (internamente se convierte a la convención del PDF).
//
// Referencias: ISO 32000-1:2008 (PDF 1.7) §7.5 (estructura del archivo: cuerpo, tabla xref y trailer), §8.5 (trazado de
// caminos), §9 (texto y fuentes estándar 14 con codificación WinAnsi) y §7.4.4.4 (FlateDecode con predictores PNG, que
// permite incrustar los datos de un PNG sin recomprimirlos). Los anchos de letra son las métricas AFM de Adobe para
// Helvetica y Helvetica-Bold (caracteres 32 a 255 de WinAnsi).

export const A4 = { ancho: 595.28, alto: 841.89 };

// Ancho de cada letra, en milésimas de em (códigos 32 a 255 de WinAnsi).
const ANCHOS = {
  normal: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350,
    556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
  ],
  negrita: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350,
    556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
    611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
  ],
};

// Los caracteres de 0x80 a 0x9F de WinAnsi que no son Latin-1. El resto (0xA0 a 0xFF) coincide con Latin-1.
const WINANSI = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b,
  "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99,
  "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};

/** Código WinAnsi de un carácter ("?" si la fuente no lo tiene). */
function codigo(caracter) {
  const c = caracter.codePointAt(0);
  if (c >= 32 && c < 127) return c;
  if (c >= 0xa0 && c <= 0xff) return c;
  return WINANSI[caracter] ?? 0x3f;
}

/** Ancho de un texto en puntos. */
export function anchoDeTexto(texto, tam, negrita = false) {
  const tabla = negrita ? ANCHOS.negrita : ANCHOS.normal;
  let suma = 0;
  for (const caracter of texto) suma += tabla[codigo(caracter) - 32] ?? 0;
  return (suma * tam) / 1000;
}

/** Recorta un texto con "…" para que entre en `max` puntos. */
export function recortarTexto(texto, max, tam, negrita = false) {
  if (anchoDeTexto(texto, tam, negrita) <= max) return texto;
  const letras = [...texto];
  while (letras.length && anchoDeTexto(`${letras.join("")}…`, tam, negrita) > max) letras.pop();
  return `${letras.join("").trimEnd()}…`;
}

const num = (n) => String(Number(n.toFixed(3)));

/** "#e62822" -> "0.902 0.157 0.133" (rojo, verde y azul de 0 a 1, como los pide el PDF). */
function color(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Color no válido: ${hex}`);
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => num(x / 255)).join(" ");
}

/** El texto como cadena literal de PDF: escapa \ ( ) y deja los códigos de 127 en adelante como escapes octales. */
function literal(texto) {
  let r = "";
  for (const caracter of texto) {
    const c = codigo(caracter);
    if (c === 0x28 || c === 0x29 || c === 0x5c) r += `\\${String.fromCharCode(c)}`;
    else if (c < 127) r += String.fromCharCode(c);
    else r += `\\${c.toString(8).padStart(3, "0")}`;
  }
  return `(${r})`;
}

/** Una página: se dibuja con rect, linea, texto e imagen. `y` siempre se cuenta desde el borde de arriba. */
class Pagina {
  constructor(alto) {
    this.alto = alto;
    this.operaciones = [];
    this.imagenes = new Set();
  }

  /** Rectángulo (con esquinas redondeadas si hay `radio`), relleno y/o con borde. */
  rect(x, y, ancho, alto, { relleno = null, borde = null, anchoBorde = 0.5, radio = 0 } = {}) {
    const yy = this.alto - y - alto;
    const op = [];
    if (relleno) op.push(`${color(relleno)} rg`);
    if (borde) op.push(`${color(borde)} RG ${num(anchoBorde)} w`);
    if (radio > 0) {
      const r = Math.min(radio, ancho / 2, alto / 2);
      const k = r * 0.5523;
      op.push(
        `${num(x + r)} ${num(yy)} m`,
        `${num(x + ancho - r)} ${num(yy)} l`,
        `${num(x + ancho - r + k)} ${num(yy)} ${num(x + ancho)} ${num(yy + r - k)} ${num(x + ancho)} ${num(yy + r)} c`,
        `${num(x + ancho)} ${num(yy + alto - r)} l`,
        `${num(x + ancho)} ${num(yy + alto - r + k)} ${num(x + ancho - r + k)} ${num(yy + alto)} ${num(x + ancho - r)} ${num(yy + alto)} c`,
        `${num(x + r)} ${num(yy + alto)} l`,
        `${num(x + r - k)} ${num(yy + alto)} ${num(x)} ${num(yy + alto - r + k)} ${num(x)} ${num(yy + alto - r)} c`,
        `${num(x)} ${num(yy + r)} l`,
        `${num(x)} ${num(yy + r - k)} ${num(x + r - k)} ${num(yy)} ${num(x + r)} ${num(yy)} c`,
        "h",
      );
    } else {
      op.push(`${num(x)} ${num(yy)} ${num(ancho)} ${num(alto)} re`);
    }
    op.push(relleno && borde ? "B" : relleno ? "f" : "S");
    this.operaciones.push(`q ${op.join(" ")} Q`);
  }

  linea(x1, y1, x2, y2, { color: c = "#000000", ancho = 0.5 } = {}) {
    this.operaciones.push(`q ${color(c)} RG ${num(ancho)} w ${num(x1)} ${num(this.alto - y1)} m ${num(x2)} ${num(this.alto - y2)} l S Q`);
  }

  /** Texto con la línea base en `y`. `alinear`: "izq" (x es el borde izquierdo), "der" (x es el borde derecho) o "centro". */
  texto(texto, x, y, { tam = 10, negrita = false, color: c = "#000000", alinear = "izq" } = {}) {
    if (texto === "" || texto == null) return;
    const t = String(texto);
    const ancho = anchoDeTexto(t, tam, negrita);
    const xx = alinear === "der" ? x - ancho : alinear === "centro" ? x - ancho / 2 : x;
    this.operaciones.push(`BT ${color(c)} rg /${negrita ? "F2" : "F1"} ${num(tam)} Tf ${num(xx)} ${num(this.alto - y)} Td ${literal(t)} Tj ET`);
  }

  /**
   * Dibuja una imagen registrada con DocumentoPdf.agregarImagen. Con `recorte` ({ x, y, ancho, alto }) solo se ve lo que cae
   * dentro de ese rectángulo (lo que sobresale no se dibuja).
   */
  imagen(nombre, x, y, ancho, alto, { recorte = null } = {}) {
    this.imagenes.add(nombre);
    const r = recorte ? `${num(recorte.x)} ${num(this.alto - recorte.y - recorte.alto)} ${num(recorte.ancho)} ${num(recorte.alto)} re W n ` : "";
    this.operaciones.push(`q ${r}${num(ancho)} 0 0 ${num(alto)} ${num(x)} ${num(this.alto - y - alto)} cm /${nombre} Do Q`);
  }
}

/** Cada carácter de la cadena pasa a ser un byte. */
const aBytes = (cadena) => Uint8Array.from(cadena, (c) => c.charCodeAt(0) & 255);

function juntar(trozos) {
  const largo = trozos.reduce((suma, t) => suma + t.length, 0);
  const r = new Uint8Array(largo);
  let pos = 0;
  for (const t of trozos) {
    r.set(t, pos);
    pos += t.length;
  }
  return r;
}

/** Decodifica base64 (funciona en el navegador y en Node). */
export function desdeBase64(texto) {
  return Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
}

export class DocumentoPdf {
  /** `titulo`, `autor` y `fecha` (un Date) van en las propiedades del archivo; con los mismos datos el archivo sale idéntico. */
  constructor({ ancho = A4.ancho, alto = A4.alto, titulo = "", autor = "", fecha = new Date(0) } = {}) {
    this.ancho = ancho;
    this.alto = alto;
    this.titulo = titulo;
    this.autor = autor;
    this.fecha = fecha;
    this.paginas = [];
    this.imagenes = new Map();
  }

  /** Registra una imagen RGB de 8 bits con datos de PNG (los IDAT juntos): se usa luego con pagina.imagen(nombre, ...). */
  agregarImagen(nombre, { ancho, alto, datos }) {
    this.imagenes.set(nombre, { ancho, alto, datos });
  }

  nuevaPagina() {
    const pagina = new Pagina(this.alto);
    this.paginas.push(pagina);
    return pagina;
  }

  /** El archivo PDF completo. */
  bytes() {
    const partes = [];
    let largo = 0;
    const escribir = (datos) => {
      const b = typeof datos === "string" ? aBytes(datos) : datos;
      partes.push(b);
      largo += b.length;
    };
    const posiciones = [];
    const objeto = (id, cuerpo) => {
      posiciones[id] = largo;
      escribir(`${id} 0 obj\n`);
      escribir(cuerpo);
      escribir("\nendobj\n");
    };
    const flujo = (diccionario, datos) =>
      juntar([aBytes(`<< ${diccionario} /Length ${datos.length} >>\nstream\n`), datos, aBytes("\nendstream")]);

    // Numeración: 1 catálogo, 2 páginas, 3 y 4 fuentes, 5 propiedades, luego las imágenes y, por cada página, la página y su contenido.
    const nombres = [...this.imagenes.keys()];
    const idImagen = new Map(nombres.map((n, i) => [n, 6 + i]));
    const primeraPagina = 6 + nombres.length;
    const idPagina = (i) => primeraPagina + i * 2;

    escribir("%PDF-1.7\n%âãÏÓ\n"); // la 2.ª línea (bytes altos) avisa a los programas que el archivo es binario
    objeto(1, "<< /Type /Catalog /Pages 2 0 R >>");
    objeto(2, `<< /Type /Pages /Count ${this.paginas.length} /Kids [${this.paginas.map((_, i) => `${idPagina(i)} 0 R`).join(" ")}] >>`);
    objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objeto(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const f = this.fecha;
    const d2 = (n) => String(n).padStart(2, "0");
    const fechaPdf = `D:${f.getUTCFullYear()}${d2(f.getUTCMonth() + 1)}${d2(f.getUTCDate())}${d2(f.getUTCHours())}${d2(f.getUTCMinutes())}${d2(f.getUTCSeconds())}Z`;
    objeto(5, `<< /Title ${literal(this.titulo)} /Author ${literal(this.autor)} /Creator (Copani Caballito) /Producer (Copani Caballito) /CreationDate (${fechaPdf}) >>`);
    for (const nombre of nombres) {
      const im = this.imagenes.get(nombre);
      const dic = `/Type /XObject /Subtype /Image /Width ${im.ancho} /Height ${im.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${im.ancho} >>`;
      objeto(idImagen.get(nombre), flujo(dic, im.datos));
    }
    this.paginas.forEach((pagina, i) => {
      const xobjetos = [...pagina.imagenes].map((n) => `/${n} ${idImagen.get(n)} 0 R`).join(" ");
      objeto(
        idPagina(i),
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(this.ancho)} ${num(this.alto)}] /Contents ${idPagina(i) + 1} 0 R ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjetos ? ` /XObject << ${xobjetos} >>` : ""} >> >>`,
      );
      objeto(idPagina(i) + 1, flujo("", aBytes(pagina.operaciones.join("\n"))));
    });

    const inicioXref = largo;
    const total = primeraPagina + this.paginas.length * 2;
    let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let id = 1; id < total; id += 1) xref += `${String(posiciones[id]).padStart(10, "0")} 00000 n \n`;
    escribir(xref);
    escribir(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
    return juntar(partes);
  }
}
