// Fechas en hora de Argentina. Los programas de GitHub corren en hora UTC (3 horas adelante), así que se calcula
// explícitamente en la zona de Buenos Aires, sin depender de la hora de la máquina.

export const ZONA = "America/Argentina/Buenos_Aires";

const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Fecha ("aaaa-mm-dd") y hora que son ahora en Argentina. */
export function ahoraAR(ahora = new Date()) {
  const p = Object.fromEntries(formato.formatToParts(ahora).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}
