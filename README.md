# Inventario + Caja

Dos aplicaciones sobre el mismo dominio y los mismos datos:

| Aplicación | Archivo | Quién la usa | Qué hace |
|---|---|---|---|
| **Caja** | `index.html` | Quien vende y **no sabe leer** | Vender tocando imágenes, buscar (texto o voz), cobrar con billetes, **fiar y recibir abonos**, todo con voz |
| **Administración** | `admin.html` | Quien **sabe leer** | Productos, precios, stock, entradas/salidas (merma, daño…), **fiados** y **reportes** por día, semana, mes y año |

### Fiados

- **Caja:** al cobrar, 📒 *Fiar* → se elige al cliente por su foto/dibujo (o se crea uno sin escribir). El 📒 de arriba muestra quién debe; tocando un cliente se abona con billetes (si entrega de más, calcula las vueltas).
- **Administración:** sección *Fiados* con total por cobrar, clientes, estado de cuenta, abonos, edición y borrado (solo si no debe).
- La deuda **no se guarda**: se calcula siempre como ventas fiadas − abonos, así nunca se descuadra. Un abono nunca puede superar la deuda.

### Reportes

Total vendido, ganancia (con margen), número de ventas, ticket promedio, comparación con el período anterior, gráfico por hora/día/mes, productos más vendidos, exportación a Excel (CSV con `;` y protección contra inyección de fórmulas) e impresión. La ganancia usa el costo guardado en cada venta; las ventas antiguas sin ese dato usan el costo actual del producto.

JavaScript puro con **ES Modules**, una API local en Node.js y SQLite. No requiere servicios externos para vender; OneDrive se usa para las copias de respaldo.

## Instalación en el computador del negocio

> Guía completa paso a paso, con solución de problemas: [INSTALACION.md](INSTALACION.md).


1. Instala **Node.js LTS (24 o superior)** desde https://nodejs.org/ con las opciones por defecto.
2. Copia la carpeta completa `App-inventario` al computador (por ejemplo, al Escritorio).
3. Inicia sesión en **OneDrive** con la cuenta de Windows (para los respaldos).
4. Doble clic en `instalar.cmd`. Crea el acceso directo **Inventario y Caja** en el Escritorio y hace que la app arranque sola, sin ventana, al prender el computador.
5. Si el PC no tiene datos pero hay respaldos en OneDrive, el instalador ofrece recuperarlos (ver *Si se daña el PC*).
6. Si es la primera vez, copia el *código inicial de configuración* de la ventana negra y crea la cuenta de administrador. Desde ahí la app se abre sin ventana.

| Archivo | Para qué |
|---|---|
| Ícono **Inventario y Caja** (Escritorio) | Abre la app. Si ya está abierta, solo abre la caja en el navegador. |
| `cerrar-inventario.cmd` | Cierra la app de forma ordenada (guarda el respaldo pendiente). |
| `restaurar-respaldo.cmd` | Recupera los datos desde un respaldo. |
| `iniciar-inventario.cmd` | Abre la app **con** la ventana negra, para ver mensajes (diagnóstico). |
| `desinstalar-inicio-automatico.cmd` | La app deja de arrancar sola (no borra datos). |

Lo que hace la app queda registrado en `%LOCALAPPDATA%\App-inventario\app.log`.

**Actualizar la app:** cierra la app, copia la carpeta nueva encima de la anterior y vuelve a abrirla. Los datos no están en esa carpeta, así que no se pierden.

## Si se daña el PC: recuperar el inventario

Los datos (productos, stock, ventas, fiados y cuentas) se respaldan solos en OneDrive: uno por día, 30 días, actualizado 10 minutos después de cada cambio y al cerrar la app.

**En el PC nuevo:**

1. Instala Node.js LTS y copia la carpeta `App-inventario` (por ejemplo, desde GitHub o una USB).
2. Inicia sesión en Windows con **la misma cuenta de OneDrive** y espera a que sincronice.
3. Doble clic en `instalar.cmd`. Al ver que el PC no tiene datos, muestra los respaldos con su contenido (productos, ventas, última venta). Presiona Enter para usar el más reciente y confirma con **S**.
4. Entra con tu usuario y contraseña de siempre: las cuentas también se recuperan.

**Volver a un día anterior o usar una copia de una USB:** doble clic en `restaurar-respaldo.cmd` (o arrastra el archivo `.sqlite` sobre él). Cierra la app solo, revisa que el respaldo no esté dañado y guarda una copia de los datos actuales (`inventario-antes-de-restaurar-…sqlite`) antes de reemplazarlos.

