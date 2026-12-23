// Acceso a los datos. Dos modos con la misma interfaz:
//  - "nube": Firebase (login con email y contraseña + Firestore). Se usa si firebase-config.js tiene apiKey.
//  - "demo": datos de ejemplo en este navegador, sin login. Se usa mientras no haya apiKey.
//
// Colecciones: `gastos` (gastos de una sola vez), `recurrentes` (una serie por cada gasto que se repite todos
// los meses; ver "Gastos recurrentes" en logica.js), `cierres` (una copia congelada de cada mes terminado, de
// donde sale su Excel; ver "Reporte mensual" en logica.js), `disponibilidad` (un solo documento, "actual", con lo
// que hay en Mercado Pago, Mercado Pago Futuro, Galicia y Efectivo; lo ven y lo cargan todos) y `usuarios` (un
// documento por persona, con su identificador, para que cambiar el email de ingreso no le quite el acceso).
// `deuda` (un solo documento, "copani": la deuda congelada con el proveedor principal, con su fecha; ver "Deuda Copani" en
// logica.js; los remitos son gastos comunes con dos campos más, no tienen colección propia).
// `efectivo` (un documento por movimiento de efectivo cargado a mano: ingreso o egreso; los pagos en efectivo NO se guardan acá,
// salen de los pagos de los gastos; ver "Efectivo" en logica.js).
// Para las notificaciones push: `suscripciones` (un documento por dispositivo que las recibe), `eventos` (cada pago
// registrado, que el programa de envío convierte en una notificación) y `config/push` (las claves de envío, se crean una vez).
import { firebaseConfig } from "./firebase-config.js";
import { hoyISO, mesDe, crearSerie } from "./logica.js";

const VERSION_FIREBASE = "12.19.0"; // la misma que usa el formulario web de Lavanda Suite
const CLAVE_DEMO = "copani-demo-gastos-v1";
const CLAVE_DEMO_REC = "copani-demo-recurrentes-v1";
const CLAVE_DEMO_CIERRES = "copani-demo-cierres-v1";
const CLAVE_DEMO_DISP = "copani-demo-disponibilidad-v1";
const CLAVE_DEMO_DEUDA = "copani-demo-deuda-v1";
const CLAVE_DEMO_EFECTIVO = "copani-demo-efectivo-v1";

export async function crearDatos() {
  return firebaseConfig.apiKey ? crearNube() : crearDemo();
}

// Firestore no acepta campos "undefined": se limpian dando una vuelta por JSON.
const limpio = (objeto) => JSON.parse(JSON.stringify(objeto));

// ---- Nube (Firebase) -----------------------------------------------------------------------

