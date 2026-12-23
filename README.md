# Copani Caballito · Gastos

App web para llevar los **gastos por pagar**, sus **fechas de vencimiento** y los **pagos parciales**.
Funciona igual en iPhone y Android: se abre desde el navegador y se instala en la pantalla de inicio.

## Estados

| Estado | Color | Cómo se asigna |
|---|---|---|
| Estimado | amarillo | a mano |
| A pagar | naranja | a mano |
| Pagado | verde | a mano, o solo cuando los pagos parciales completan el monto |
| Vencido | rojo | solo: pasó la fecha de pago y el gasto no está pagado |

## Reportes mensuales (Excel)

El ícono de la tabla (arriba, junto a la lupa) abre **Reportes mensuales**. Cada reporte es un Excel con tres
hojas: **Resumen** (totales por estado, rubro y forma de pago), **Gastos** (el detalle, con filtros) y **Pagos**
(los pagos parciales).

- **Mes en curso:** se descarga siempre con los datos de ese momento.
- **Meses terminados:** se guardan solos la primera vez que alguien abre la app después de que termina el mes, y
  quedan **congelados**: el Excel de un mes cerrado no cambia aunque después se modifiquen gastos. El mes siguiente
  arranca su propio reporte.
- En iPhone, al tocar **Descargar Excel** se abre "Compartir": elegí **Guardar en Archivos**.

## Gastos recurrentes

Para un gasto que se paga **todos los meses** (Alquiler, Empleados, Expensas, servicios…) se tilda
**"Se repite todos los meses"** al cargarlo, o al editarlo si ya existía. Cada mes aparece solo, con los
mismos datos. El estado (Estimado / A pagar / Pagado) y los pagos parciales son de cada mes.

- **Editar** un mes cambia ese mes y **los siguientes**; los meses anteriores no cambian. Los meses
  siguientes que ya estaban pagados tampoco (se conserva lo que se pagó).
- **Dejar de repetir:** este mes y los anteriores se conservan; desde el mes siguiente ya no aparece.
- **Eliminar todo:** borra el gasto recurrente completo, con todos sus meses.

## Gastos de hoy

Las tarjetas de los gastos que **vencen hoy** y todavía no están pagos se ven en **celeste claro** (con "Vence hoy" en
negrita). Los vencidos y los que vencen otro día quedan en blanco.

En cada tarjeta el **número grande y en negrita es lo que falta pagar**: si se hizo un pago parcial, es el saldo (y debajo se lee "Saldo por pagar · Total … · Pagado …"). Los gastos pagados siguen mostrando su monto.

## Filtro por mes

Arriba de la lista se elige el mes (o **Todos los meses**). Se muestra lo que **vence ese mes**. Los gastos
**impagos de meses anteriores pasan al mes siguiente en rojo** hasta que se pagan.

## Forma de pago

Cada gasto puede tener una forma de pago (opcional): Manual - MP, Débito Automático - MP,
Manual - Galicia, Débito Automático - Galicia o Efectivo.

## Rubros y lupa

Cada gasto puede tener un rubro (opcional): Productos, Servicios, Alquiler, Compra insumos, Tarjeta,
Gastos Bancarios, Impuesto, Socios, Préstamos o Empleados.

La **lupa** (arriba a la derecha) abre el buscador: se puede escribir parte de la descripción, el rubro,
la forma de pago o el monto, y filtrar por rubro. La búsqueda respeta el mes elegido; si no hay
resultados ahí, ofrece buscar en todos los meses.

## Instalar en el celular

- **iPhone:** abrir el link en **Safari** → botón Compartir → **Agregar a pantalla de inicio**.
- **Android:** abrir el link en Chrome → menú ⋮ → **Instalar app** (o *Agregar a pantalla de inicio*).

## Disponibilidad y Pagos

Segunda solapa (abajo): sirve para decidir qué pagar sabiendo con cuánta plata contás.

