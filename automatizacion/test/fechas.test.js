import { test } from "node:test";
import assert from "node:assert/strict";
import { ahoraAR } from "../fechas.js";

test("hora de Argentina a partir de la hora UTC (3 horas menos)", () => {
  assert.deepEqual(ahoraAR(new Date("2026-12-01T00:05:00Z")), { fecha: "2026-11-30", hora: 21, minuto: 5 });
  assert.deepEqual(ahoraAR(new Date("2026-12-01T02:59:00Z")), { fecha: "2026-11-30", hora: 23, minuto: 59 });
  assert.deepEqual(ahoraAR(new Date("2026-12-01T03:00:00Z")), { fecha: "2026-12-01", hora: 0, minuto: 0 }); // medianoche argentina
  assert.deepEqual(ahoraAR(new Date("2026-12-04T11:05:00Z")), { fecha: "2026-12-04", hora: 8, minuto: 5 }); // cuando corre el aviso de vencimientos
});