async function crearNube() {
  const base = `https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}`;
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  const coleccion = fs.collection(db, "gastos");
  const coleccionRec = fs.collection(db, "recurrentes");
  const coleccionCierres = fs.collection(db, "cierres");
  const refDisponibilidad = fs.doc(db, "disponibilidad", "actual");
  const refDeuda = fs.doc(db, "deuda", "copani");
  const coleccionEfectivo = fs.collection(db, "efectivo");
  const coleccionEventos = fs.collection(db, "eventos");
  const lista = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const sinSesion = () => Object.assign(new Error("No hay una sesión iniciada"), { code: "auth/no-current-user" });

  return {
    modo: "nube",
    alCambiarSesion(cb) {
      auth.onAuthStateChanged(a, (u) => cb(u ? { email: u.email } : null));
    },
    ingresar(email, clave) {
      return auth.signInWithEmailAndPassword(a, email, clave);
    },
    salir() {
      return auth.signOut(a);
    },
    restablecerClave(email) {
      return auth.sendPasswordResetEmail(a, email);
    },
    /** Cambia la contraseña. Firebase exige haber ingresado hace poco: se vuelve a verificar la contraseña actual. */
    async cambiarClave(actual, nueva) {
      const u = a.currentUser;
      if (!u?.email) throw sinSesion();
      await auth.reauthenticateWithCredential(u, auth.EmailAuthProvider.credential(u.email, actual));
      await auth.updatePassword(u, nueva);
    },
    /**
     * Pide cambiar el email de ingreso. Firebase manda un mail con un link al email NUEVO y recién cuando se abre ese
     * link cambia el email (hasta entonces se sigue ingresando con el de siempre).
     */
    async pedirCambioEmail(clave, nuevoEmail) {
      const u = a.currentUser;
      if (!u?.email) throw sinSesion();
      await auth.reauthenticateWithCredential(u, auth.EmailAuthProvider.credential(u.email, clave));
      await auth.verifyBeforeUpdateEmail(u, nuevoEmail);
    },
    /**
     * Registra a la persona por su identificador (uid) en `usuarios`. Las reglas dejan entrar por email o por estar
     * registrado: así, después de cambiar el email de ingreso, el acceso sigue. Devuelve true si quedó registrada
     * (false/error si las reglas todavía no lo permiten).
     */
    async inscribirUsuario() {
      const u = a.currentUser;
      if (!u) return false;
      const ref = fs.doc(db, "usuarios", u.uid);
      if (!(await fs.getDoc(ref)).exists()) await fs.setDoc(ref, { email: u.email, creadoEn: new Date().toISOString() });
      return true;
    },

    // Gastos de una sola vez
    escucharGastos(cb, cbError) {
      return fs.onSnapshot(coleccion, (snap) => cb(lista(snap)), cbError);
    },
    async guardar(gasto) {
      const { id, ...datos } = gasto; // el id es el nombre del documento, no un campo
      const ref = id ? fs.doc(db, "gastos", id) : fs.doc(coleccion);
      await fs.setDoc(ref, limpio(datos));
      return ref.id;
    },
    /** Guarda varios gastos juntos: se guardan todos o ninguno (un pago repartido entre varios remitos). */
    async guardarVarios(lista) {
      const lote = fs.writeBatch(db);
      for (const { id, ...datos } of lista) lote.set(fs.doc(db, "gastos", id), limpio(datos));
      await lote.commit();
    },
    /** Guarda varios gastos y borra otro, todo junto o nada (eliminar un remito pasando a otro lo que bajó la deuda). */
    async guardarVariosYBorrar(lista, idABorrar) {
      const lote = fs.writeBatch(db);
      for (const { id, ...datos } of lista) lote.set(fs.doc(db, "gastos", id), limpio(datos));
      lote.delete(fs.doc(db, "gastos", idABorrar));
      await lote.commit();
    },
    borrar(id) {
      return fs.deleteDoc(fs.doc(db, "gastos", id));
    },

    // Gastos recurrentes (una serie por gasto)
    escucharRecurrentes(cb, cbError) {
      return fs.onSnapshot(coleccionRec, (snap) => cb(lista(snap)), cbError);
    },
    async guardarSerie(serie) {
      const { id, ...datos } = serie;
      const ref = id ? fs.doc(db, "recurrentes", id) : fs.doc(coleccionRec);
      await fs.setDoc(ref, limpio(datos));
      return ref.id;
    },
    /** Guarda solo el estado y los pagos de un mes: no pisa lo que otra persona cambie en otros meses. */
    guardarOcurrencia(serieId, mes, ocurrencia) {
      return fs.updateDoc(fs.doc(db, "recurrentes", serieId), new fs.FieldPath("meses", mes), limpio(ocurrencia));
    },
    borrarSerie(id) {
      return fs.deleteDoc(fs.doc(db, "recurrentes", id));
    },
    /** Pasa un gasto de una sola vez a recurrente: crea la serie y borra el gasto, todo junto. */
    async convertirEnRecurrente(gastoId, serie) {
      const { id, ...datos } = serie;
      const lote = fs.writeBatch(db);
      lote.set(fs.doc(coleccionRec), limpio(datos));
      lote.delete(fs.doc(db, "gastos", gastoId));
      await lote.commit();
    },

    // Cierres de mes (copias congeladas; se crean una sola vez y después no se modifican)
    escucharCierres(cb, cbError) {
      return fs.onSnapshot(coleccionCierres, (snap) => cb(lista(snap)), cbError);
    },
    /** Guarda el cierre de un mes ({ mes, cerradoEn, filas }). El documento se llama como el mes. */
    guardarCierre(cierre) {
      return fs.setDoc(fs.doc(db, "cierres", cierre.mes), limpio(cierre));
    },

    // Notificaciones push (ver docs/notificaciones.js)
    soportaNotificaciones: true,
    async leerClavesPush() {
      const snap = await fs.getDoc(fs.doc(db, "config", "push"));
      return snap.exists() ? snap.data() : null;
    },
    /** Crea las claves de envío. Las reglas solo dejan crearlas una vez: si otro dispositivo se adelantó, falla. */
    crearClavesPush(claves) {
      return fs.setDoc(fs.doc(db, "config", "push"), limpio(claves));
    },
    guardarSuscripcion(id, suscripcion) {
      return fs.setDoc(fs.doc(db, "suscripciones", id), limpio(suscripcion));
    },
    borrarSuscripcion(id) {
      return fs.deleteDoc(fs.doc(db, "suscripciones", id));
    },
    /** Deja anotado un pago (el programa de envío lo avisa y lo marca como enviado). */
    registrarEvento(evento) {
      return fs.setDoc(fs.doc(coleccionEventos), limpio(evento));
    },

    // Disponibilidad: lo que hay en cada lugar (un solo documento compartido)
    escucharDisponibilidad(cb, cbError) {
      return fs.onSnapshot(refDisponibilidad, (snap) => cb(snap.exists() ? snap.data() : null), cbError);
    },
    /** Guarda uno o más montos ({ mp: 1000 }) sin pisar los que otra persona cargó en los demás lugares. */
    guardarDisponibilidad(parcial) {
      return fs.setDoc(
        refDisponibilidad,
        limpio({ ...parcial, actualizadoEn: new Date().toISOString(), por: a.currentUser?.email ?? "" }),
        { merge: true },
      );
    },

    // Deuda Copani: la deuda congelada ({ monto, fecha, cargadoEn, por }); un solo documento compartido
    escucharDeuda(cb, cbError) {
      return fs.onSnapshot(refDeuda, (snap) => cb(snap.exists() ? snap.data() : null), cbError);
    },
    /** Reemplaza la deuda por un monto y una fecha nuevos ({ monto, fecha }); guarda cuándo y quién la cargó. */
    guardarDeuda({ monto, fecha }) {
      return fs.setDoc(refDeuda, limpio({ monto, fecha, cargadoEn: new Date().toISOString(), por: a.currentUser?.email ?? "" }));
    },

    // Efectivo: los movimientos cargados a mano ({ fecha, tipo, monto, concepto, creadoEn, por })
    escucharEfectivo(cb, cbError) {
      return fs.onSnapshot(coleccionEfectivo, (snap) => cb(lista(snap)), cbError);
    },
    /** Guarda un movimiento (nuevo si no trae id, o el mismo reemplazado) y devuelve su id. */
    async guardarMovimientoEfectivo(movimiento) {
      const { id, ...datos } = movimiento;
      const ref = id ? fs.doc(db, "efectivo", id) : fs.doc(coleccionEfectivo);
      await fs.setDoc(ref, limpio(datos));
      return ref.id;
    },
    borrarMovimientoEfectivo(id) {
      return fs.deleteDoc(fs.doc(db, "efectivo", id));
    },
  };
}

