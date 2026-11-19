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
- El servidor crea copias SQLite en `%OneDrive%\App-inventario\backups` y conserva hasta 30 días. OneDrive debe estar configurado e iniciar sesión en Windows. Administración muestra el estado del último respaldo local; asegúrate también de que OneDrive haya terminado de sincronizarlo.
- Para restaurar una copia, detén el servidor y reemplaza `inventario.sqlite` por el archivo de respaldo elegido. Conserva una copia del archivo actual antes de reemplazarlo.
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
│   └── errors.js             Errores de dominio tipados
├── application/            Casos de uso
│   ├── inventory-service.js  Catálogo, stock y movimientos
│   ├── sales-service.js      Registrar ventas (valida todo antes de escribir)
│   ├── credit-service.js     Fiados: clientes, deudas y abonos
│   └── report-service.js     Reportes por período (solo lectura)
├── infrastructure/         Cliente de API y repositorios de prueba
├── composition.js          Raíz de composición compartida: elige implementaciones
├── main-sales.js           Entrada de la caja
├── main-admin.js           Entrada de la administración
└── ui/
    ├── shared/               Común: DOM seguro, voz, formatos, router, imagen de producto
    ├── sales/                Caja: carrito, vistas Vender y Cobrar, billetes
    └── admin/                Administración: panel, productos, movimientos, formularios

server/
├── server.js               API local, autenticación y permisos por rol
├── store.js                Persistencia SQLite y cuentas
└── backup.js               Copias diarias en OneDrive

styles/
├── shared/                 Tokens de diseño (colores, espaciado) y reset
├── sales/                  Escala grande y componentes táctiles de la caja
└── admin/                  Escala compacta, layout y componentes del panel

tests/                      Pruebas por capa, mismo árbol que src/
```

### Decisiones clave

- **HTML, CSS y JS separados**: el HTML contiene la estructura (y `<template>` por pantalla en la caja); el JS solo la rellena.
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