1. **Pagos a mostrar:** arriba elegís el **plazo**, de **Hoy (0)** a **30 días** (por defecto **10 días**), con el selector o con los botones ‹ y › (un día más o menos). Se ven los pagos de ese plazo y el día siguiente vuelve a 10.
2. **Totales:** el **total a pagar** hasta ese plazo, que es la suma de tres partes: **Total vencido** (lo que ya pasó su fecha), **Total al día** (lo que vence hoy) y **Total por vencer** (lo que vence desde mañana hasta el último día del plazo). Cada uno con su cantidad de gastos. Cuenta lo que falta pagar de cada gasto (si ya pagaste una parte, solo el resto).
3. **Disponible:** cargás cuánto hay en **Mercado Pago, Mercado Pago Futuro y Galicia**. Lo ven todos los usuarios. El **Efectivo** no se carga acá: es el efectivo disponible de la solapa **Efectivo** (con un botón **Ver** para ir a mirarlo). Abajo se suma solo el **total disponible** y se calcula el **saldo** (si sobra) o el **faltante** (si no alcanza) contra el total a pagar del plazo elegido.
4. **¿Qué pagás?** La lista trae los gastos del plazo, en tres grupos: **Vencidos**, **Vencen hoy** y **Por vencer** (cada uno dice cuándo vence). Tildás los que vas a pagar, elegís **cuánto** (puede ser una parte) y **con qué** (de qué lugar sale). Ves al instante cuánto te queda en cada lugar; si uno se pasa, se marca en rojo y no deja registrar. **Sugerir qué pagar** arma una propuesta: paga primero lo más atrasado, con la forma de pago de cada gasto, hasta donde alcance. Si achicás el plazo, lo que habías tildado y queda afuera se saca (y te avisa).
5. **Registrar pagos:** pide confirmación, anota cada pago con la fecha de hoy (también los de gastos que todavía no vencieron; un gasto que se paga completo pasa a *Pagado*) y, si lo dejás tildado, **descuenta lo pagado de lo disponible** (Mercado Pago, Mercado Pago Futuro y Galicia). Lo que se paga **con Efectivo** baja solo el efectivo disponible de la solapa Efectivo.

## Efectivo

Cuarta solapa (abajo): el control del **efectivo disponible**, en línea para todo el equipo.

- **Efectivo disponible:** el número grande de arriba. Empezó en **$ 1.000.000 el 21/12/2026**. Es el mismo efectivo que usa **Disponibilidad y Pagos**. Si se pagó más efectivo del que había, dice **Faltante de efectivo** en rojo (no bloquea nada).
- **+ Ingreso / − Egreso:** cargás el movimiento con **fecha, monto y concepto** (por ejemplo “Caja del sábado”, “Retiro del banco”, “Cadete”). Los que cargaste a mano se pueden **corregir o eliminar** con **Editar**; el efectivo se recalcula solo.
- **Pagos en efectivo:** no hace falta cargarlos dos veces. Cuando un gasto o un remito se paga **en efectivo**, descuenta solo: al elegir **Cómo se pagó = Efectivo** en un pago, al pagar con **Efectivo** en el planificador de Disponibilidad y Pagos, en el pago de **Deuda Copani** en efectivo, o al marcar **Pagado** un gasto cuya forma de pago es Efectivo. Si después quitás ese pago, el efectivo vuelve. Un gasto **A pagar** con forma Efectivo descuenta recién cuando se paga. Cuentan los pagos desde el **21/12/2026**.
- **Mes:** el selector muestra los **ingresos y egresos del mes** (los pagos en efectivo figuran como egresos) y la lista de ese mes con lo que quedó después de cada movimiento.

## Deuda Copani

Tercera solapa (abajo): seguimiento de la deuda con el proveedor principal, Cabaña San Ignacio (**Copani**).