**Copia extra:** en Administración, el botón de descarga (arriba, junto al estado del respaldo) baja una copia completa. Guárdala en una USB de vez en cuando, sobre todo si OneDrive no está configurado.

## Uso

```bash
npm.cmd start  # en Windows, inicia el servidor y abre la caja
npm.cmd test   # pruebas (node:test)
```

Requiere Node.js 24 o superior. En Windows también puedes iniciar la aplicación con doble clic en `iniciar-inventario.cmd`. La primera vez se crea la cuenta de administrador; el código de configuración inicial aparece en la ventana del servidor.

Los datos del negocio se guardan en SQLite en `%LOCALAPPDATA%\App-inventario\inventario.sqlite`, no en el navegador. Por eso Chrome, Edge y Firefox de esa misma PC usan los mismos datos. El servidor escucha solo en la PC local; no comparte datos con otras computadoras.

### Cuentas y respaldos

- El administrador crea cuentas individuales de vendedores desde **Administración → Usuarios**. Las contraseñas deben tener al menos 12 caracteres y se guardan como hashes; no se almacena la contraseña en texto.
- El vendedor puede usar la caja completa (ventas de contado, fiados y abonos), pero no entrar a Administración ni modificar productos, inventario o reportes. Las ventas y los abonos se atribuyen a su usuario.
- El servidor crea copias SQLite en `%OneDrive%\App-inventario\backups` (una por día, con la fecha local) y conserva hasta 30 días. La copia se actualiza al arrancar, al cambiar cuentas, 10 minutos después de cada cambio y al cerrar la ventana del servidor. OneDrive debe estar configurado e iniciar sesión en Windows. Administración muestra el estado del último respaldo local; asegúrate también de que OneDrive haya terminado de sincronizarlo.
- Para restaurar una copia usa `restaurar-respaldo.cmd` (ver *Si se daña el PC*).
- Las sesiones se guardan en la base (solo el hash del token) y duran 12 horas, aunque la app se reinicie.
- Protege la cuenta de Windows y no compartas acceso a los archivos de la aplicación o a la carpeta de OneDrive. Quien tenga control de la cuenta de Windows o del disco puede acceder a los datos.

## La caja: diseñada para quien no lee

| Necesidad | Solución |
|---|---|
| Reconocer productos | Cada producto se ve por su **dibujo o foto** (se elige en la administración) |
| Vender | Tocar un producto lo suma al carrito. En el carrito, botones **−** y **+** grandes |
| Buscar | Escribiendo (tolera tildes: "cafe" → "Café"), escaneando el SKU con lector USB/Bluetooth tipo teclado, o **hablando** con el 🎤 ("dame un arroz"). Enter agrega si hay un solo resultado. |
| Entender sin leer | **Todo habla**: producto y total al tocar, cuánto falta o las vueltas al cobrar |
| Cobrar | **Billetes y monedas con sus colores** reales aproximados; las vueltas se muestran grandes en verde y lo que falta en rojo |
| Errores | No deja vender más de lo que hay; si un producto se acabó aparece en gris |
| Confirmación | Ícono grande a pantalla completa + voz ("Venta lista. Entrega de vueltas…") |
| Lo vendido hoy | Arriba, siempre visible; al tocarlo lo dice en voz alta |

## Arquitectura

Arquitectura por capas. Las dependencias solo apuntan hacia adentro: la UI conoce la aplicación y la aplicación conoce el dominio, nunca al revés. Las dos interfaces comparten todo lo demás.