// ---- Demo (solo este navegador) ------------------------------------------------------------

function ejemplos() {
  const desdeHoy = (dias) => {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return hoyISO(d);
  };
  return [
    { id: "ej1", descripcion: "Alquiler (ejemplo)", monto: 450000, fechaPago: desdeHoy(-3), estado: "a_pagar", rubro: "alquiler", formaPago: "manual_galicia", pagos: [{ fecha: desdeHoy(-10), monto: 150000 }] },
    { id: "ej2", descripcion: "Proveedor (ejemplo)", monto: 120000, fechaPago: desdeHoy(4), estado: "a_pagar", rubro: "compra_insumos", formaPago: "manual_mp", pagos: [] },
    { id: "ej3", descripcion: "Electricidad (ejemplo)", monto: 38000, fechaPago: desdeHoy(12), estado: "estimado", rubro: "servicio", formaPago: "debito_galicia", pagos: [] },
    { id: "ej4", descripcion: "Internet (ejemplo)", monto: 25000, fechaPago: desdeHoy(-8), estado: "pagado", rubro: "servicio", formaPago: "debito_mp", pagos: [{ fecha: desdeHoy(-8), monto: 25000 }] },
  ];
}

function ejemplosRecurrentes() {
  const mesPasado = new Date();
  mesPasado.setDate(1);
  mesPasado.setMonth(mesPasado.getMonth() - 1);
  const fecha = `${mesDe(hoyISO(mesPasado))}-10`;
  const serie = crearSerie({
    descripcion: "Expensas (ejemplo)", monto: 85000, fechaPago: fecha, estado: "a_pagar",
    rubro: "servicio", formaPago: "debito_galicia", pagos: [],
  });
  return [{ id: "rec1", ...serie }];
}

