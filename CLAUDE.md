# Copani Caballito · Gastos

App web (PWA) de gastos por pagar de Copani Caballito. La usa el equipo: 3 personas (1 Android, 2 iPhone).
Por eso es web y no un APK: el método de Lavanda Suite (APK) solo sirve en Android.

## Qué hace (pedido del dueño)
- Lista los gastos por pagar con su fecha de vencimiento.
- Cada gasto: descripción, monto, fecha de pago y estado.
- Estados y colores: Estimado (amarillo), A pagar (naranja), Pagado (verde), Vencido (rojo).
- Se cargan gastos nuevos y se cambia el estado.
- Algunos gastos admiten pagos parciales: se suman para mostrar total pagado y saldo a pagar.
- Forma de pago de cada gasto (opcional): Manual - MP, Débito Automático - MP, Manual - Galicia,
  Débito Automático - Galicia, Efectivo.
- Filtro por mes: se elige el mes y se ve lo que vence ese mes. Los impagos de meses anteriores
  pasan al mes siguiente, en rojo, hasta que se pagan.
- Reporte mensual en Excel descargable. Cada mes terminado se guarda solo y queda congelado; el mes siguiente
  arranca su propio reporte (el mes en curso se descarga siempre actualizado).
- Gastos recurrentes (Alquiler, Empleados, Expensas…): se repiten todos los meses con los mismos datos; al editar
  un mes, el cambio vale para ese mes y los siguientes (los anteriores no cambian).
- Rubro de cada gasto (opcional): Productos, Servicios, Alquiler, Compra insumos, Tarjeta, Gastos Bancarios,
  Impuesto, Socios, Préstamos, Empleados.
- Lupa en la barra: busca por descripción, rubro, forma de pago o monto, y filtra por rubro.
- Las tarjetas de los gastos que vencen HOY (y siguen sin pagar) se resaltan con un celeste claro; el resto queda en blanco.
- El importe de cada tarjeta (grande y en negrita) es lo que FALTA pagar: con pagos parciales es el saldo, y debajo se lee "Saldo por pagar · Total $ X · Pagado $ Y".
- Aviso de actualización: si hay una versión nueva publicada, quien tiene la app instalada ve un aviso al abrirla (o al volver a ella)
  con el botón "Actualizar ahora" (y "Más tarde").
- Portada al abrir: el logo sobre el rojo de Copani y, al pie, el número de versión en letras blancas.
- Configuración (engranaje): cambiar contraseña, cambiar email de ingreso, cerrar sesión y "Acerca de" (versión instalada,
  fecha de release y si hay otra más nueva, con botón para actualizar).
- Solapa "Disponibilidad y Pagos": los próximos pagos dentro de un plazo elegible de 0 (hoy) a 30 días (por defecto 10) con cuatro totales
  (total a pagar = vencido + al día + por vencer), lo disponible en Mercado Pago, Mercado
  Pago Futuro, Galicia y Efectivo (cargado por las personas), saldo o faltante, y un planificador para elegir qué gastos
  se pagan y con qué lugar, y registrar los pagos.
- Solapa "Deuda Copani": seguimiento de la deuda con el proveedor principal "Cabaña San Ignacio" (alias Copani): deuda congelada
  (monto + fecha, editable), remitos (Nro./fecha/importe/vencimiento) que también son gastos con vencimiento a 7 días por defecto (editable, para otros acuerdos) y estado "A pagar", pagos
  que se reparten en cascada entre los remitos (del más antiguo al más reciente; el remanente baja la deuda y se anota en el remito más nuevo) o se imputan directo a la deuda;
  cada carga es un PAGO o una DEVOLUCIÓN DE MERCADERÍA, y los pagos se pueden editar y eliminar desde "Detalle de pagos", detalle de remitos (Pagado verde / Pendiente naranja) y
  reporte PDF ("Extraer reporte"). La lista de remitos tiene botones de filtro (Pendientes = A pagar + Vencidos, que es lo que se ve al abrir; A pagar; Vencidos; Pagados; Todos)
  además del buscador. En la solapa Gastos los remitos de una misma fecha se ven como UN solo gasto, "Remitos Copani - fecha", que es la suma de
  todos. "Detalle de pagos" (botón en Gastos y en Deuda Copani): cada pago realizado con fecha, monto, forma de pago y destino. Configuración → "Contacto Copani" (nombre + WhatsApp) y botón "Enviar a Contacto Copani": comparte el PDF por WhatsApp con el mensaje "Hola {nombre} te paso el
  reporte al día de hoy".
- Notificaciones push a todos los usuarios: vencimientos del día (una vez por día, 8:05), pago registrado y cuenta saldada. Activas
  por defecto; se apagan y encienden en Configuración (por dispositivo).
- Solapa "Efectivo" (cuarta, abajo): control del efectivo disponible en línea. Arranca con $ 1.000.000 al 21/12/2026. Se cargan ingresos y egresos
  (fecha, monto, concepto; se corrigen y se borran) y los pagos en efectivo de gastos y remitos descuentan solos. Es el "Efectivo" de "Disponibilidad y
  Pagos" (ahí solo se ve, con un botón para ir a la solapa).

## Decisiones
- "Vencido" NO se elige: se calcula (no pagado + fecha de pago anterior a hoy). El dueño dijo "tres estados"
  y listó cuatro; se interpretó así. Si lo quiere elegible a mano, cambiar `estadoEfectivo` en `docs/logica.js`.
- Estado guardado: `estimado` | `a_pagar` | `pagado`. "Pagado" a mano cuenta el monto completo;
  un pago parcial que completa el monto pasa el gasto a "Pagado" solo (`agregarPago`).
- Gastos recurrentes (`logica.js`, sección "Gastos recurrentes", con tests; colección `recurrentes`): una SERIE por
  gasto, guardada una sola vez: `desde`/`hasta` (meses "aaaa-mm"), `cambios` (plantilla: descripcion, monto,
  `dia`, rubro, formaPago, `estado` inicial, vigente desde cada mes en adelante) y `meses` (por mes: `estado`,
  `pagos` y, si estaba pagado cuando se cambió la plantilla de un mes anterior, `datos` = copia de lo que se pagó).
  Los gastos de cada mes (instancias, id `<serieId>~<aaaa-mm>`, con `recurrente: true`, `serieId`, `mes`) se
  CALCULAN (`expandirRecurrentes`) desde el primer mes hasta el mes siguiente al actual: no se guardan, así no
  hay copias duplicadas ni hace falta ningún proceso que las cree. `app.js` junta `unicos` + instancias en `gastos`
  (`mezclar()`), por eso mes, arrastre, lupa, rubros y totales funcionan igual para los dos tipos.
  Reglas del producto: (1) editar un mes = `aplicarEdicion`: agrega una plantilla desde ese mes y BORRA las
  posteriores ("y así sucesivamente"); los meses siguientes ya pagados guardan `datos` para no reescribir lo pagado;
  (2) estado y pagos son de cada mes (`conOcurrencia`; en la nube `updateDoc` con `FieldPath("meses", mes)`, para no
  pisar lo que otra persona cambie en otro mes); un mes que vuelve de Pagado a impago vuelve a seguir la plantilla;
  (3) cada mes nuevo nace con el estado inicial de la plantilla (Estimado o A pagar; "Pagado" no es inicial);
  (4) en la edición de un recurrente la fecha solo puede cambiar de día dentro de su mes; un día 31 cae el último
  día de los meses cortos; (5) "Dejar de repetir" fija `hasta` en ese mes; "Eliminar todo" borra la serie entera
  (todos los meses); no hay "eliminar solo un mes" ni "editar solo este mes" (no se pidió: agregarlo si hace falta);
  (6) un gasto común se convierte en recurrente tildando "Se repite todos los meses" al editarlo
  (`convertirEnRecurrente`: `writeBatch` que crea la serie y borra el gasto), y no se puede revertir desde la app.
  Si la colección `recurrentes` deniega (reglas sin actualizar), NO es un error fatal: se muestra un aviso rojo y los
  gastos comunes siguen funcionando (`errorRecurrentes` vs `errorNube`).
- Reporte mensual en Excel (`docs/reporte.js` arma el libro, `docs/xlsx.js` es un escritor .xlsx propio sin
  dependencias: ZIP sin comprimir + XML con estilos; botón de la tabla en la barra → cuadro "Reportes mensuales").
  Tres hojas: Resumen (del mes / impagos arrastrados / total; por estado, rubro y forma de pago), Gastos (detalle,
  filtros, fila de Total con SUBTOTAL que se recalcula al filtrar, fechas reales de Excel, colores de estado) y Pagos
  (pagos parciales). Las "filas" de un mes (`filasDelMes`, `resumenDeFilas` en `logica.js`, con tests) son lo mismo
  que muestra la pantalla de ese mes (los que vencen + impagos arrastrados), ya con el estado calculado.
  MES EN CURSO: se arma al descargar, con lo que hay en ese momento. MES TERMINADO: se guarda UNA vez una copia
  congelada en la colección `cierres` (documento = `aaaa-mm`: `{ mes, cerradoEn, filas }`) y de ahí sale siempre el
  mismo Excel (el archivo es idéntico byte a byte), aunque después se paguen o editen gastos de ese mes.
  CUÁNDO SE CIERRA: no hay servidor que corra a medianoche del último día (las funciones programadas y Cloud Storage
  exigen el plan Blaze; el proyecto usa Spark): `cerrarMesesTerminados()` (en `app.js`) cierra cada mes ya terminado
  sin cierre la primera vez que alguien abre la app después de que el mes terminó (también al volver al primer plano y
  cada 10 min). Se cierra el mes terminado y no el último día para incluir todos los cambios de ese día. El estado
  guardado es el del momento del cierre (no se puede reconstruir el de la medianoche: marcar "Pagado" no guarda fecha).
  Solo cierra con las 3 colecciones (gastos, recurrentes, cierres) ya leídas y sin errores, para no guardar un mes al
  que le falten los gastos recurrentes que todavía no cargaron. Las reglas solo permiten crear el cierre (no
  modificarlo ni borrarlo desde la app; para corregir uno, borrarlo a mano en la consola de Firebase y se vuelve a
  generar). Si dos celulares cierran el mismo mes a la vez, el segundo recibe permission-denied y se ignora. Un mes
  terminado sin gastos no se cierra. Al estrenar la función se cierran de una vez todos los meses anteriores con
  datos (con el estado de ese momento). Descarga: en iPhone/iPad se abre "Compartir" (para guardar en Archivos; la
  descarga directa suele perderse con la app instalada); en el resto, descarga normal. Si la colección `cierres`
  deniega (reglas sin actualizar) NO es fatal: aviso rojo (`#aviso-reglas`), el mes en curso se sigue pudiendo descargar.
  Verificación de los archivos: se abrieron con openpyxl y con LibreOffice (headless) en el entorno de Claude.
- Mails automáticos (aviso de cada pago, cierre de semana y informe mensual con el Excel): el dueño pidió el 29/11/2026
  NO implementarlos y se quitaron del proyecto. El diseño y el código (GitHub Actions + cuenta "robot" de Firebase + SMTP)
  quedaron en el historial de git: commit `4e375d6` y su `git revert`. Su estructura (cliente REST de Firestore, cola de
  eventos, marcas anti-duplicado, registro sin datos sensibles) se REUTILIZÓ para las notificaciones push.