- **Deuda con Copani** (arriba, grande): el monto de la deuda congelada, con la fecha a la que corresponde ("Cargada al 14/11/2026").
- **Cargar deuda:** un campo editable con el monto total y otro con la fecha. Reemplaza el monto anterior. Cargala como figura en el último resumen que te pasaron.
- **Cargar remito:** número, fecha, **vencimiento** e importe (con centavos). El vencimiento es por defecto **7 días después de la fecha del remito**, pero se puede **cambiar** para los que tienen otro acuerdo (se mueve con la fecha del remito mientras no lo toques; “Volver a 7 días” lo restablece; no puede ser anterior a la fecha del remito). Cada remito **también aparece en Gastos**, con ese vencimiento y estado **A pagar**. En la lista de Gastos, los remitos de la **misma fecha y el mismo vencimiento** se ven como **un solo gasto**, “Remitos Copani - fecha” (si tienen distinto vencimiento van en gastos separados que aclaran cuándo vence cada uno); su detalle es de solo lectura: los pagos, cambios y borrados de cada remito se hacen en esta solapa.
- **Cargar pago o devolución:** se elige el **tipo** (**Pago** o **Devolución de mercadería**, que no es plata que salió: no cuenta como efectivo ni como “pagado”) y **a qué se imputa**: **a los remitos pendientes** (se reparte como se explica abajo) o **a la deuda congelada** (todo el monto baja la deuda y los remitos quedan como están). Después fecha, monto, cómo se pagó (solo si es un pago; Efectivo, Transferencia, Cheque, Otro) y una nota. Un pago imputado a los remitos **se reparte entre ellos**: cubre cada uno **completo**, empezando por el **más antiguo**, y lo que sobra pasa al siguiente. **Recién cuando no queda ningún remito pendiente**, el remanente (excedente) **se descuenta de la deuda congelada** y se anota en el **remito más nuevo**. Mientras escribís el monto, la pantalla muestra cómo se reparte. Con **Empezar por** se puede arrancar por otro remito (el **+ Pago** de cada remito lo deja elegido).
- **Detalle de remitos:** cada remito figura **Pagado** (verde) o **Pendiente** (naranja), con importe, pago y saldo; **Detalle** muestra los pagos que se aplicaron a ese remito (con **Editar** y **Quitar**), y también se puede **Editar** o **Eliminar** (sale también de Gastos). Hay un buscador y los totales al pie.
- **Filtros:** arriba de la lista hay botones **Pendientes** (A pagar + Vencidos, lo que se ve al abrir), **A pagar**, **Vencidos**, **Pagados** y **Todos**, cada uno con su cantidad. Funcionan junto con el buscador. Un remito figura **A pagar** (naranja) hasta su fecha de vencimiento, **Vencido** (rojo) cuando la pasó y **Pagado** (verde) al saldarse.
- **Detalle de pagos:** el botón **Detalle de pagos** (en Gastos, y en Deuda Copani solo para los remitos) muestra **un renglón por pago** (una transferencia o un pago en efectivo es uno solo, aunque se haya repartido entre varios remitos) con **fecha, monto, forma de pago y a qué se aplicó** (cada remito con su parte y, si sobró, cuánto bajó la deuda congelada), el más reciente primero, con el total y un filtro por mes. Los pagos de remitos cargados antes de la 1.6.1 se juntan si tienen la misma fecha, forma y nota. En Deuda Copani cada pago tiene **Editar** (se corrige el monto, la fecha, el tipo o a qué se imputa: se vuelve a repartir todo junto) y **Eliminar** (con confirmación); las devoluciones figuran con su tipo y aparte del total pagado. Los pagos de ahora en más guardan cómo se pagaron (el formulario de pago tiene “Cómo se pagó” y el planificador anota de dónde salió la plata); los anteriores muestran la forma de pago prevista del gasto, aclarada como “(prevista)”. Los gastos que se marcan como **Pagado** guardan el pago con la fecha de ese día (y aparecen en el detalle); los que se marcaron así antes de la 1.8.1 no guardaron cuándo se pagaron y figuran con su fecha de vencimiento, marcada “(vencimiento)”.
- **Extraer reporte:** descarga un **PDF** con la deuda, los remitos y el detalle de pagos (en iPhone se abre *Compartir* para guardarlo en Archivos).
- **Enviar a Contacto Copani:** arma el PDF y lo manda por **WhatsApp** con el mensaje *“Hola {nombre} te paso el reporte al día de hoy”*. Primero cargá el contacto en el engranaje → **Contacto Copani** (nombre y celular con código de área; se guarda en cada dispositivo). Al tocar el botón se abre la lista de apps del celular: elegí **WhatsApp** y el chat de tu contacto (el PDF y el mensaje ya vienen cargados; si el mensaje no aparece, pegalo: queda copiado). WhatsApp no permite que una página elija el chat cuando adjunta un archivo; en una computadora se descarga el PDF y se abre el chat del contacto con el mensaje escrito, para adjuntarlo.

Los pagos de un remito son los pagos parciales de su gasto: también cuentan en *Disponibilidad y Pagos* y generan los avisos de pago.
- **Bajas de la deuda congelada:** lo que baja la deuda (las devoluciones y los pagos imputados a la deuda, y lo que sobra después de saldar todos los remitos) **no es de ningún remito**: no cambia su saldo ni su estado y no se muestra dentro de ellos. Va en su propia sección, “Bajas de la deuda congelada” (arriba de los remitos), con **Editar** y **Eliminar** en cada una, y en su propia tabla del reporte PDF. Si se elimina un remito, lo que bajó la deuda y estaba anotado en él pasa al remito más nuevo que quede (la deuda no cambia).
Las **bajas de la deuda** solo la bajan si el pago tiene fecha igual o posterior a la de la deuda cargada (los anteriores ya estaban incluidos en el monto que se cargó).
Desde esta versión los montos de toda la app admiten **centavos** (por ejemplo `1.077.271,20`).

## Configuración (engranaje)