function crearDemo() {
  const leer = (clave) => {
    try {
      return localStorage.getItem(clave);
    } catch {
      return null;
    }
  };
  const guardadoGastos = leer(CLAVE_DEMO);
  const guardadoRec = leer(CLAVE_DEMO_REC);
  const guardadoCierres = leer(CLAVE_DEMO_CIERRES);
  const guardadoDisp = leer(CLAVE_DEMO_DISP);
  const guardadoDeuda = leer(CLAVE_DEMO_DEUDA);
  const guardadoEfectivo = leer(CLAVE_DEMO_EFECTIVO);
  let gastos = guardadoGastos ? JSON.parse(guardadoGastos) : ejemplos();
  // Los ejemplos recurrentes solo aparecen la primera vez (si ya había gastos guardados, no se agregan).
  let series = guardadoRec ? JSON.parse(guardadoRec) : guardadoGastos ? [] : ejemplosRecurrentes();
  let cierres = guardadoCierres ? JSON.parse(guardadoCierres) : [];
  let disponibilidad = guardadoDisp ? JSON.parse(guardadoDisp) : null;
  let deuda = guardadoDeuda ? JSON.parse(guardadoDeuda) : null;
  let efectivo = guardadoEfectivo ? JSON.parse(guardadoEfectivo) : [];

  const oyentes = new Set();
  const oyentesRec = new Set();
  const oyentesCierres = new Set();
  const oyentesDisp = new Set();
  const oyentesDeuda = new Set();
  const oyentesEfectivo = new Set();
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const cambiaron = () => {
    try {
      localStorage.setItem(CLAVE_DEMO, JSON.stringify(gastos));
      localStorage.setItem(CLAVE_DEMO_REC, JSON.stringify(series));
      localStorage.setItem(CLAVE_DEMO_CIERRES, JSON.stringify(cierres));
      localStorage.setItem(CLAVE_DEMO_DISP, JSON.stringify(disponibilidad));
      localStorage.setItem(CLAVE_DEMO_DEUDA, JSON.stringify(deuda));
      localStorage.setItem(CLAVE_DEMO_EFECTIVO, JSON.stringify(efectivo));
    } catch {
      // sin almacenamiento: los datos de la demo viven solo mientras la página está abierta
    }
    oyentes.forEach((cb) => cb(copia(gastos)));
    oyentesRec.forEach((cb) => cb(copia(series)));
    oyentesCierres.forEach((cb) => cb(copia(cierres.map((c) => ({ id: c.mes, ...c })))));
    oyentesDisp.forEach((cb) => cb(copia(disponibilidad)));
    oyentesDeuda.forEach((cb) => cb(copia(deuda)));
    oyentesEfectivo.forEach((cb) => cb(copia(efectivo)));
  };
  const nuevoId = (prefijo) => `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  return {
    modo: "demo",
    alCambiarSesion(cb) {
      cb({ email: "demo" });
    },
    async ingresar() {},
    async salir() {},
    async restablecerClave() {},
    // En la demo no hay cuentas: estas opciones no se muestran.
    async cambiarClave() { throw Object.assign(new Error("La demo no tiene cuentas"), { code: "demo" }); },
    async pedirCambioEmail() { throw Object.assign(new Error("La demo no tiene cuentas"), { code: "demo" }); },
    async inscribirUsuario() { return false; },

    escucharGastos(cb) {
      oyentes.add(cb);
      cb(copia(gastos));
      return () => oyentes.delete(cb);
    },
    async guardar(gasto) {
      const { id, ...datos } = gasto;
      const idFinal = id ?? nuevoId("demo");
      gastos = [...gastos.filter((g) => g.id !== idFinal), { id: idFinal, ...datos }];
      cambiaron();
      return idFinal;
    },
    async guardarVarios(lista) {
      const ids = new Set(lista.map((g) => g.id));
      gastos = [...gastos.filter((g) => !ids.has(g.id)), ...lista.map(({ id, ...datos }) => ({ id, ...copia(datos) }))];
      cambiaron();
    },
    async guardarVariosYBorrar(lista, idABorrar) {
      const ids = new Set(lista.map((g) => g.id));
      gastos = [...gastos.filter((g) => !ids.has(g.id) && g.id !== idABorrar), ...lista.map(({ id, ...datos }) => ({ id, ...copia(datos) }))];
      cambiaron();
    },
    async borrar(id) {
      gastos = gastos.filter((g) => g.id !== id);
      cambiaron();
    },

    escucharRecurrentes(cb) {
      oyentesRec.add(cb);
      cb(copia(series));
      return () => oyentesRec.delete(cb);
    },
    async guardarSerie(serie) {
      const { id, ...datos } = serie;
      const idFinal = id ?? nuevoId("rec");
      series = [...series.filter((s) => s.id !== idFinal), { id: idFinal, ...copia(datos) }];
      cambiaron();
      return idFinal;
    },
    async guardarOcurrencia(serieId, mes, ocurrencia) {
      series = series.map((s) => (s.id === serieId ? { ...s, meses: { ...s.meses, [mes]: copia(ocurrencia) } } : s));
      cambiaron();
    },
    async borrarSerie(id) {
      series = series.filter((s) => s.id !== id);
      cambiaron();
    },
    async convertirEnRecurrente(gastoId, serie) {
      const { id, ...datos } = serie;
      gastos = gastos.filter((g) => g.id !== gastoId);
      series = [...series, { id: nuevoId("rec"), ...copia(datos) }];
      cambiaron();
    },

    escucharCierres(cb) {
      oyentesCierres.add(cb);
      cb(copia(cierres.map((c) => ({ id: c.mes, ...c }))));
      return () => oyentesCierres.delete(cb);
    },
    async guardarCierre(cierre) {
      // Igual que en la nube: un mes ya cerrado no se puede volver a guardar.
      if (cierres.some((c) => c.mes === cierre.mes)) {
        throw Object.assign(new Error("El mes ya estaba cerrado"), { code: "permission-denied" });
      }
      cierres = [...cierres, copia(cierre)];
      cambiaron();
    },

    // En la demo no hay notificaciones (no hay cuentas ni servidor): estas operaciones no hacen nada.
    soportaNotificaciones: false,
    async leerClavesPush() { return null; },
    async crearClavesPush() {},
    async guardarSuscripcion() {},
    async borrarSuscripcion() {},
    async registrarEvento() {},

    escucharDisponibilidad(cb) {
      oyentesDisp.add(cb);
      cb(copia(disponibilidad));
      return () => oyentesDisp.delete(cb);
    },
    async guardarDisponibilidad(parcial) {
      disponibilidad = { ...(disponibilidad ?? {}), ...copia(parcial), actualizadoEn: new Date().toISOString(), por: "demo" };
      cambiaron();
    },

    escucharDeuda(cb) {
      oyentesDeuda.add(cb);
      cb(copia(deuda));
      return () => oyentesDeuda.delete(cb);
    },
    async guardarDeuda({ monto, fecha }) {
      deuda = { monto, fecha, cargadoEn: new Date().toISOString(), por: "demo" };
      cambiaron();
    },

    escucharEfectivo(cb) {
      oyentesEfectivo.add(cb);
      cb(copia(efectivo));
      return () => oyentesEfectivo.delete(cb);
    },
    async guardarMovimientoEfectivo(movimiento) {
      const { id, ...datos } = movimiento;
      const idFinal = id ?? nuevoId("efe");
      efectivo = [...efectivo.filter((m) => m.id !== idFinal), { id: idFinal, ...copia(datos) }];
      cambiaron();
      return idFinal;
    },
    async borrarMovimientoEfectivo(id) {
      efectivo = efectivo.filter((m) => m.id !== id);
      cambiaron();
    },
  };
}
