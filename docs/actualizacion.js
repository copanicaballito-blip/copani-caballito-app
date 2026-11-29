// Aviso de "hay una versión nueva" para quienes tienen la app instalada.
//
// La app no usa service worker. GitHub Pages manda sus archivos con `Cache-Control: max-age=600`, así que un
// celular puede seguir mostrando la versión vieja hasta 10 minutos después de publicar una nueva, y una app
// instalada que queda abierta en segundo plano puede no recargarse nunca. Por eso:
//   1. `version.json` (se publica junto a la app) dice cuál es la versión actual. Se consulta SALTEANDO la caché.
//   2. Si es distinta de la que tiene cargada la app (`VERSION`, en version.js), se muestra el aviso.
//   3. "Actualizar ahora" vuelve a bajar todos los archivos de la app saltando la caché (`cache: "reload"`:
//      va a la red y deja la copia nueva guardada) y recarga la página, que ya arranca con los archivos nuevos.
// Todo es del mismo sitio: no se descarga nada de afuera. Cualquier falla (sin internet, archivo ilegible)
// se ignora y la app sigue como estaba: un aviso de actualización nunca puede romperla.

/** Cada cuánto se vuelve a revisar con la app abierta. */
export const INTERVALO_MS = 10 * 60 * 1000;

const VERSION_VALIDA = /^[0-9a-z]{6,64}$/i;
const NUMERO_VALIDO = /^\d+\.\d+\.\d+$/;

/** ¿La versión publicada es distinta de la que tiene cargada la app? */
export function hayVersionNueva(actual, remota) {
  return Boolean(remota?.version) && remota.version !== actual;
}

/**
 * Lee version.json del servidor sin usar la caché. Devuelve { version, numero, fecha, archivos } o null si no se pudo
 * (sin conexión, respuesta rara, etc.).
 */
export async function consultarVersion({ fetchFn = fetch, base = globalThis.location?.href, ahora = Date.now } = {}) {
  try {
    // El "?t=" hace que sea una dirección distinta cada vez (tampoco la reutiliza ningún intermediario).
    const url = new URL(`version.json?t=${ahora()}`, base);
    const respuesta = await fetchFn(url.href, { cache: "no-store" });
    if (!respuesta?.ok) return null;
    const datos = await respuesta.json();
    if (typeof datos?.version !== "string" || !VERSION_VALIDA.test(datos.version)) return null;
    return {
      version: datos.version, // sello: lo que se compara
      numero: typeof datos.numero === "string" && NUMERO_VALIDO.test(datos.numero) ? datos.numero : "", // el que se ve ("1.1.0")
      fecha: typeof datos.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datos.fecha) ? datos.fecha : "",
      archivos: Array.isArray(datos.archivos) ? datos.archivos.filter((a) => typeof a === "string") : [],
    };
  } catch {
    return null;
  }
}

/**
 * Baja de nuevo (sin caché) los archivos de la app y, si todos llegaron bien, recarga la página.
 * Si alguno falla NO recarga (mezclar archivos nuevos con viejos podría romper la app): devuelve { ok: false }.
 */
export async function actualizarAhora({
  archivos, fetchFn = fetch, base = globalThis.location?.href, recargar = () => globalThis.location.reload(),
}) {
  const origen = new URL(base).origin;
  // Solo archivos del mismo sitio (la lista viene de nuestro propio version.json, pero igual se valida).
  const urls = [...new Set(archivos ?? [])]
    .map((archivo) => { try { return new URL(archivo, base); } catch { return null; } })
    .filter((url) => url && url.origin === origen);
  if (!urls.length) return { ok: false, motivo: "sin-archivos" };
  const resultados = await Promise.allSettled(urls.map(async (url) => {
    const respuesta = await fetchFn(url.href, { cache: "reload" });
    if (!respuesta.ok) throw new Error(`${url.pathname}: ${respuesta.status}`);
  }));
  const fallaron = resultados.filter((r) => r.status === "rejected");
  if (fallaron.length) return { ok: false, motivo: "descarga", fallaron: fallaron.length };
  recargar();
  return { ok: true };
}
