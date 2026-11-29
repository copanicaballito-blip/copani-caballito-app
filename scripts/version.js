// Calcula y guarda la "versión" de la app web, que usa el aviso de actualización (docs/actualizacion.js).
//
// Cada versión tiene DOS datos:
//  - el SELLO: código corto calculado con el CONTENIDO de todos los archivos de docs/ (menos los dos archivos de
//    versión). Si algo cambia en docs/, el sello cambia solo: así la app sabe que hay algo nuevo sin que nadie lo avise.
//  - el NÚMERO ("1.1.0"): el que ve la gente (portada, Configuración, aviso). Se sube a mano en "version" de package.json
//    cuando se publica algo para el equipo (funciones nuevas: 2.º número; arreglos: 3.º).
//   npm run actualizar-version   -> reescribe docs/version.js y docs/version.json (solo si cambió algo; la fecha de la
//                                   versión es el día en que cambió el sello o el número)
// `npm test` falla si docs/ cambió y el sello guardado quedó viejo, o si el número no coincide (test/version.test.js).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ARCHIVOS_DE_VERSION = new Set(["version.js", "version.json"]);
const ES_TEXTO = /\.(js|css|html|json|webmanifest|svg|txt)$/i;
// Lo que el aviso de actualización vuelve a bajar: el código y los estilos (no las imágenes).
const SE_REFRESCA = /\.(js|css|html|webmanifest)$/i;

/** Rutas (con "/") de los archivos publicados dentro de `carpeta`, ordenadas. Sin archivos ocultos. */
export function listarArchivos(carpeta) {
  const lista = [];
  const recorrer = (sub) => {
    for (const entrada of readdirSync(join(carpeta, sub), { withFileTypes: true })) {
      if (entrada.name.startsWith(".")) continue;
      const ruta = sub ? `${sub}/${entrada.name}` : entrada.name;
      if (entrada.isDirectory()) recorrer(ruta);
      else if (!ARCHIVOS_DE_VERSION.has(ruta)) lista.push(ruta);
    }
  };
  recorrer("");
  return lista.sort();
}

/** Los archivos que el aviso de actualización tiene que volver a bajar (los de código). */
export function archivosParaRefrescar(carpeta) {
  return [...listarArchivos(carpeta).filter((ruta) => SE_REFRESCA.test(ruta)), "version.js"].sort();
}

/** Código de 12 letras/números según el contenido de los archivos. Los saltos de línea de Windows no lo cambian. */
export function calcularVersion(carpeta) {
  const hash = createHash("sha256");
  for (const ruta of listarArchivos(carpeta)) {
    let bytes = readFileSync(join(carpeta, ruta));
    if (ES_TEXTO.test(ruta)) bytes = Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
    hash.update(`${ruta}\0${bytes.length}\0`).update(bytes).update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

/** Fecha de hoy en Argentina, "aaaa-mm-dd". */
export function fechaDeHoy(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(ahora);
}

/** Número de versión que se ve ("1.1.0"): el campo "version" de package.json. */
export function numeroDeVersion(rutaPackage = join(fileURLToPath(new URL("..", import.meta.url)), "package.json")) {
  return JSON.parse(readFileSync(rutaPackage, "utf8")).version;
}

/** Escribe docs/version.js y docs/version.json. Si no cambió ni el sello ni el número, no toca nada. */
export function actualizarVersion(carpeta, { ahora = new Date(), numero = numeroDeVersion() } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(numero)) throw new Error(`El número de versión tiene que ser como 1.2.0 (package.json dice "${numero}").`);
  const version = calcularVersion(carpeta);
  const rutaJson = join(carpeta, "version.json");
  const rutaJs = join(carpeta, "version.js");
  let anterior = null;
  if (existsSync(rutaJson)) {
    try { anterior = JSON.parse(readFileSync(rutaJson, "utf8")); } catch { anterior = null; }
  }
  const archivos = archivosParaRefrescar(carpeta);
  const mismaVersion = anterior?.version === version && anterior?.numero === numero;
  const igual = mismaVersion
    && JSON.stringify(anterior.archivos) === JSON.stringify(archivos)
    && existsSync(rutaJs) && readFileSync(rutaJs, "utf8") === textoVersionJs(version, numero, anterior.fecha);
  if (igual) return { version, numero, cambio: false };
  const fecha = mismaVersion && anterior.fecha ? anterior.fecha : fechaDeHoy(ahora);
  writeFileSync(rutaJson, `${JSON.stringify({ version, numero, fecha, archivos }, null, 2)}\n`);
  writeFileSync(rutaJs, textoVersionJs(version, numero, fecha));
  return { version, numero, cambio: true };
}

/** Contenido de docs/version.js: lo que la app tiene cargado de sí misma. */
function textoVersionJs(version, numero, fecha) {
  return [
    "// Generado por `npm run actualizar-version` (scripts/version.js). No editar a mano.",
    `export const VERSION = "${version}"; // sello: cambia solo cuando cambia algo en docs/`,
    `export const NUMERO = "${numero}"; // el que se ve (package.json)`,
    `export const FECHA = "${fecha}"; // fecha de release`,
    "",
  ].join("\n");
}

// Al correrlo desde la terminal (npm run actualizar-version)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const docs = fileURLToPath(new URL("../docs", import.meta.url));
  const { version, numero, cambio } = actualizarVersion(docs);
  console.log(cambio ? `Versión actualizada: ${numero} (sello ${version})` : `La versión ya estaba al día: ${numero} (sello ${version})`);
}