- **Cambiar contraseña:** pide la actual y la nueva dos veces.
- **Cambiar email de ingreso:** pide tu contraseña y el email nuevo; te llega un mail con un link para confirmar. Hasta abrirlo seguís ingresando con el email de siempre.
- **Acerca de la app:** versión instalada, fecha de release y si hay una más nueva (con botón **Actualizar ahora**).
- **Cerrar sesión.**

Al abrir la app se ve una portada con el logo y, al pie, el número de versión.

## Notificaciones

La app te avisa en el celular, a todos los usuarios, de:

- **Vencimientos del día:** todos los días a las 8:05, "Hoy vencen N gastos" con los nombres y el total a pagar.
- **Pago registrado:** quién pagó, cuánto, de qué gasto y cuánto saldo queda.
- **Cuenta saldada:** cuando un pago deja un gasto totalmente pagado.

Vienen **activas por defecto**: al ingresar, la app te pregunta si querés recibirlas (tocá **Activar** y aceptá). En el engranaje → *Notificaciones* se encienden y apagan en cada dispositivo, y hay un botón para ver una notificación de prueba.

- **iPhone:** hace falta iOS 16.4 o más y tener la app instalada en la pantalla de inicio (abrirla desde el ícono, no desde Safari).
- **Demora:** los avisos de pagos llegan **unos minutos después** (entre 5 y 15), no al instante.

### Ponerlas en marcha (una sola vez)

1. **Reglas de Firebase:** pegar de nuevo [`firebase/firestore.rules`](firebase/firestore.rules) (desde `function gastoValido(g) {` hasta el final) y Publicar.
2. **Usuario "robot":** Firebase → Authentication → Agregar usuario (puede ser un email inventado, con una contraseña larga). Agregar ese email a la lista `autorizado()` de las reglas y publicar.
3. **GitHub → Settings → Secrets and variables → Actions:** cargar `ROBOT_EMAIL` y `ROBOT_CLAVE` (los del paso 2).
4. **Fusionar a `main`:** GitHub solo corre los horarios del archivo que está en la rama principal.
5. **En cada celular:** abrir la app y tocar **Activar**.
6. **Probar:** GitHub → Actions → *Notificaciones push* → **Run workflow** (tipo `eventos`, prueba tildada). Llega una notificación de prueba a todos los dispositivos.

Cosas a saber: GitHub puede **atrasar** los horarios; si el repositorio pasa **60 días sin cambios** desactiva los horarios (se reactivan en Actions → *Enable workflow*); el repositorio tiene que seguir **público**.

## Actualizaciones de la app

Cuando se publica una versión nueva, quienes tienen la app instalada ven un aviso azul arriba al abrirla (o al volver a ella):
**"Hay una versión nueva de la app"**. Con **Actualizar ahora** se actualiza en el momento (la pantalla se recarga y no hace falta
volver a ingresar). **Más tarde** lo oculta una hora.

Si al actualizar aparece "No se pudo completar la actualización", cerrar la app por completo y volver a abrirla.

## Puesta en marcha (una sola vez)

La app ya funciona en **modo demo** (datos de ejemplo, solo en el navegador). Para que los 3 usuarios
compartan los mismos datos hay que conectarla a Firebase:

1. En [Firebase](https://console.firebase.google.com): crear un proyecto.
2. **Authentication** → Comenzar → habilitar **Correo electrónico/contraseña**. En *Usuarios* → Agregar usuario: crear los 3 usuarios del equipo.
3. **Firestore Database** → Crear base de datos (modo producción).
4. Firestore → **Reglas** → pegar el contenido de [`firebase/firestore.rules`](firebase/firestore.rules), cambiar los 3 emails de ejemplo por los reales (en minúsculas) y **Publicar**.
5. Configuración del proyecto → Tus apps → **Web** (`</>`) → copiar los datos de configuración y pasarlos a Claude, que los carga en `docs/firebase-config.js` (**ya hecho**: proyecto `copani-caballito-v02`).
6. En GitHub: **Settings → Pages** → *Deploy from a branch* → carpeta `/docs` (hoy publica desde la rama `chore/base-del-repo`; después de fusionar, elegir `main`).

El link de la app queda en `https://copanicaballito-blip.github.io/copani-caballito-app/`.

## Para quien desarrolla

Detalles técnicos en [CLAUDE.md](CLAUDE.md). Tests: `npm ci --prefix automatizacion` (una vez) y `npm test`. Después de cambiar algo en `docs/`, correr
`npm run actualizar-version` (genera el sello que usa el aviso de actualización; si se olvida, `npm test` falla). Al publicar algo
nuevo para el equipo, subir antes el campo `version` de `package.json` (es el número que se ve en la portada y en Configuración).
