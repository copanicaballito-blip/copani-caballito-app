// Calcula y guarda la "versión" de la app web, que usa el aviso de actualización (docs/actualizacion.js).
//
// La versión es un código corto calculado con el CONTENIDO de todos los archivos de docs/ (menos los dos archivos
// de versión). Si algo cambia en docs/, el código cambia solo: no hay números que acordarse de subir.
//   npm run actualizar-version   -> reescribe docs/version.js y docs/version.json (solo si cambió algo)
// `npm test` falla si docs/ cambió y la versión guardada quedó vieja (test/version.test.js).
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

/** Escribe docs/version.js y docs/version.json. Si la versión no cambió, no toca nada. */
export function actualizarVersion(carpeta, { ahora = new Date() } = {}) {
  const version = calcularVersion(carpeta);
  const rutaJson = join(carpeta, "version.json");
  const rutaJs = join(carpeta, "version.js");
  let anterior = null;
  if (existsSync(rutaJson)) {
    try { anterior = JSON.parse(readFileSync(rutaJson, "utf8")); } catch { anterior = null; }
  }
  const archivos = archivosParaRefrescar(carpeta);
  const igual = anterior?.version === version
    && JSON.stringify(anterior.archivos) === JSON.stringify(archivos)
    && existsSync(rutaJs) && readFileSync(rutaJs, "utf8").includes(`"${version}"`);
  if (igual) return { version, cambio: false };
  const fecha = anterior?.version === version && anterior.fecha ? anterior.fecha : fechaDeHoy(ahora);
  writeFileSync(rutaJson, `${JSON.stringify({ version, fecha, archivos }, null, 2)}\n`);
  writeFileSync(rutaJs, `// Generado por \`npm run actualizar-version\` (scripts/version.js). No editar a mano.\nexport const VERSION = "${version}";\n`);
  return { version, cambio: true };
}

// Al correrlo desde la terminal (npm run actualizar-version)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const docs = fileURLToPath(new URL("../docs", import.meta.url));
  const { version, cambio } = actualizarVersion(docs);
  console.log(cambio ? `Versión actualizada: ${version}` : `La versión ya estaba al día: ${version}`);
}
