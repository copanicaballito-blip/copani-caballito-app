import { test } from "node:test";
import assert from "node:assert/strict";
import { crearSerie } from "../../docs/logica.js";
import { gastosQueVencenHoy, notificacionDeEvento, notificacionDePrueba, notificacionDeVencimientos } from "../notificaciones.js";

const g = (id, descripcion, monto, fechaPago, extra = {}) => ({ id, descripcion, monto, fechaPago, estado: "a_pagar", pagos: [], ...extra });

test("pago registrado: quién pagó, cuánto, de qué gasto y cuánto saldo queda", () => {
  const n = notificacionDeEvento({ id: "e1", tipo: "pago", descripcion: "Proveedor", monto: 20000, saldo: 100000, por: "ana.perez@ejemplo.com" });
  assert.equal(n.titulo, "Pago registrado");
  assert.equal(n.cuerpo, "Ana.perez pagó $ 20.000 de “Proveedor”. Saldo pendiente: $ 100.000.");
  assert.equal(n.etiqueta, "evento-e1");
  assert.equal(n.url, "./");
  assert.match(notificacionDeEvento({ id: "e2", tipo: "pago", descripcion: "X", monto: 1, saldo: 0 }).cuerpo, /^Alguien pagó/, "sin dato de quién, no inventa");
});

test("cuenta saldada: dice que quedó pagada y con qué pago", () => {
  const n = notificacionDeEvento({ id: "e3", tipo: "saldada", descripcion: "Internet", monto: 25000, saldo: 0, por: "beto@ejemplo.com" });
  assert.equal(n.titulo, "Cuenta saldada");
  assert.equal(n.cuerpo, "“Internet” quedó pagada (último pago: $ 25.000).");
  assert.equal(n.etiqueta, "evento-e3", "cada evento es su propia notificación (no se pisan entre sí)");
});

test("los gastos que vencen hoy: sin pagar, con saldo, y con los meses de los recurrentes", () => {
  const unicos = [
    g("a", "Luz", 38000, "2026-12-04"),
    g("b", "Alquiler", 450000, "2026-12-04", { pagos: [{ fecha: "2026-12-01", monto: 100000 }] }),
    g("c", "Internet", 25000, "2026-12-04", { estado: "pagado" }),
    g("d", "Seguro", 20000, "2026-12-03"), // vencido (ayer): no es "de hoy"
    g("e", "Futuro", 90000, "2026-12-05"),
  ];
  const series = [{ id: "s1", ...crearSerie({ descripcion: "Expensas", monto: 85000, fechaPago: "2026-12-04", estado: "a_pagar", pagos: [] }) }];
  const lista = gastosQueVencenHoy(unicos, series, "2026-12-04");
  assert.deepEqual(lista.map((x) => x.descripcion), ["Alquiler", "Expensas", "Luz"], "más atrasado primero; a igual fecha, por nombre");
  const n = notificacionDeVencimientos(lista, "2026-12-04");
  assert.equal(n.titulo, "Hoy vencen 3 gastos");
  assert.equal(n.cuerpo, "Alquiler, Expensas y Luz. Total a pagar: $ 473.000."); // 350.000 (lo que falta del alquiler) + 85.000 + 38.000
  assert.equal(n.etiqueta, "vencimientos-2026-12-04");
  assert.deepEqual(gastosQueVencenHoy(unicos, [], "2026-12-06"), []);
});

test("los remitos de Copani que vencen hoy llegan como UN gasto 'Remitos Copani - fecha' (igual que en la lista de Gastos)", () => {
  const remito = (id, nro, importe, pagos = []) => ({
    id, descripcion: `Remito ${nro} · Copani`, monto: importe, fechaPago: "2026-12-04", estado: "a_pagar", rubro: "productos", pagos,
    remito: nro, fechaRemito: "2026-11-27", cargadoEn: `2026-11-27T10:00:0${id.length}Z`,
  });
  const unicos = [g("a", "Luz", 38000, "2026-12-04"), remito("r", "207", 98640.5), remito("rr", "200", 1000, [{ fecha: "2026-12-01", monto: 400 }]), remito("rrr", "N/A", 500, [{ fecha: "2026-12-02", monto: 500 }])];
  const lista = gastosQueVencenHoy(unicos, [], "2026-12-04");
  assert.deepEqual(lista.map((x) => x.descripcion), ["Luz", "Remitos Copani - 27/11/2026"]);
  const n = notificacionDeVencimientos(lista, "2026-12-04");
  assert.equal(n.titulo, "Hoy vencen 2 gastos");
  assert.equal(n.cuerpo, "Luz y Remitos Copani - 27/11/2026. Total a pagar: $ 137.240,50."); // 38.000 + 98.640,50 + 600 (lo que falta del 200)
});

test("vencimientos: singular, y con muchos gastos nombra 4 y dice cuántos más", () => {
  assert.deepEqual(
    [notificacionDeVencimientos([g("a", "Luz", 38000, "2026-12-04")], "2026-12-04").titulo, notificacionDeVencimientos([g("a", "Luz", 38000, "2026-12-04")], "2026-12-04").cuerpo],
    ["Hoy vencen 1 gasto", "Luz. Total a pagar: $ 38.000."],
  );
  const muchos = ["A", "B", "C", "D", "E", "F"].map((n, i) => g(`x${i}`, n, 1000, "2026-12-04"));
  const n = notificacionDeVencimientos(muchos, "2026-12-04");
  assert.equal(n.titulo, "Hoy vencen 6 gastos");
  assert.equal(n.cuerpo, "A, B, C, D y 2 más. Total a pagar: $ 6.000.");
  assert.equal(notificacionDeVencimientos([g("a", "Luz", 1, "2026-12-04"), g("b", "Gas", 2, "2026-12-04")], "2026-12-04").cuerpo, "Luz y Gas. Total a pagar: $ 3.");
});

test("la notificación de prueba no lleva datos reales", () => {
  const n = notificacionDePrueba();
  assert.match(n.titulo, /^\[PRUEBA\]/);
  assert.ok(!/\$/.test(n.cuerpo));
});