- Deuda Copani (solapa "Deuda Copani"; lógica pura en `logica.js`, sección "Deuda Copani", con tests en `test/deuda.test.js`; HTML en
  `docs/vista-deuda.js`; eventos y diálogos en `app.js`, sección "Deuda Copani"; documento `deuda/copani`). PEDIDO (30/11/2026): replicar la función
  "Deuda Copani" de otra app del dueño (captura + PDF "Reporte de remitos"): deuda congelada grande (hoy $ 37.912.714,47), "Extraer reporte" (PDF),
  "Cargar deuda" (monto total editable + fecha), "Cargar remito" (Nro./Fecha/Importe) y detalle de remitos (Pagado verde / Pendiente naranja); cada remito
  aparece en Gastos con vencimiento 7 días después de la fecha del remito y estado "A pagar"; los pagos "descuentan el remito más reciente" y, si el pago
  supera el remito, "la diferencia debe descontar de la deuda congelada" (el 30/11/2026, al probar la versión 1.3.0, el dueño corrigió: el pago NO va a un solo remito,
  se aplica a los remitos en sus totales, y si sobra pasa al siguiente "y así sucesivamente hasta saldar todos los remitos; recién ahí, si aún queda un remanente,
  descontar de la deuda congelada"); y al probar la 1.3.1 corrigió el orden: el reparto empieza por el remito MÁS ANTIGUO y el remanente tiene que
  quedar en el remito MÁS NUEVO ("que los remitos más antiguos estén saldados y que el remanente sea del o los remito/s más nuevo/s"). El dueño dijo "si necesitás saber algo más, avisame"; se resolvió con estos
  criterios (confirmar con él, ver Pendiente):
  (1) UN REMITO ES UN GASTO común (colección `gastos`) con tres campos más: `remito` (número; "N/A" si no tiene), `fechaRemito` y `cargadoEn` (ISO; ordena
  los de la misma fecha). `crearRemito`: `descripcion` "Remito 189 · Copani", `fechaPago` = fecha + 7 (`DIAS_VENCIMIENTO_REMITO`), `estado` "a_pagar", `rubro`
  "productos". No hay colección propia: así los remitos entran solos en Gastos, Disponibilidad y Pagos, avisos y Excel. Un remito no puede ser recurrente. Número
  repetido se rechaza (salvo "N/A"). `editarRemito` recalcula el vencimiento solo si cambia la fecha del remito y reacomoda el estado si cambia el importe.
  (2) LOS PAGOS son los pagos parciales del gasto (`pagos`), con dos campos opcionales: `forma` (`COMO_SE_PAGO`: efectivo, transferencia, cheque, otro; lista del
  dueño solo mostraba Efectivo y Transferencia) y `nota` (hasta 120 letras). `agregarPago` los copia si vienen.
  (3) EXCEDENTE (`detalleRemito`): los pagos de un remito se recorren por fecha; cada uno completa lo que faltaba del remito y lo que sobra es excedente. Un pago
  puede superar el saldo de un remito SOLO desde la solapa Deuda Copani (en el detalle de Gastos `validarPago` sigue rechazando pasarse del saldo). Un remito marcado
  "Pagado" a mano cuenta completo (`manual`) y en el detalle/PDF aparece como "Marcado como pagado"; no recibe pagos nuevos.
  (4) REPARTO EN CASCADA (`repartirPago`, `ordenDePago`, `validarPagoDeuda`; versión 1.3.1, orden corregido en la 1.3.2): "Cargar pago" NO pide un remito. El monto se
  reparte entre los remitos con saldo: cubre cada uno COMPLETO, del MÁS ANTIGUO al MÁS RECIENTE (por fecha del remito y, si es la misma, por `cargadoEn`), y lo que
  sobra pasa al siguiente. Cada remito tocado recibe su parte como un pago propio (misma fecha, forma y nota) y se ve como un renglón aparte en el detalle y en el PDF.
  RECIÉN cuando no queda ninguno con saldo, el remanente baja la deuda congelada y se anota como excedente del remito MÁS NUEVO (`destinoDelExcedente`: el más reciente
  que no esté marcado "Pagado" a mano sin pagos): si ese remito estaba pendiente y lo cubre este mismo pago, el remanente se suma a su parte; si ya estaba pagado
  (por ejemplo con todos los remitos al día), recibe una parte aparte. Así los remitos más antiguos quedan saldados y el excedente figura en el más nuevo. "Empezar por"
  (por defecto "Automático: el más antiguo") permite arrancar por otro remito y seguir con los demás en el mismo orden; NO cambia dónde figura el remanente; el "+ Pago"
  de cada remito lo deja elegido. Mientras se escribe el monto se ve cómo se reparte (`htmlVistaPago`: cada remito, lo que le queda, lo que baja la deuda y en qué remito
  se anota). Los remitos se guardan TODOS JUNTOS o ninguno (`datos.guardarVarios`, `writeBatch`). Cada remito tocado deja su propio evento de pago (una notificación por
  remito: si un pago salda cinco remitos llegan cinco avisos, igual que el planificador de Disponibilidad y Pagos). La 1.3.1 había puesto el orden "más reciente primero"
  (por la primera frase del dueño, "descontar el remito más reciente") y anotaba el remanente en el último remito cubierto: el dueño lo corrigió porque el resumen
  quedaba mal (excedente en un remito viejo).
  (5) DEUDA VIGENTE (`resumenDeuda`) = monto cargado − excedentes de pagos con FECHA >= la fecha de la deuda cargada. "Cargar deuda" reemplaza monto y fecha
  (no guarda historial: el cuadro trae lo cargado para editarlo; para volver atrás se vuelve a cargar). Los excedentes anteriores a esa fecha ya estaban
  dentro del monto que se cargó (decisión mía: el dueño no lo aclaró). Si el excedente supera la deuda queda en negativo y se ve en verde ("a favor").
  (6) CENTAVOS EN TODA LA APP: los montos eran enteros; la deuda y los remitos traen centavos (1.077.271,20), así que `aCentavos`/`esMonto` (hasta 2 decimales)
  reemplazan los chequeos `Number.isInteger` (gastos, pagos, plan de Disponibilidad y Pagos, disponibles, eventos). Toda suma se redondea a centavos.
  `formatoPesos` muestra los centavos solo si hay (los gastos enteros se ven igual que antes); la solapa Deuda Copani y el PDF siempre los muestran
  (`formatoPesosCentavos`). `parseMonto`: punto = miles y coma = decimal, SALVO un punto con 1 o 2 cifras al final y sin coma ("37912714.47", teclado en
  inglés), que es decimal (si no, el monto saldría 100 veces mayor); además cada campo de monto muestra "Se carga como $ …" mientras se escribe. En el Excel
  mensual el formato de los importes pasó a `"$" #,##0.00` (si no, los centavos se verían redondeados). El número de reglas pasó de `is int` a `is number`.
  (7) NOTIFICACIONES: cada remito tocado por un pago deja su evento como cualquier pago (`registrarPago(gasto, monto, saldo, saldoAntes)`; el monto es la parte que
  recibió ese remito, excedente incluido). Un pago de más sobre una cuenta que ya estaba en 0 es un "pago" (no vuelve a decir "Cuenta saldada": `eventoDePago` recibe `saldoAntes`).
  (8) REGLAS: `gastoValido` acepta `remito` (hasta 20 letras), `fechaRemito` y `cargadoEn`; nueva colección `deuda` (solo el documento `copani`:
  `{ monto, fecha, cargadoEn, por }`; no se puede borrar). HAY QUE REPUBLICARLAS A MANO. Si faltan: con `deuda` denegada, aviso rojo ("los datos de Deuda Copani");
  cargar un remito falla con el aviso "falta actualizar las reglas" y no guarda nada (las reglas viejas rechazan los campos nuevos y los centavos).
  (9) REPORTE PDF (`docs/reporte-deuda.js` arma el contenido; `docs/pdf.js` es un escritor de PDF propio, sin dependencias, como `xlsx.js`: fuentes estándar
  Helvetica/Helvetica-Bold con WinAnsi y las métricas AFM de Adobe para centrar y alinear, rectángulos con esquinas redondeadas, líneas, imagen RGB con los datos
  de un PNG incrustados tal cual (FlateDecode + predictores PNG, ISO 32000-1 §7.4.4.4) y tabla xref). Mismo diseño que el PDF de ejemplo del dueño (banda roja con
  logo, resumen de tres datos, tabla "Remitos" con totales, "Detalle de pagos" con totales, pie con "Página n de N"); si hay muchos remitos o pagos sigue en
  más páginas con el encabezado repetido. Colores muestreados del PDF original. El logo vive en `docs/logo-pdf.js`, GENERADO por `scripts/logo-pdf.py` (Pillow;
  si se cambia el logo, volver a correrlo y luego `npm run actualizar-version`). Con los mismos datos y la misma hora el archivo sale idéntico (hay test).
  Se verificó abriendo los archivos con pypdf y poppler (`pdftotext`, `pdftoppm`) en el entorno de Claude, comparando el render con el PDF del dueño; no se probó
  en un lector de PDF de celular. Descarga: igual que el Excel (`entregarArchivo`: Compartir en iPhone, descarga normal en el resto).
  (10) QUEDÓ FUERA (no se pidió): historial de cambios de la deuda, pagos a la deuda sin remito (se resuelve con "Cargar deuda"), forma de pago en el reporte de
  Disponibilidad y Pagos, y Excel de remitos. El selector "Cómo se pagó" arranca en "Sin definir" (no se supone Transferencia).
  (16) PAGO O DEVOLUCIÓN, E IMPUTACIÓN A REMITOS O A LA DEUDA; EDITAR Y ELIMINAR UN PAGO (versión 1.10.0; `repartirPago`/`validarPagoDeuda` con `tipo` y `destino`, `claveDePagoRemito`,
  `pagoDeRemitos`, `remitosSinPago`, `editarPagoDeRemitos`, `eliminarPagoDeRemitos` en `logica.js`, sección "Editar y eliminar un pago de remitos"; `htmlFormPago`, `htmlVistaPago`,
  `textoPagoCargado` en `vista-deuda.js`; botones en `vista-pagos.js`; `guardarPagoDeuda`/`guardarPagoEditado`/`eliminarPagoDeuda` en `app.js`; tests en `test/devolucion.test.js`).
  PEDIDO (22/12/2026): "ayer cargué en Deuda Copani una devolución de $ 435.000. Quedó imputada al pago de remitos y en realidad debería reducir deuda mientras que los remitos por vencer el
  31/12 tienen que quedar pendientes de pago. No tengo forma de editar este error. Además, cuando se carga un pago, debería poder elegirse si es pago o devolución de mercadería, y elegirse si se
  imputa a remitos por vencer o a la deuda." MODELO (no hace falta tocar las reglas: va DENTRO de cada elemento de `pagos`, que las reglas no validan): `tipo: "devolucion"` (ausente = pago) y
  `destino: "deuda"` (ausente = remitos). (a) TIPO: una devolución de mercadería no es plata que salió: sin "Cómo se pagó" ni lugar (`fuente`), `esPagoEnEfectivo` da false (no toca el Efectivo),
  `formaDelPago` la rotula "Devolución de mercadería", NO suma en "Total pagado" del Detalle de pagos (va en su propio cuadro "Devoluciones" y sí cuenta en "Bajó la deuda"), en el PDF figura como
  "Devolución" y no suma en el total de la tabla ("1 pago y 1 devolución"), y NO deja el aviso push "Pago registrado" (`guardarPagoDeuda` solo llama a `registrarPago` si es un pago; un pago a la
  deuda sí avisa). (b) IMPUTACIÓN: "A los remitos pendientes" es el reparto en cascada de siempre (el remanente baja la deuda); "A la deuda congelada" NO reparte: todo el monto baja la deuda y los
  remitos quedan como están. Se guarda UNA parte con `destino: "deuda"` en el remito más nuevo (`destinoDelExcedente`, igual que el remanente); `totalPagos` la IGNORA (el pago del remito no baja su saldo ni lo
  pasa a Pagado), `detalleRemito` la cuenta entera como excedente (por eso `resumenDeuda` baja la deuda sin tocar nada más) y `agruparRemitos` no la ve (el gasto unificado de Gastos no cambia).
  (c) EDITAR / ELIMINAR (antes solo se podía "Quitar" una parte suelta de un remito, y un pago repartido tiene una parte en cada remito): un pago se identifica por su `pagoId` (o, en los anteriores a la
  1.6.1, por fecha+forma+lugar+nota+tipo+destino: es lo que el detalle ya juntaba) = `claveDePagoRemito`. "Editar" saca TODAS las partes del pago (`remitosSinPago`; un remito que había quedado
  Pagado solo por ese pago vuelve a "A pagar") y lo vuelve a repartir con los datos nuevos (monto, fecha, tipo, imputación, forma, nota; con la vista previa calculada sobre los remitos SIN ese pago),
  conservando el `pagoId` (a los viejos se les da uno) y la `fuente` del planificador; se guarda todo junto o nada (`guardarVarios`) y NO deja avisos de pago nuevos (corregir no es pagar de nuevo). "Eliminar"
  (con confirmación) saca todas las partes. Los botones están en "Detalle de pagos" de Deuda Copani (no en el de Gastos) y "Editar" también en el detalle de cada remito ("Quitar" sigue sacando una sola
  parte). No se editan los pagos anotados al marcar "Pagado" a mano (`manual`): se corrigen en Gastos. Los pagos viejos que se juntaron por coincidir se editan juntos (el cuadro lo avisa). "Empezar por" no
  se recuerda al editar (vuelve a Automático). (d) [Reemplazado por la 1.10.1: ver (17).] (e) TAMBIÉN: texto del aviso al cargar un pago
  corregido ("cargado a el remito" → "al remito").
  CÓMO SE CORRIGE EL CASO DEL DUEÑO: Deuda Copani → "Detalle de pagos" → en el pago de $ 435.000 tocar "Editar" → Tipo "Devolución de mercadería" y Se imputa "A la deuda congelada" → "Guardar cambios".
  Probado con Firebase simulado en Chromium reproduciendo ese caso (`probar-v22`: cargar el pago mal imputado, corregirlo, remitos otra vez pendientes, deuda −435.000, sin avisos nuevos, efectivo intacto,
  eliminar, pagos sin `pagoId`); NO probado con Firebase real ni en un celular.
  (17) LO QUE BAJA LA DEUDA NO ES DE NINGÚN REMITO (versión 1.10.1; `bajasDeLaDeuda`, `eliminarRemitoConservandoBajas`, `aplicado` por pago en `detalleRemito`, `pagosDeRemitos` en `logica.js`;
  `htmlBajasDeuda`, `pagosVisiblesDeRemito` en `vista-deuda.js`; tabla "Bajas de la deuda" en `reporte-deuda.js`; `datos.guardarVariosYBorrar`; tests en `test/devolucion.test.js`).
  PEDIDO (23/12/2026, con captura del remito 315 mostrando "Excedente $ 1.781.499,53" y dos renglones de pago): "los pagos que aplican a reducir la deuda congelada no pueden aparecer dentro de un
  remito específico. Porque parece que se achica el saldo de ese remito. Se ve confuso. Esos pagos tienen que quedar registrados por fuera del estado de los remitos pendientes de pago."
  QUÉ SE HIZO (sin tocar el modelo guardado ni las reglas: NO hay que republicar nada): las bajas siguen guardándose como antes (una parte con `destino: "deuda"` en el remito más nuevo, o el
  excedente de un pago que sobró), pero las pantallas ya no las atribuyen a ese remito. (a) `detalleRemito` calcula `aplicado` por pago (lo que cubrió el remito; 0 si se imputó a la deuda) y su `pago` es
  SOLO lo aplicado (nunca más que su importe; antes sumaba también el excedente); `excedente` queda en el detalle porque `resumenDeuda` lo resta, pero la tarjeta del remito, su detalle ("Detalle (n)" cuenta
  solo los pagos aplicados), los totales de remitos y el PDF ya no lo muestran (la tarjeta tiene tres cifras: importe, pago, saldo pendiente). Un pago que cubrió el remito y además sobró figura por lo aplicado
  y una línea aclara "Además, $ X de este pago bajaron la deuda (ver 'Bajas de la deuda')". (b) SECCIÓN "Bajas de la deuda congelada" en la solapa Deuda Copani (entre los botones y el detalle de remitos; sin
  bajas no aparece): UNA línea por pago o devolución con fecha, tipo/forma, nota, lo que bajó la deuda ("− $ X") y Editar / Eliminar (el mismo `editar-pago`/`eliminar-pago` que el Detalle de pagos: tocan el pago ENTERO
  con todas sus partes; si el pago también cubrió remitos la línea dice "Parte de un pago de $ X: el resto cubrió remitos"; una baja anterior a la fecha de la deuda cargada se lista pero avisa que no se descuenta).
  El cuadro de arriba pasó de "Excedentes aplicados" a "Bajas de la deuda" ("Devoluciones y pagos aplicados a la deuda"), igual que en el PDF. (c) PDF: la tabla "Remitos" ya no tiene columna Excedente (Importe, Pago,
  Saldo pendiente), "Detalle de pagos" trae solo lo aplicado a remitos (una devolución aplicada a remitos sigue figurando como "Devolución" y sin sumar) y, si las hay, una tabla nueva "Bajas de la deuda" (fecha, tipo/forma,
  nota, baja; su total suma solo las que se descuentan). (d) ELIMINAR UN REMITO ya no cambia la deuda: `eliminarRemitoConservandoBajas` pasa lo que bajó la deuda y estaba anotado en el remito (partes `destino: "deuda"` y
  excedentes, como partes `destino: "deuda"` con el mismo `pagoId`) al remito más nuevo que quede y se guarda junto con el borrado (`guardarVariosYBorrar`, un solo lote); solo si no queda ningún remito que pueda recibirlas
  (o si los que quedan están "Pagado" a mano) la confirmación avisa que "$ X que bajaron la deuda dejarán de contar (la deuda sube)". (e) Los textos ya no dicen en qué remito "se anota" la baja (vista previa del pago y
  formulario). LIMITACIÓN QUE QUEDA (decisión mía: no se pidió una base nueva): físicamente la baja sigue guardada dentro de un remito (por eso no hace falta tocar reglas ni migrar datos); si se borra a mano ese documento
  desde la consola de Firebase, la baja se pierde. Una colección propia (`bajasDeuda`) lo evitaría y permitiría cargar bajas sin ningún remito, pero obliga a republicar reglas y a migrar los datos ya cargados.
  Probado en Chromium con Firebase simulado (`probar-v23`: el caso de la captura —pago a la deuda con forma "Otro" y devolución, sobre dos remitos—, editar y eliminar desde la sección, eliminar el remito donde estaba la baja,
  eliminar el único remito, un pago que cubre remitos y sobra); NO probado con Firebase real ni en un celular. El PDF se revisó renderizado con poppler.
  (15) VENCIMIENTO EDITABLE DE CADA REMITO (versión 1.7.0; `crearRemito`/`editarRemito`/`validarRemito` con `vence`, `textoPlazoRemito`; formulario en `vista-deuda.js`, `ajustarVencimiento` en
  `app.js`): pedido del dueño: "Cuando cargo remitos en Deuda Copani necesito poder editar el vencimiento. Está bien que por default sea 7 días pero hay cosas que tienen otro acuerdo".
  "Cargar remito" y "Editar remito" tienen un campo "Vencimiento" (fecha). POR DEFECTO es la fecha del remito + 7 días (`DIAS_VENCIMIENTO_REMITO`) y se MUEVE con la fecha del remito mientras no se
  haya tocado; al elegir otro queda FIJO (`data-propio="1"`; el formulario de edición arranca así si el vencimiento ya era distinto del habitual) y aparece "Volver a 7 días después de la fecha del
  remito". Debajo se lee el plazo en días ("Plazo: 30 días desde la fecha del remito (acuerdo distinto del habitual de 7)"). Reglas: tiene que ser una fecha válida y NO anterior a la fecha del remito
  (el mismo día vale: pago contado). No hay campo nuevo en la base: es el `fechaPago` del gasto de siempre (`crearRemito` usa `vence` o, si no viene, fecha + 7; `editarRemito` usa `vence` y, sin él,
  recalcula solo si cambió la fecha). Los remitos viejos no se tocan. CONSECUENCIA EN GASTOS: un gasto unificado ("Remitos Copani - fecha") es ahora de una fecha de remito Y UN vencimiento: si los
  remitos de una misma fecha tienen vencimientos distintos van en gastos separados y el nombre lo aclara ("Remitos Copani - 14/11/2026 (vence 21/11/2026)"); su `id` pasó a ser
  `remitos~aaaa-mm-dd~aaaa-mm-dd` (fecha del remito y vencimiento). Así "Total a pagar hoy", los vencidos y el aviso de las 8:05 siguen contando solo lo que de verdad vence ese día.
  (14b) UN RENGLÓN POR PAGO, NO POR REMITO (versión 1.6.1; pedido del dueño: "ordenado por pagos, no por remitos: el 28/11 se hizo una sola transferencia y se aplicó a varios remitos,
  pero fue una sola; y luego un pago en efectivo el 1/12 de 550.000"). Un pago que se repartió entre varios remitos queda guardado como una parte en cada remito (`pagos` de cada gasto),
  así que el detalle las vuelve a juntar: `filasDePagos` devuelve UNA fila por pago real, con `monto` = total del pago, `destinos` = [{ etiqueta, monto }] (los remitos o el gasto a los
  que se aplicó) y `aDeuda` = lo que bajó la deuda congelada (no figura en `destinos`; la vista lo muestra como "Deuda congelada" dentro de "Se aplicó a"). Los pagos NUEVOS de un reparto
  llevan el mismo `pagoId` en cada parte (`nuevoPagoId()` en `app.js`, lo recibe `repartirPago`/`agregarPago`; sale de "Cargar pago" y del planificador cuando paga un gasto unificado de
  remitos): es exacto. Los pagos de remitos ANTERIORES a la 1.6.1 no tienen `pagoId`: se juntan los que coinciden en fecha, forma de pago, lugar y nota (`juntados: true`; el cuadro lo aclara
  al pie). Es una aproximación: dos pagos distintos del mismo día, con la misma forma y sin nota, se verían como uno (ya pasó con el ejemplo del dueño: 3 remitos del 28/11 por transferencia).
  Los pagos de gastos comunes siguen siendo uno por uno (cada gasto se paga por separado). Lo que NO cambió: el detalle de cada remito ("Detalle (n)") y el PDF "Detalle de pagos" siguen
  mostrando una línea por remito (así es el reporte de ejemplo del dueño).
  (14) DETALLE DE PAGOS REALIZADOS (versión 1.6.0; `filasDePagos`, `formaDelPago`, `mesesDePagos`, `pagosDelMes`, `totalesDePagos` en `logica.js`, sección "Pagos realizados (detalle)";
  `docs/vista-pagos.js`; sección "Pagos realizados" de `app.js`; diálogo `#dlg-historial`): pedido del dueño: "un botón que me muestre cada pago con fecha, monto, forma de pago y destino
  del pago", en Gastos y en Deuda Copani. No hay datos nuevos en la base: sale de los `pagos` que ya guardan los gastos. Botón "Detalle de pagos" debajo del resumen de Gastos (todos los
  pagos: gastos comunes, meses de recurrentes y remitos) y en la solapa Deuda Copani (solo remitos, con lo que bajó la deuda). Cada pago: FECHA, MONTO, FORMA DE PAGO y DESTINO (el gasto o el
  remito al que fue; se arma con los gastos SIN unificar, así se ve el remito exacto). Del más reciente al más antiguo, con "Total pagado" y un filtro por MES EN QUE SE PAGÓ (por defecto "Todos los
  meses"; es el mes del pago, no el del vencimiento). Un pago de remito que superó el saldo muestra "Incluye $ X que bajaron la deuda congelada (al remito: $ Y)". GASTOS MARCADOS "PAGADO" A MANO (versión 1.8.1;
  `marcarComoPagado`, `desmarcarPagado` en `logica.js`): PEDIDO (8/12/2026): "en el detalle de pagos no aparecen pagos como Luces Led, IVESS o Agustina Gagliardi... necesito poder entrar a detalle de pagos y
  verlo completo". CAUSA: marcar "Pagado" (botón, formulario o recurrente) solo cambiaba `estado`: no guardaba ningún pago ni la fecha; `filasDePagos` armaba una fila sin fecha y el filtro por mes
  (`pagosDelMes`, que usa la fecha del pago) la descartaba, así que esos gastos nunca figuraban en ningún mes (ni sumaban en el total de un mes). ARREGLO, dos partes: (A) DE AHORA EN MÁS, marcar "Pagado"
  (botón del detalle, formulario de alta/edición y mes de un recurrente) guarda un pago con la FECHA DE HOY por lo que faltaba, con `manual: true` (`{fecha, monto, manual: true}`); al sacar el gasto de
  "Pagado" se descarta ese pago (`desmarcarPagado`: solo los `manual`; los pagos parciales cargados a mano se conservan). Sigue dejando UN evento de pago / cuenta saldada (`registrarPago` se llama antes, con
  el saldo de antes). (B) LOS YA MARCADOS ANTES (sin pago guardado; la app no sabe cuándo se pagaron): `filasDePagos` los muestra con su FECHA DE VENCIMIENTO, marcada "(vencimiento)" (`fechaEstimada: true`) y
  con una nota al pie en el cuadro, así entran en el filtro por mes y en el total. Es una aproximación (si se pagó en otro mes figurará en el del vencimiento) y NO se escribe nada en la base. Un gasto
  sin fecha de vencimiento (no debería existir) queda "Sin fecha" al final. El pago `manual` NO se muestra como "Pagado $… Saldo" en la tarjeta ni cuenta como pago parcial en la hoja "Pagos" del Excel
  (`filasDelMes` conserva la marca `manual` también en los cierres nuevos; los cierres viejos no la traen: sus filas salen igual que antes). El detalle del gasto lo rotula "Marcado como pagado".
  No hace falta republicar reglas (el contenido de `pagos` no se valida). FORMA DE PAGO: antes un pago parcial no guardaba cómo se hizo; ahora (a) el formulario de
  pago del gasto tiene "Cómo se pagó (opcional)" (`forma`: Efectivo, Transferencia, Cheque, Otro; lo mismo que "Cargar pago" de Deuda Copani), y (b) los pagos del planificador de Disponibilidad y
  Pagos guardan `fuente` (el lugar del que salió la plata: Mercado Pago, Mercado Pago Futuro, Galicia, Efectivo; también al pagar un gasto unificado de remitos). Orden de preferencia al mostrar
  (`formaDelPago`): lo elegido (`forma`) > el lugar del planificador (`fuente`) > la forma de pago PREVISTA del gasto, aclarada como "(prevista)" (para los pagos anteriores a esta versión, que no
  guardaron nada) > "—". No hace falta tocar las reglas (el contenido de `pagos` no se valida).
  (13) FILTROS DE LA LISTA DE REMITOS (versión 1.5.0; `estadoDeRemito`, `filtrarRemitos`, `contarRemitos`, `FILTROS_REMITO` en `logica.js`; `htmlFiltrosRemitos` y `htmlListaRemitos` en
  `vista-deuda.js`; estado `filtroRemitos` en `app.js`): pedido del dueño: "botones para filtrar: A Pagar, Vencidos, Pagados y Todos, y que por default se vean A Pagar o Vencidos según
  fecha". Se agregó un quinto botón, "Pendientes" (= A pagar + Vencidos), que es el que está marcado al abrir (así el "por defecto" tiene un botón y se puede volver a él); cada botón
  muestra su cantidad. Estado de un remito: "Pagado" si no tiene saldo; con saldo, "Vencido" si su vencimiento es anterior a hoy y "A pagar" si no (el día del vencimiento todavía es "A pagar";
  un "A pagar" pasa solo a "Vencido" al día siguiente). La tarjeta del remito ahora muestra "Pagado" (verde) / "A pagar" (naranja) / "Vencido" (rojo) en vez de "Pagado" / "Pendiente", para
  que coincida con los botones y con la solapa Gastos. El buscador y el filtro se COMBINAN; si lo buscado está en otro filtro se ofrece "Buscar en Todos (N)"; si un filtro está vacío lo
  dice y ofrece "Ver todos". Los totales de abajo y el PDF siguen siendo de TODOS los remitos (los totales avisan cuántos no se ven). El filtro elegido se conserva al cambiar de solapa
  y vuelve a "Pendientes" al cerrar sesión.
  (11) REMITOS UNIFICADOS EN GASTOS (versión 1.4.0; `agruparRemitos` en `logica.js`, sección "Remitos unificados en Gastos"): pedido del dueño ("unificá el gasto con el nombre
  'Remitos Copani - fecha' y que ese gasto sea la suma de todos los remitos de la misma fecha, si no la lista de gastos se hace muy grande"). Es SOLO UNA VISTA: en la base los
  remitos siguen siendo gastos sueltos; `mezclar()` (app.js) arma `gastos = agruparRemitos(unicos) + recurrentes` y por eso la lista de Gastos, los totales, la lupa, el
  planificador de Disponibilidad y Pagos, el Excel mensual (y sus cierres) y el aviso de vencimientos de las 8:05 (`automatizacion/notificaciones.js`) ven UN gasto por fecha de
  remito. La solapa Deuda Copani, el reporte PDF y las reglas siguen trabajando con los remitos sueltos (`unicos`). "Misma fecha" = la FECHA DEL REMITO (no el vencimiento); aunque
  haya un solo remito en esa fecha se ve como "Remitos Copani - dd/mm/aaaa" (desde la 1.7.0, además por vencimiento: ver el punto 15). El gasto unificado tiene `agrupado: true`, `id` `remitos~aaaa-mm-dd`, `remitoIds`, `remitoNros`
  (la lupa también busca por número de remito), monto = suma de importes, `fechaPago` = el vencimiento de sus remitos, estado "Pagado" solo si TODOS sus remitos están pagados
  (si no, "A pagar", y "Vencido" se calcula como siempre) y `pagos` = lo aplicado a cada remito (sin los excedentes, que bajan la deuda y no el remito; un remito marcado "Pagado"
  a mano cuenta como pagado). NUNCA se escribe en la base: `guardar()` lo rechaza; su detalle en Gastos es de SOLO LECTURA (lista de remitos con su saldo y un botón "Ir a Deuda Copani":
  cargar pagos, editar o eliminar un remito se hace en esa solapa); un pago del planificador a un gasto unificado se REPARTE entre sus remitos (`pagarRemitosUnificados` →
  `repartirPago` + `guardarVarios`, un evento de pago por remito tocado, así que la notificación dice "Remito 207 · Copani" y no el nombre unificado).
  (12) CONTACTO COPANI Y ENVÍO POR WHATSAPP (versión 1.4.0; `normalizarWhatsApp`, `mensajeReporteCopani`, `enlaceWhatsApp`, `validarContacto` en `logica.js`; sección en `vista-config.js`;
  `enviarReporteContacto` en `app.js`): pedido del dueño: en Configuración un "Contacto Copani" con "Nombre" y "Whapp" (celular) y, junto al reporte, la opción "Enviar a Contacto
  Copani" que "abre el whapp y crea un mensaje que dice «Hola {nombre} te paso el reporte al día de hoy» y adjunta el pdf". El contacto se guarda en ESTE DISPOSITIVO (localStorage
  `copani-contacto-v1`: así no hace falta tocar las reglas; cada persona lo carga una vez en su celular; compartirlo entre los 3 usuarios requeriría un documento nuevo en Firestore
  y republicar reglas). El número se acepta como lo escriba la gente ("11 2345-6789", "011 15 2345-6789", "+54 9 11 2345-6789") y se normaliza al formato de WhatsApp
  ("5491123456789"; un número de otro país con su código se acepta tal cual). LIMITACIÓN DE WHATSAPP: ningún enlace ni página puede adjuntar un archivo ni elegir el chat al mismo
  tiempo (`wa.me` solo abre un chat con texto). Por eso el botón hace lo mejor posible: (a) donde el navegador puede compartir archivos (Chrome/Android, Safari/iPhone 15+) usa
  Web Share (`navigator.share({files, text})`): se abre la lista de apps, se elige WhatsApp y ahí el chat del contacto, con el PDF y el mensaje ya cargados (el número NO se usa en
  este camino; el mensaje además se copia al portapapeles porque WhatsApp a veces descarta el texto cuando hay un archivo); (b) donde no se puede (computadora, navegadores viejos)
  baja el PDF y abre `https://wa.me/<número>?text=<mensaje>` (el chat del contacto con el mensaje escrito) para adjuntarlo a mano. El botón está en la solapa Deuda Copani, debajo de
  "Extraer reporte" (la interpretación de "cuando se genera el reporte existe la opción"). Sin contacto cargado, el botón lleva a Configuración con el cursor en "Nombre". Probado con
  Web Share simulado en Chromium; NO probado en un celular real (ver Pendiente).
- Forma de pago: campo `formaPago` del GASTO (claves `manual_mp`, `debito_mp`, `manual_galicia`,
  `debito_galicia`, `efectivo`; ver `FORMAS_PAGO` en `docs/logica.js`). Es opcional: "Sin definir" = el campo
  no se guarda. Se interpretó "los pagos" del dueño como los gastos por pagar; los pagos parciales no
  llevan forma de pago propia (si se quiere, agregar `formaPago` dentro de cada elemento de `pagos`).
  Las reglas de Firestore (`firebase/firestore.rules`) deben permitir ese campo: hay que republicarlas.
- Rubro: campo `rubro` del gasto (claves `productos`, `servicio`, `alquiler`, `compra_insumos`, `tarjeta`,
  `gasto_bancario`, `impuesto`, `socios`, `prestamos`, `empleados`; ver `RUBROS` en `docs/logica.js`).
  Opcional: "Sin rubro" = el campo no se guarda. Los desplegables (formulario y lupa) muestran los rubros
  en orden alfabético por nombre (`rubrosOrdenados`), así que un rubro nuevo queda en su lugar solo; la
  forma de pago, en cambio, va en el orden que pidió el dueño. Renombrar un rubro = cambiar SOLO su etiqueta en
  `ETIQUETAS_RUBRO` (las claves guardadas en la base no se tocan: "Servicios" sigue siendo la clave `servicio`
  y "Gastos Bancarios" la clave `gasto_bancario`).
  Las reglas de Firestore solo lo validan como texto de hasta 40 letras (la lista vive en la app), así que
  agregar un rubro nuevo = editar `RUBROS`/`ETIQUETAS_RUBRO` en `logica.js`, sin republicar reglas.
- Lupa (`coincideBusqueda`, `coincideRubro` en `docs/logica.js`, con tests): todas las palabras escritas deben
  estar (en cualquier orden, sin tildes ni mayúsculas) en descripción, rubro, forma de pago o monto.
  La búsqueda y el rubro se COMBINAN con el mes elegido y el estado; si no hay resultados en el mes pero sí en
  otros, se ofrece "Buscar en todos los meses". Los totales del resumen se calculan sobre lo filtrado
  (mes + búsqueda + rubro, sin el filtro de estado). Al cerrar la lupa se borra la búsqueda.
  El campo de búsqueda vive fuera de `#contenido` para no perder el foco al redibujar la lista.
- Filtro por mes (`mesesDisponibles`, `gastosDelMes`, `totalesDelMes` en `docs/logica.js`, con tests):
  empieza en el mes actual; también hay "Todos los meses". Un mes muestra lo que vence en él más los
  impagos de meses anteriores ("arrastrados", siempre vencidos = rojo). El arrastre llega hasta el mes actual:
  en meses futuros solo se ve lo que vence ese mes. En "Pagado" del resumen no se cuenta lo arrastrado
  (esos pagos parciales fueron de otro mes). La lista de meses va del más antiguo con gastos hasta el mes
  siguiente al actual (o el último con gastos); al guardar un gasto la vista salta a su mes.
- Importe de la tarjeta (versión 1.8.2; `importeDeTarjeta` en `logica.js`, con test; `tarjeta()` en `app.js`; `.gasto .monto` en `estilos.css`). PEDIDO (14/12/2026): "que las tarjetas de gastos
  me muestren grande y en negrita el saldo; si se hizo un pago parcial el número grande sea lo que me falta pagar". El número grande (1,4 rem, peso 800) es el SALDO: sin pagos es el monto completo
  (que es el saldo); con un pago parcial, monto - pagado (con centavos si hay), y entonces debajo aparece "Saldo por pagar · Total $ X · Pagado $ Y" (los montos no se parten entre renglones). DECISIÓN MÍA
  (confirmar): un gasto "Pagado" no tiene nada por pagar, así que sigue mostrando su MONTO (si mostrara el saldo, $ 0, las tarjetas verdes no dirían cuánto fue); conserva su línea "Pagado $ X · Saldo $ 0" si
  se completó con pagos parciales, y el pago anotado al marcar "Pagado" (`manual`) no agrega línea. Alcanza a todo lo que se dibuja con `tarjeta()`: gastos comunes, meses de recurrentes y "Remitos Copani - fecha".
  NO cambió: el resumen de arriba, el detalle del gasto (ya decía "Saldo a pagar"), el orden, el Excel ni la solapa Disponibilidad y Pagos. La lupa (`coincideBusqueda`) encuentra
  el gasto por su monto total Y, si hubo pagos parciales, por el saldo que muestra la tarjeta.
- Resaltado de hoy (`venceHoy` en `logica.js`, clase CSS `.vence-hoy`, con tests): solo `fechaPago === hoy` y no pagado; un gasto de hoy
  ya pagado NO se resalta (tampoco dice "Vence hoy"). Aplica por igual a gastos comunes y a meses de gastos recurrentes; los
  impagos arrastrados de meses anteriores no (su fecha no es hoy). El borde izquierdo conserva el color del estado y el texto
  "Vence hoy" va en negrita azul (no depende solo del color). Cada minuto `app.js` detecta el cambio de día (`diaMostrado`) y
  redibuja, para que el resaltado y los textos "Vence hoy"/"Venció ayer" sigan bien si la app queda abierta pasada la medianoche.
- Aviso de actualización (`docs/actualizacion.js`, `docs/version.js`, `docs/version.json`, `scripts/version.js`, banner
  `#aviso-version` en `index.html`, lógica en `app.js`, sección "Aviso de versión nueva"). La app NO tiene service worker. GitHub Pages
  manda todos los archivos con `Cache-Control: max-age=600` (fijo, no se puede cambiar): un celular puede seguir con la versión vieja
  hasta 10 min después de publicar, y una app instalada que queda en segundo plano (iPhone) puede no recargarse nunca. Por eso:
  (1) CADA VERSIÓN TIENE UN SELLO: código de 12 letras (sha256 del contenido de TODO `docs/` salvo `version.js`/`version.json`;
  los saltos de línea de Windows no lo cambian) guardado en `docs/version.js` (`VERSION`, lo que tiene cargada la app) y
  `docs/version.json` (`{version, numero, fecha (Argentina), archivos}`, lo que se consulta). Los genera `npm run actualizar-version`.
  El NÚMERO que ve la gente ("1.1.0", en la portada, en Configuración y en el aviso) es el campo `version` de `package.json` y se sube
  A MANO cuando se publica algo para el equipo (función nueva: 2.º número; arreglo: 3.º); la FECHA de release es el día (hora de
  Argentina) en que cambió el sello o el número. `docs/version.js` exporta `VERSION` (sello), `NUMERO` y `FECHA`.
  REGLA DE TRABAJO: después de cambiar CUALQUIER archivo de `docs/`, correr `npm run actualizar-version` y commitear los dos archivos
  de versión (y, si se publica algo nuevo para el equipo, subir antes `version` en `package.json`); `test/version.test.js` falla (y el CI) si el sello quedó viejo. (No se llamó al script `version` porque `npm version`
  es un comando propio de npm.) (2) CONSULTA: al abrir (también en la pantalla de ingreso), al volver al primer plano
  (`visibilitychange`), al recuperar conexión (`online`) y cada 10 min, la app pide `version.json?t=<ahora>` con `cache: "no-store"`;
  si `version` ≠ `VERSION` muestra el aviso (fecha de la versión nueva incluida). Máx. una consulta por minuto. Sin conexión o con
  respuesta rara no pasa nada (se ignora). El aviso queda pegado (`sticky`) debajo de la barra; "Más tarde" lo oculta 1 hora.
  (3) "ACTUALIZAR AHORA": vuelve a bajar TODOS los archivos de `archivos` (código y estilos, no imágenes) con `fetch(..., {cache:
  "reload"})` (va a la red y deja la copia nueva en la caché HTTP, según MDN) y recién cuando todos llegaron bien recarga la
  página (`location.reload()`). Si alguno falla NO recarga (no se mezclan archivos nuevos y viejos), avisa y deja reintentar. Solo
  baja archivos del mismo sitio. (4) RED DE SEGURIDAD: antes de recargar guarda en `sessionStorage` (`copani-actualizando`) a qué
  versión intentó pasar; si la página vuelve con la versión vieja, avisa "Cerrá la app por completo y volvé a abrirla".
  LIMITACIONES: (a) las instalaciones que ya existían antes de esta función no la tienen: no ven el aviso la primera vez; se
  actualizan solas al vencer la caché (≤10 min) y recargar, o al cerrar y reabrir la app; (b) mientras Pages sirva `max-age=600`,
  un archivo recién publicado puede tardar en llegar a un celular que NO use el aviso; (c) que `cache: "reload"` de verdad
  actualice la caché en Safari/iPhone y en Chrome/Android no se pudo probar acá (solo se probó en Chromium con la lógica real; las
  pruebas con interceptación de red desactivan la caché HTTP): probar en un celular real, ver Pendiente; (d) un cambio en una
  imagen SÍ cambia el sello (y avisa), pero las imágenes no se vuelven a bajar al actualizar.
  Alternativa descartada: service worker (más complejo, y el actual flujo sin SW evita el problema de apps "atrapadas" por un SW viejo).
- Portada (`#portada` en `index.html`, sección "Portada" de `app.js`): logo (`logo-512.png`, mismo rojo #E62822 que el fondo, así no se nota
  el borde) centrado y "Versión x.y.z" en blanco al pie. Sigue a la pantalla de arranque del sistema (Android/iOS la arman con el manifiesto
  y NO admiten texto, por eso la portada es propia). Se ve al menos 1,5 s, se va sola cuando la app está lista o al tocarla, y el CSS la
  oculta a los 6 s aunque el JS fallara. Blanco sobre ese rojo da contraste 4,5:1 (el mínimo AA): por eso el texto va en negrita y 1,05 rem.
- Configuración (engranaje de la barra; `docs/vista-config.js`, sección "Configuración" de `app.js`, métodos de cuenta en `datos.js`).
  "Salir" se movió ahí ("Cerrar sesión") para que entren los botones de la barra en 390 px. CAMBIAR CONTRASEÑA = `reauthenticateWithCredential`
  (Firebase exige haber ingresado hace poco) + `updatePassword`, mínimo 6 caracteres. CAMBIAR EMAIL = `reauthenticateWithCredential` +
  `verifyBeforeUpdateEmail`: Firebase manda un link al email NUEVO y el email cambia recién cuando se abre (`updateEmail` está en desuso y falla
  con la protección de enumeración de emails). PROBLEMA QUE RESUELVE LA COLECCIÓN `usuarios`: las reglas autorizaban por EMAIL escrito a mano,
  así que quien cambiara su email habría perdido el acceso. Ahora `permitido() = autorizado() (por email) || porUid()` y la app registra a cada
  persona en `usuarios/{uid}` (`inscribirUsuario`) la primera vez que entra con un email autorizado; el acceso sigue aunque cambie el email.
  Mientras esa colección no tenga permiso (reglas sin actualizar) el cambio de email NO se ofrece y se explica, para no dejar a nadie afuera.
  QUITAR EL ACCESO a alguien = sacar su email de `autorizado()` Y borrar su documento en `usuarios` (o deshabilitarlo en Authentication).
  En modo demo solo hay "Acerca de". "Acerca de" muestra versión instalada, fecha de release y si hay otra publicada (consulta al abrir el
  cuadro; "Buscar actualizaciones" y "Actualizar ahora").
- Efectivo (versión 1.9.0; solapa "Efectivo"; lógica pura en `logica.js`, sección "Efectivo", con tests en `test/efectivo.test.js`; HTML en `docs/vista-efectivo.js`;
  sección "Efectivo" de `app.js`; colección `efectivo`, un documento por movimiento). PEDIDO (21/12/2026): "un control del Efectivo. En la misma aplicación una nueva solapa
  'Efectivo' donde cargar movimientos e ir viendo el Efectivo Disponible online. Cuando se carga un gasto o pago en efectivo descuenta de esa misma cuenta, y es el efectivo
  disponible en 'Disponibilidad y Pagos'. Actualmente el efectivo disponible es 1.000.000, empezá con este saldo." MODELO (decisión mía, el dueño no la pidió así): el saldo se
  CALCULA, no se guarda: EFECTIVO DISPONIBLE = `EFECTIVO_APERTURA` ($ 1.000.000, fecha 2026-12-21; constante en `logica.js`) + ingresos cargados - egresos cargados - pagos en
  efectivo (`resumenEfectivo`). Los pagos en efectivo NO se cargan dos veces: se leen de los `pagos` que ya guardan los gastos y los remitos (`pagosEnEfectivo` sobre `filasDePagos`,
  que ahora marca cada fila con `efectivo`), así que quitar un pago o sacar un gasto de "Pagado" devuelve el efectivo solo y no hay nada que sincronizar ni doble descuento.
  QUÉ ES UN PAGO EN EFECTIVO (`esPagoEnEfectivo`, en este orden): lo elegido en "Cómo se pagó" (`pago.forma === "efectivo"`; también en "Cargar pago" de Deuda Copani) > el lugar del
  planificador (`pago.fuente === "efectivo"`) > si no se dijo nada, la forma de pago del gasto (`formaPago === "efectivo"`; vale también para el pago que se anota al marcarlo "Pagado" y
  para los meses de recurrentes). Un gasto "A pagar" con forma Efectivo todavía no descuenta: descuenta al pagarse. Si después se cambia la forma de pago de un gasto ya pagado, el efectivo se
  recalcula con la nueva (consecuencia del modelo derivado). Un pago de remitos repartido entre varios es UN egreso por el monto total, incluido lo que bajó la deuda congelada ("Pago de
  Remito 300 · Copani, Deuda congelada"). SOLO CUENTAN los pagos con fecha real (no la de vencimiento que se usa de aproximación para gastos marcados antes de la 1.8.1) y desde la fecha
  del saldo inicial (los anteriores ya estaban dentro de esos $ 1.000.000); un pago del mismo 21/12 SÍ cuenta (si se cargó antes de publicar esta versión, ya cuenta: avisar al dueño).
  MOVIMIENTOS (colección `efectivo/{id}`: `{ fecha, tipo "ingreso"|"egreso", monto > 0 (hasta 2 decimales), concepto (<= 120), creadoEn, por }`; `validarMovimientoEfectivo`: fecha desde el
  saldo inicial y no futura, concepto obligatorio; `crearMovimientoEfectivo`, `editarMovimientoEfectivo` conserva quién y cuándo lo cargó): cualquier persona autorizada los carga, corrige
  y borra (no hay historial de cambios). La pantalla muestra el efectivo grande (verde; si es negativo dice "Faltante de efectivo" en rojo: se permite, no se bloquea ningún pago),
  "+ Ingreso" / "− Egreso", un selector de mes (por defecto el actual) con Ingresos y Egresos del mes (el saldo inicial no cuenta como ingreso; los pagos en efectivo sí como egresos) y la
  lista del mes, más reciente primero, con el saldo que quedó después de cada renglón (en un mismo día: saldo inicial, ingresos, egresos, pagos). Los pagos figuran como "Pago en efectivo"
  y no se editan ahí (se corrigen en el gasto o remito); la fila del saldo inicial tampoco. INTEGRACIÓN CON DISPONIBILIDAD Y PAGOS: `app.js` arma `dispConEfectivo()` = documento
  `disponibilidad/actual` con `efectivo` reemplazado por el saldo calculado y lo usa en todas las cuentas (totales, planificador, "Sugerir", "Queda en…"); en la solapa el Efectivo es de solo
  lectura (con "Ver"); el campo `efectivo` guardado en `disponibilidad/actual` queda SIN USO (se conserva en la base y en las reglas; `disponiblesDe` trunca a 0 el negativo, así que con
  faltante de efectivo el total disponible lo cuenta como $ 0 y la solapa muestra el negativo en rojo). "Descontar lo pagado de lo disponible" ya NO toca el Efectivo (cada pago hecho
  "Con Efectivo" ya queda registrado con `fuente: "efectivo"` y baja el saldo solo; descontarlo también lo contaría dos veces): solo descuenta Mercado Pago, MP Futuro y Galicia, y si el
  plan usa solo Efectivo la casilla no aparece. Mientras llega la primera lectura de `efectivo` el saldo se ve como "…". REGLAS: nueva colección `efectivo` (`movimientoEfectivoValido`;
  leer/crear/modificar/borrar con `permitido()`); HAY QUE REPUBLICARLAS A MANO. Sin eso NO es fatal: aviso rojo ("los movimientos de Efectivo"), el saldo se calcula igual con el saldo
  inicial y los pagos en efectivo y la pantalla avisa que todavía no se pueden cargar movimientos. QUEDÓ FUERA (no se pidió): arqueo / "ajustar al saldo real" (hoy se corrige cargando un
  ingreso o egreso), historial de quién corrigió qué, un campo para editar el saldo inicial (es una constante), avisos push de movimientos de efectivo, y mostrar el efectivo en el Excel/PDF.
  Probado en Chromium con Firebase simulado (`probar-v21`: cargar/corregir/borrar, validaciones, pagos por Gastos, "Pagado", quitar pago, planificador, remito en efectivo, otra persona
  cargando en vivo, faltante, reglas sin actualizar); NO probado con Firebase real ni en celular real.
- Solapas y "Disponibilidad y Pagos" (barra fija abajo: "Gastos" / "Disponibilidad y Pagos" / "Deuda Copani" / "Efectivo"; cuentas en `logica.js`, sección "Disponibilidad y
  pagos"; HTML en `docs/vista-disponibilidad.js`; eventos en `app.js`; colección `disponibilidad`, un solo documento, `actual`).
  TOTAL A PAGAR = suma del SALDO (monto - pagos) de los gastos no pagados con fecha <= hoy + PLAZO (ver "PLAZO" abajo; con plazo 0 es el "total a pagar hoy"
  de siempre: vencidos de cualquier mes + los que vencen hoy, incluidos los meses de gastos recurrentes). DISPONIBLES: Mercado Pago, Mercado Pago Futuro, Galicia (con centavos >= 0, compartidos por
  todos; el Efectivo desde la 1.9.0 sale de la solapa Efectivo, ver "Efectivo"; se guardan de a un campo con `setDoc(..., {merge:true})` para no pisar lo que otra persona cargó en otro lugar; muestran quién y cuándo y
  avisan si son de otro día). SALDO o FALTANTE = total disponible - total a pagar.
  PLAZO Y CUATRO TOTALES (versión 1.8.0; `DIAS_PLAZO_INICIAL` = 10, `DIAS_PLAZO_MAXIMO` = 30, `normalizarDias`, `gastosAPagar(gastos, hoy, dias)` y `totalesAPagar(gastos, hoy, dias)`
  en `logica.js`; `htmlPlazo`/`cajaTotal` en `vista-disponibilidad.js`; `diasPlazo`, `cambiarPlazo`, `pendientesDelPlazo` en `app.js`). PEDIDO (5/12/2026): "que en Disponibilidad y Pagos se vean
  los próximos pagos dentro de 10 días y se muestre el total a pagar, el total vencido, el total al día y el total por vencer. Agregá un filtro de días de 0 (hoy) a 30 días y 10 días por default".
  INTERPRETACIÓN (confirmar con el dueño): el saldo no pagado se parte en tres grupos que no se pisan y SUMAN el total: VENCIDO = fecha anterior a hoy; AL DÍA = vence HOY (no está atrasado
  y le toca pagarse hoy); POR VENCER = vence desde mañana hasta hoy + plazo (el último día entra). TOTAL A PAGAR = vencido + al día + por vencer. "Al día" podría haberse querido decir "todo lo que no
  está vencido" (hoy + por vencer); si el dueño lo corrige, cambiar el reparto en `totalesAPagar` y los rótulos de `partesVivas`. EL PLAZO: control de la parte de arriba (selector de "Hoy" a "30 días" y
  botones ‹ › de un día que se frenan en los extremos; NO es un deslizador, porque la pantalla se redibuja al cambiar y se perdería el arrastre). Por defecto 10 días; con 0 la solapa se ve y
  calcula EXACTAMENTE como antes de la 1.8.0 (lo cubren los tests). El plazo elegido se guarda junto con el plan del día (localStorage `copani-plan-v1`, campo `dias`): al recargar el mismo día
  sigue igual y al día siguiente vuelve a 10 (no es una preferencia permanente ni se comparte). SALDO o FALTANTE = disponible - TOTAL A PAGAR DEL PLAZO (con 10 días por defecto, el número de
  arriba ya no es solo "lo de hoy": el título dice "Total a pagar hasta el dd/mm/aaaa (10 días)" y la nota del faltante nombra el plazo; para ver solo lo de hoy, elegir 0). LA LISTA: la misma del
  planificador pero hasta hoy + plazo, en tres grupos con título (Vencidos / Vencen hoy / Por vencer; borde rojo / azul / naranja y el texto "Vence mañana", "Vence en 5 días"); se puede tildar y
  pagar un gasto que todavía no venció (el pago se anota con la fecha de HOY y, si completa el saldo, pasa a Pagado; "Sugerir qué pagar" también los incluye, siempre del más atrasado al más
  reciente). Los remitos de Copani entran como siempre unificados ("Remitos Copani - fecha"), por su vencimiento. Al achicar el plazo, lo elegido en el plan que queda afuera se SACA y se avisa
  (`cambiarPlazo` → `limpiarPlan`). No cambia nada en la base ni en las reglas. EL AVISO DE LAS 8:05 NO CAMBIA: `automatizacion/notificaciones.js` llama a `gastosAPagar` sin plazo (solo hoy).
  PLANIFICADOR (la opción que armé yo: el dueño pidió "armá una opción vos"): lista de los gastos a pagar (hasta hoy + plazo; antes de la 1.8.0 solo hoy), del más atrasado al más reciente. Se
  tilda cada uno, con cuánto ("Pagar", puede ser una parte) y con qué lugar ("Con"). Al tildar, el lugar sugerido es el de su forma de pago
  (Mercado Pago, Galicia, Efectivo; "Mercado Pago Futuro" no tiene forma de pago propia) si alcanza; si no, el primero que alcance. Se ve EN VIVO cuánto
  queda en cada lugar (tabla, "Queda en…" por gasto y barra fija abajo; en rojo si un lugar se pasa). "Sugerir qué pagar" (`sugerirPlan`) va del más
  atrasado al más reciente pagando cada gasto completo hasta donde alcance. "Registrar N pagos" abre una confirmación y agrega un pago de HOY por lo
  elegido (`agregarPago`: si completa el saldo el gasto pasa a Pagado; si no, sigue pendiente por el resto) y, con "Descontar de lo disponible"
  tildado (por defecto), baja SOLO los lugares usados. NO deja registrar si un lugar se pasa de lo disponible (`errorDelPlan`). El plan vive en el
  navegador (localStorage `copani-plan-v1`, solo del día) y no se comparte; el lugar elegido NO se guarda en el gasto (el pago parcial no tiene
  forma de pago propia).
  DETALLES TÉCNICOS (dos errores reales que encontraron las pruebas): (1) mientras se escribe un monto solo se redibujan las partes "vivas"
  (`partesVivas`: totales, tabla, barra, "queda en…") SIN reemplazar el campo; si el campo se reemplazara a cada tecla el navegador nunca dispararía
  `change` y el monto no se guardaría. Se guarda al salir del campo (`change` y `focusout`, de forma idempotente con `escrito`). (2) Al confirmar, todo
  (pagos, descuento) se calcula ANTES de registrar: cada pago redibuja la pantalla y el plan cambia sobre la marcha. Los avisos (toast) salen ARRIBA
  para no tapar la barra de abajo. Si `disponibilidad` deniega (reglas sin actualizar): aviso rojo (`errorDisp`) y la solapa calcula en pantalla pero no guarda.
- Notificaciones push (`docs/sw.js`, `docs/notificaciones.js`, `docs/vista-config.js`, secciones "Notificaciones" de `app.js`; programa de
  envío en `automatizacion/`, workflow `.github/workflows/notificaciones.yml`). PEDIDO: avisar a todos los usuarios los vencimientos del día,
  que se realizó un pago y que se saldó una cuenta; activas por defecto y con interruptor en la configuración del usuario.
  ARQUITECTURA (el plan Spark no puede tener servidor propio; Cloud Functions exige Blaze; el dueño no eligió pagar): (1) cada dispositivo se
  suscribe en el servicio de push de su navegador (`pushManager.subscribe`) y la app guarda la suscripción en `suscripciones/{sha256(endpoint)}`
  `{endpoint, p256dh, auth, email, creadoEn, agente}`; (2) la app deja un EVENTO en `eventos` por cada pago (`eventoDePago` en `logica.js`;
  `registrarPago` en `app.js`: pago parcial, botón "Pagado", gasto cargado/editado como Pagado, recurrente pasado a Pagado y planificador
  de Disponibilidad y Pagos): tipo "saldada" si el pago deja el saldo en 0, si no "pago" (UNA notificación por pago: el pago que salda
  la cuenta avisa "Cuenta saldada" y no además "Pago registrado"); NO se crea al quitar un pago ni al tocar "Pagado" estando ya pagado;
  (3) un programa de Node (`automatizacion/ejecutar.js`) corre en GitHub Actions con una cuenta "robot" de Firebase (REST con
  `Authorization: Bearer <idToken>`, así las reglas también la controlan): cada 5 min manda los eventos pendientes y los marca
  `enviado:true`; todos los días 08:05 (11:05 UTC) manda "Hoy vencen N gastos" si hay gastos sin pagar con fecha de hoy (marca
  `informes/vencimientos-<fecha>`, no repite el día; si no hay dispositivos no marca); (4) envío con la librería `web-push` (3.6.7, exacta):
  firma VAPID y mensaje cifrado de punta a punta (RFC 8291: el servicio de push de Google/Apple/Mozilla no puede leerlo); TTL 24 h; un
  404/410 del servicio da de baja esa suscripción (se borra de `suscripciones`); un error pasajero NO marca el evento (se reintenta).
  CLAVES VAPID: las crea LA APP (WebCrypto ECDSA P-256) la primera vez que alguien activa las notificaciones y las guarda en `config/push`
  `{publica, privada, creadaEn}` (las reglas solo permiten crearlas una vez, así dos celulares simultáneos usan las del ganador). La privada
  queda legible para las cuentas autorizadas (solo sirve para firmar envíos a los dispositivos del propio equipo): se prefirió a pedirle al
  dueño que genere y pegue claves en GitHub. `crearClavesVapid` y `web-push` están probados juntos (`automatizacion/test/claves-vapid.test.js`).
  SERVICE WORKER: `docs/sw.js` SOLO tiene `push` y `notificationclick`; NO tiene `fetch` (no intercepta ni cachea nada), por eso no
  interfiere con el aviso de actualización ni con la carga desde la red; siempre muestra una notificación (Safari lo exige). Se registra
  al activar (y al abrir la app si ya hay permiso).
  ESTADO POR DEFECTO: ACTIVAS. El permiso del navegador no se puede dar solo: al ingresar, si falta, un cartel (`#aviso-notif`) ofrece
  "Activar" / "Ahora no" (no se vuelve a ofrecer por 7 días); tocar Activar pide el permiso (gesto del usuario, exigido sobre todo por iOS).
  En Configuración → Notificaciones hay un interruptor POR DISPOSITIVO (apagar = baja de la base y del servicio de push, y no se resuscribe
  sola; la preferencia está en localStorage `copani-notif`) y "Ver una notificación de prueba" (local, sin servidor). Estados: `no-soportado`,
  `bloqueadas` (se explica cómo habilitarlas en los ajustes), `apagadas`, `por-activar`, `activas`. iPhone/iPad: solo iOS 16.4+ y con la app
  instalada en la pantalla de inicio (en Safari sin instalar no existe `PushManager`): se explica en Configuración. En modo demo no hay.
  LIMITACIONES: (a) los avisos de PAGO llegan con 5-15 min de demora (GitHub corre los horarios como mínimo cada 5 min y puede atrasarlos);
  instantáneo solo con Cloud Functions (`onDocumentCreated` sobre `eventos`; plan Blaze) y alguien que publique con la CLI de Firebase;
  (b) GitHub solo corre los horarios del workflow en la RAMA POR DEFECTO (`main`): hace falta fusionar; (c) en repos públicos GitHub DESACTIVA
  los horarios tras 60 días sin actividad (se reactiva en Actions); el repo debe seguir público; (d) un pago de hace más de 24 h no se avisa;
  los eventos que se generan sin dispositivos suscriptos se descartan (no se acumulan para el que se suscriba después); (e) la notificación
  llega también a quien hizo el pago ("a todos los usuarios"); (f) el registro de Actions es público: el programa no escribe nombres,
  montos, emails ni direcciones, solo cantidades (hay un test que lo verifica); (g) probado con servidores simulados y el service worker
  real en Chromium (`ServiceWorker.deliverPushMessage`); el 29/11/2026 el dueño confirmó que la notificación de PRUEBA lanzada desde GitHub
  (Run workflow) llegó a su celular real: queda por observar un aviso real de pago, el de vencimientos de las 8:05 y los demás celulares
  (sobre todo iPhone).
  Si `eventos`, `suscripciones` o `config` deniegan (reglas sin actualizar) NO es fatal: aviso rojo ("los avisos de pagos y vencimientos"), el
  pago igual se guarda, y al activar se explica qué falta.
- Ícono de la app = el logo de Copani Caballito (PNG cuadrado 1920x1920 de fondo rojo liso #E62822, original en
  `assets/logo-original.png`, que Pages NO publica). Se generaron con Pillow desde ese original: `docs/logo-180.png`
  (iPhone, `apple-touch-icon`), `logo-192.png` y `logo-512.png` (logo completo, `purpose: any`) y
  `logo-maskable-192.png` / `-512.png` (logo escalado al 82 % centrado sobre el mismo rojo, `purpose: maskable`: Android
  recorta con círculo/cuadrado redondeado y el dibujo original llega al 47 % del ancho desde el centro; con el margen
  llega al 39 %, dentro de la zona segura del 40 %). `background_color` (pantalla de arranque en Android) = el rojo del
  logo; `theme_color` sigue marrón porque es el color de la barra de la app. Si se cambia el logo: regenerar los 5 PNG con
  esos tamaños y el mismo margen, y cambiar los nombres de archivo para evitar que el navegador muestre el ícono viejo en
  caché. `test/manifiesto.test.js` verifica que cada ícono exista y mida lo que declara.
- Montos en pesos enteros, sin decimales. Fechas como texto "aaaa-mm-dd".
- Sin build ni dependencias: HTML + JS (módulos ES) + CSS en `docs/`. Se publica con GitHub Pages
  (rama `main`, carpeta `/docs`). Se instala desde el navegador (manifest + íconos PNG; sin service worker).
- Datos: Firebase (Auth con email y contraseña + Firestore, plan Spark). Se eligió email y contraseña y no
  Google porque los popups/redirect de Google fallan seguido en apps de iPhone agregadas al inicio.
  Los 3 usuarios se crean a mano en la consola; la autorización real la hacen las reglas (`firebase/firestore.rules`),
  no el alta de usuarios: una fuente secundaria indica que desactivar el sign-up en la consola no frena el alta por API
  (no verificado en la doc oficial), así que no se depende de eso.
- Login: los mensajes de error son específicos (`mensajeLogin` en `docs/app.js`); si el código es desconocido se
  muestra entre paréntesis para poder diagnosticar. "Cuenta no autorizada" muestra con qué email se ingresó
  (causa típica: ese email no está igual, en minúsculas, en las reglas, o las reglas no se publicaron).
  "Olvidé mi contraseña" usa `sendPasswordResetEmail` de Firebase Auth. Con la protección de enumeración de
  emails de Firebase, usuario inexistente y contraseña mala dan el mismo error (`auth/invalid-credential`).
- Repo público: los emails reales NO van en el repo (solo en las reglas publicadas en la consola).
  `docs/firebase-config.js` no es secreto y sí va.
- SDK de Firebase por CDN, versión 12.19.0 (la misma que usa el formulario web de Lavanda Suite).
- Sin `apiKey` en `docs/firebase-config.js` la app corre en modo demo (datos de ejemplo en localStorage).

## Archivos
- `docs/logica.js`: reglas puras (estados, saldos, pagos, totales, orden, formato, validación). Con tests.
- `docs/datos.js`: acceso a datos (modo nube y modo demo, misma interfaz).
- `docs/reporte.js` y `docs/xlsx.js`: el Excel mensual (diseño del reporte y escritor de archivos .xlsx).
- `docs/vista-deuda.js`, `docs/reporte-deuda.js`, `docs/pdf.js`, `docs/logo-pdf.js`: la solapa Deuda Copani (HTML sin DOM, probado en Node en `test/vistas.test.js`),
  su reporte PDF (`test/reporte-deuda.test.js`), el escritor de PDF sin dependencias y el logo incrustado (generado por `scripts/logo-pdf.py`).
- `docs/actualizacion.js`: aviso de versión nueva (consultar, comparar, actualizar). `docs/version.js` y `docs/version.json`: sello, número y
  fecha de la versión, GENERADOS (no editar a mano). `scripts/version.js`: los calcula (`npm run actualizar-version`; el número sale de `package.json`).
- `docs/sw.js` (service worker, solo push) y `docs/notificaciones.js` (suscripción, claves, estados; sin DOM propio: se prueba en Node con una
  ventana de mentira, `test/notificaciones.test.js` y `test/sw.test.js`).
- `automatizacion/`: programa de notificaciones (`ejecutar.js` orquesta; `firestore.js` cliente REST; `fechas.js` hora de Argentina;
  `notificaciones.js` qué dice cada aviso; `enviar.js` envío con `web-push`). Única dependencia del repo: `web-push` (versión exacta en
  `automatizacion/package.json`; `npm ci --prefix automatizacion`). Pruebas con un Firebase y un servicio de push FALSOS que descifra lo
  recibido (`automatizacion/test/servidor-falso.js`, `servicio-push-falso.js`; necesita `openssl` para el certificado de prueba).
- `.github/workflows/notificaciones.yml`: horarios y ejecución del envío. `ci.yml` instala las dependencias y corre los tests.
- `docs/vista-efectivo.js`: la solapa Efectivo y el cuadro para cargar/corregir un movimiento (HTML sin DOM, probado en `test/vistas.test.js`).
- `docs/vista-disponibilidad.js` y `docs/vista-config.js`: arman el HTML de la solapa "Disponibilidad y Pagos" y del cuadro de Configuración (`app.js`
  los dibuja y atiende los toques). Sin DOM: se prueban en Node (`test/vistas.test.js`).
- `docs/app.js`, `docs/index.html`, `docs/estilos.css`: pantallas.
- `firebase/firestore.rules`: reglas (se publican a mano; con emails de ejemplo).
- `test/logica.test.js`, `test/disponibilidad.test.js`, `test/devolucion.test.js`, `test/vistas.test.js`, `test/actualizacion.test.js`, `test/version.test.js` y otros: tests con el runner de Node (`npm test`, Node 22, sin dependencias).

## Comandos
- Tests: `npm ci --prefix automatizacion` (una vez) y `npm test`
- Sello de versión: `npm run actualizar-version` después de CUALQUIER cambio en `docs/` (si no, `npm test` falla).
- Ver la app local: `python3 -m http.server 8765 --directory docs` y abrir http://localhost:8765
- En el entorno web de Claude, Playwright sirve para probar la app en modo demo.

## Pendiente
- Firebase: proyecto `copani-caballito-v02`; su configuración ya está en `docs/firebase-config.js`
  (la app corre en modo nube). Falta confirmar con el dueño: 3 usuarios creados en Authentication, base
  Firestore `(default)` creada y reglas publicadas con los emails reales.
- Probar con Firebase real: el login y las reglas no se pudieron probar desde el entorno web de Claude
  (no llega a Firebase ni a gstatic). El flujo se probó con un Firebase simulado (Playwright, rutas a gstatic).
- PUBLICACIÓN: `main` tiene la app desde el 29/11/2026 (el dueño autorizó la primera fusión; avance rápido, `main` solo tenía el commit
  inicial) y GitHub Pages publica desde `main`, carpeta `/docs` (el dueño ya cambió la fuente). AUTORIZACIÓN PERMANENTE del dueño (30/11/2026,
  "publicá las nuevas versiones automáticamente"): las versiones nuevas se publican SOLAS, sin que tenga que pedir "fusioná a main" cada vez.
  Cómo: cuando termino un cambio para el equipo (número de `package.json` subido, `npm run actualizar-version` hecho, `npm test` en verde y las
  pruebas de pantalla pasadas) avanzo `main` por AVANCE RÁPIDO (`git push origin chore/base-del-repo:main`), verifico el CI y le cuento al dueño qué
  se publicó y cómo probarlo (la app instalada muestra el aviso "Hay una versión nueva"). LÍMITES: nunca force-push ni reescribir historia; si `main`
  no se puede avanzar sin conflicto o el CI falla, NO se fuerza: se corrige o se avisa; no se publica nada que el dueño no haya pedido ni nada con
  pruebas en rojo; los cambios solo de documentación no se publican aparte (viajan con la próxima versión). Esta autorización cubre publicar en
  `main`; cualquier otra acción hacia afuera (borrar ramas, cambiar ajustes del repositorio, abrir PR) sigue necesitando su pedido.
- REGLAS DE LA VERSIÓN 1.9 (Efectivo; hay que republicarlas a mano): agregan la función `movimientoEfectivoValido` y la colección `efectivo`. Se pega desde `function gastoValido(g) {`
  hasta el final (el bloque `autorizado()` con los emails reales NO se toca). Sin eso: aviso rojo y no se pueden cargar movimientos de efectivo (el saldo igual se calcula).
- EFECTIVO, por confirmar con el dueño (decisiones mías): saldo inicial dado como constante al 21/12/2026; qué pagos cuentan como efectivo (forma elegida > lugar del planificador > forma de
  pago del gasto); que se permita saldo negativo; que "Descontar de lo disponible" ya no toque el Efectivo; que los pagos en efectivo ya cargados el 21/12 cuenten. Probar en un celular real.
- REGLAS DE LA VERSIÓN 1.3 (Deuda Copani; hay que republicarlas a mano): permiten los campos `remito`/`fechaRemito`/`cargadoEn` en los gastos, montos con centavos
  (`is number`) en gastos, disponibilidad y eventos, y la colección `deuda` (documento `copani`). Se pega desde `function gastoValido(g) {` hasta el final (el bloque
  `autorizado()` con los emails reales NO se toca). Sin eso: aviso rojo y no se pueden cargar remitos (ni montos con centavos).
- DEUDA COPANI, por confirmar con el dueño (decisiones mías, ver Decisiones → Deuda Copani): rubro "Productos" de los remitos, formas de "Cómo se pagó", que los
  excedentes cuenten desde la fecha de la deuda cargada (el orden del reparto —más antiguo primero, remanente en el más nuevo— ya lo corrigió el dueño). Probar con un celular real el PDF (Android e iPhone).
- DEVOLUCIONES (1.10.0), por confirmar con el dueño (decisiones mías, ver Decisiones → Deuda Copani (16)): que una devolución no deje aviso push ni cuente como efectivo ni en "Total pagado"; que lo imputado a la
  deuda se guarde en el remito más nuevo (aunque ya no se muestre ahí, 1.10.1); que "Editar" vuelva a repartir desde cero (sin recordar "Empezar por"). Esta versión NO requiere republicar reglas.
- BAJAS DE LA DEUDA (1.10.1), por confirmar con el dueño: que "Pago" de cada remito sea solo lo aplicado a él (antes sumaba también lo que sobró), que el PDF ya no traiga el "Excedente" por remito sino una tabla aparte,
  y el rótulo "Bajas de la deuda" en lugar de "Excedentes aplicados". Esta versión tampoco requiere republicar reglas.
- Reglas de Firestore de la versión 1.1 (hay que republicarlas a mano): agregan `permitido()`/`porUid()` y las colecciones `disponibilidad` y `usuarios`.
  Se pega desde `function gastoValido(g) {` hasta el final (el bloque `autorizado()` con los emails reales NO se toca). Sin eso la app sigue andando
  pero: aviso rojo en "Disponibilidad y Pagos" (no guarda lo disponible) y no se ofrece cambiar el email.
- NOTIFICACIONES PUSH (implementadas en la versión 1.2.0, opción gratuita con GitHub; la opción instantánea con Cloud Functions/Blaze quedó
  descartada por ahora): para que EMPIECEN A SALIR falta, por parte del dueño: (1) republicar las reglas (`eventos`, `suscripciones`, `config`,
  `informes`; se pega desde `function gastoValido(g) {` hasta el final); (2) crear el usuario "robot" en Authentication y agregar su email a
  `autorizado()` de las reglas; (3) cargar los secrets `ROBOT_EMAIL` y `ROBOT_CLAVE` en GitHub; (4) fusión a `main` HECHA el 29/11/2026 (los horarios solo
  corren desde la rama por defecto) y fuente de Pages cambiada a `main`/`docs` por el dueño; (5) en cada
  celular, tocar "Activar" (iPhone: instalar la app, iOS 16.4+); (6) probar con Actions → "Notificaciones push" → Run workflow (tipo `eventos`,
  prueba tildada). HECHO por el dueño el 29/11/2026: los 6 pasos, y la notificación de prueba llegó a su celular. Falta observar los avisos reales
  (pago registrado, cuenta saldada, vencimientos 8:05) y activar los demás celulares.
- INCIDENTE DE NOTIFICACIONES (21–23/12/2026; causa probable, por confirmar con el dueño): desde la corrida #505 de "Notificaciones push" (21/12 23:51 UTC = 20:51 Argentina, unos 36 min después de publicar la 1.9.0 y
  de que había que republicar las reglas) TODAS las corridas fallan con `No se pudo leer "config/push": HTTP 403 (Missing or insufficient permissions.)`: la cuenta "robot" perdió el permiso. Lo más probable es que al republicar las
  reglas quedó el bloque `autorizado()` de EJEMPLO del repo (o sin el email del robot): las 3 personas siguen entrando porque tienen su documento en `usuarios` (`porUid()`), pero el robot no lo tiene y solo entra por su email en
  `autorizado()`. CÓMO SE VE: solo la corrida diaria de las 8:05 queda en ROJO (y manda mail de GitHub); las de cada 5 minutos (pagos y cuentas saldadas) terminan en VERDE aunque fallen (`ejecutar.js` las silencia a propósito) y
  la única pista es la anotación `::error::` dentro del job (Actions → corrida → Anotaciones, o `gh api repos/<repo>/check-runs/<job>/annotations`). Mientras dura, no salen los avisos de pago ni de vencimientos; los eventos
  de más de 24 h se descartan al recuperarse. ARREGLO (lo hace el dueño en la consola de Firebase, no en el repo): en Reglas, `autorizado()` tiene que listar los 3 emails reales Y el de la cuenta robot (el del secret
  `ROBOT_EMAIL`, en minúsculas); al republicar, pegar desde `function gastoValido(g) {` hasta el final y NO tocar el bloque `autorizado()`. Después probar con Actions → "Notificaciones push" → Run workflow (tipo `eventos`,
  prueba tildada) y, si hace falta el aviso de hoy, tipo `vencimientos` con prueba destildada.
- ENVÍO POR WHATSAPP (1.4.0): probar en un celular real (Android e iPhone) que "Enviar a Contacto Copani" abre la lista de apps con el PDF y que el mensaje aparece (si no, pegarlo: queda
  copiado). El contacto se guarda por dispositivo; si el dueño prefiere compartirlo entre los 3 usuarios, hay que guardarlo en Firestore (documento nuevo + reglas).
- Probar en un iPhone real (instalación desde Safari) y en un Android real. Incluye el aviso de actualización: publicar una versión
  nueva y comprobar que el aviso aparece y que "Actualizar ahora" deja la versión nueva (si no, ver la red de seguridad en Decisiones).
- Opcional: restringir la API key de Firebase por dominio (referrer) en Google Cloud Console.