```
src/
├── domain/                 Reglas de negocio puras (sin DOM ni almacenamiento)
│   ├── product.js            Producto: validación, stock, imagen
│   ├── movement.js           Movimiento (entrada / salida)
│   ├── sale.js               Venta: total, dinero recibido, vueltas
│   ├── period.js             Períodos día/semana/mes/año y sus tramos
│   ├── customer.js           Cliente de fiados (foto/dibujo, nombre, teléfono)
│   ├── payment.js            Abono y cálculo de deuda
│   ├── errors.js             Errores de dominio tipados
│   └── messages.js           Textos de errores del dominio y motivos guardados en la BD
├── application/            Casos de uso
│   ├── inventory-service.js  Catálogo, stock y movimientos
│   ├── sales-service.js      Registrar ventas (valida todo antes de escribir)
│   ├── credit-service.js     Fiados: clientes, deudas y abonos
│   └── report-service.js     Reportes por período (solo lectura)
├── infrastructure/         Cliente de API, repositorios de prueba y sus mensajes
├── shared/
│   └── strings.js            Utilidades de texto puras: t(), interpolate, plural, normalizeText
├── composition.js          Raíz de composición compartida: elige implementaciones
├── main-sales.js           Entrada de la caja
├── main-admin.js           Entrada de la administración
└── ui/
    ├── shared/               Común: DOM seguro, voz, formatos, router, imagen de producto
    │   └── strings/            Textos de la interfaz, un archivo por área:
    │       ├── common.js         Compartidos (respaldos de nombre, errores genéricos)
    │       ├── sales.js          Lo que se ve en la caja
    │       ├── voice.js          Lo que la caja dice en voz alta
    │       ├── admin.js          Administración
    │       ├── login.js          Inicio de sesión
    │       └── index.js          Exporta t('grupo.clave', { valores })
    ├── sales/                Caja: carrito, vistas Vender y Cobrar, billetes
    └── admin/                Administración: panel, productos, movimientos, formularios

server/
├── server.js               API local, autenticación y permisos por rol
├── store.js                Persistencia SQLite y cuentas
├── backup.js               Copias diarias en OneDrive y copia descargable
├── restore.js              Restaurar un respaldo (restaurar-respaldo.cmd, instalar.cmd)
├── paths.js                Dónde se guarda cada archivo
├── logger.js               Registro en app.log
└── messages.js             Respuestas de la API y mensajes de la consola

styles/
├── shared/                 Tokens de diseño (colores, espaciado) y reset
├── sales/                  Escala grande y componentes táctiles de la caja
└── admin/                  Escala compacta, layout y componentes del panel

tests/                      Pruebas por capa, mismo árbol que src/
```

### Decisiones clave

- **HTML, CSS y JS separados**: el HTML contiene la estructura (y `<template>` por pantalla en la caja); el JS solo la rellena.
- **Textos fuera de la lógica**: cada capa tiene su diccionario (`domain/messages.js`, `infrastructure/messages.js`, `ui/shared/strings/`, `server/messages.js`) y se usa con `t('clave', { valores })`. Los plurales y frases opcionales son funciones dentro del diccionario. La prueba `tests/shared/text-keys.test.js` falla si el código usa una clave que no existe. Los textos fijos de la estructura (títulos y etiquetas) siguen en el HTML; los nombres de los dibujos, en `ui/shared/data/`.
- **Errores controlados**: el usuario nunca ve un código (400, 401, 500) ni un texto técnico. El cliente (`infrastructure/api-repository.js`) convierte cada falla en un error con mensaje claro: de dominio, `ConnectionError` (la ventana del servidor está cerrada), `SessionExpiredError` (lleva al inicio de sesión con un aviso) o `ApiError`. El servidor nunca envía el detalle de un error interno: lo escribe en su consola. La interfaz decide qué mostrar con `userMessage()` (`ui/shared/lib/errors.js`).
- **Rápida con años de datos**: las consultas piden solo lo necesario (`find()` con fechas, filtros y límite, en `infrastructure/query.js`) y SQLite las resuelve con índices. Con 100.000 ventas, el reporte de una semana tarda unos 6 ms en lugar de leer toda la historia. Movimientos muestra los 500 más recientes.
- **Motivos guardados**: "Venta", "Venta fiada" y "Stock inicial" se guardan en la base de datos (`MovementReason`); no se deben cambiar sin migrar los datos.
- **Dinero en centavos (enteros)**, mostrado en pesos colombianos sin decimales.
- **El precio de una venta sale del catálogo**, nunca de la interfaz, y queda congelado en la venta.
- **Una venta se valida completa antes de escribir** (stock de todos los productos, dinero suficiente), para no dejar el inventario a medias.
- **El stock solo cambia mediante movimientos**: cada venta deja una salida con motivo "Venta".
- **Fotos reducidas a miniaturas** (~20 KB) para reducir el tamaño de la base de datos.
- **Repositorios asíncronos**: las interfaces usan la API local; el servidor SQLite valida los permisos en cada operación.
- **Sin `innerHTML`** con datos del usuario: el helper `h()` usa `textContent` (previene XSS).
- **Emojis de Unicode ≤ 12**: los más nuevos se ven como cuadros vacíos en Windows 10 y Android antiguos.

### Lector de códigos

La caja puede usar lectores USB o Bluetooth que funcionan como teclado: enfoca el campo de búsqueda, escanea el código y, si el lector envía Enter al final, agrega el producto cuando el SKU coincide. El SKU se registra en la administración y debe ser único. No requiere instalar software ni conectar el lector directamente al navegador.
