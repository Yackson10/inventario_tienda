# Instalación de Inventario y Caja — paso a paso

Guía para instalar la aplicación en el computador del negocio. Toma unos 15 minutos.

---

## Antes de empezar

Necesitas:

- [ ] La carpeta **`App-inventario`** completa (en una USB, por ejemplo).
- [ ] El computador con **Windows 10 u 11** e **internet**.
- [ ] Poder instalar programas en ese PC (permiso de administrador de Windows).
- [ ] La **cuenta de Microsoft / OneDrive** que vas a usar para los respaldos.

> **Importante:** la aplicación funciona solo en ese computador. Los datos se guardan en ese PC y la copia de seguridad se sube sola a OneDrive.

---

## Paso 1 — Copiar la carpeta

1. Conecta la USB.
2. Copia la carpeta **`App-inventario`** completa a **Documentos** (por ejemplo `C:\Users\TuUsuario\Documents\App-inventario`).

> **No muevas ni cambies el nombre de la carpeta después de instalar.** Los accesos directos apuntan a ella. Si algún día la mueves, vuelve a hacer el Paso 4.

---

## Paso 2 — Instalar Node.js

Node.js es el programa que hace funcionar la aplicación.

1. Abre **https://nodejs.org/**
2. Descarga la versión **LTS** (botón verde, versión **24 o superior**).
3. Abre el instalador y presiona **Next / Siguiente** en todo, con las opciones que trae.
4. Al terminar, **cierra** el instalador.

---

## Paso 3 — Iniciar sesión en OneDrive

1. Abre **OneDrive** desde el menú Inicio (ícono de nube).
2. Inicia sesión con tu cuenta y termina la configuración.
3. Comprueba que en el Explorador de archivos aparece la carpeta **OneDrive**.

> Sin OneDrive la aplicación funciona igual, pero **no habrá respaldos automáticos**. Si se daña el PC, perderías los datos.

---

## Paso 4 — Ejecutar el instalador

1. Abre la carpeta **`App-inventario`**.
2. Haz **doble clic** en **`instalar.cmd`**.
   - Si Windows muestra *"Windows protegió su PC"*: haz clic en **Más información → Ejecutar de todas formas** (es tu archivo).
3. Se abre una ventana negra que revisa todo. Debes ver:

   ```
   [OK] Node.js instalado.
   [OK] OneDrive configurado: los respaldos iran a "...\OneDrive\App-inventario\backups"
   [OK] Acceso directo "Inventario y Caja" en el Escritorio.
   [OK] La aplicacion arrancara sola (sin ventana) al prender el computador.
   ```

   | Si ves… | Qué hacer |
   |---|---|
   | `[X] Falta Node.js` | Haz el Paso 2 y vuelve a ejecutar `instalar.cmd`. |
   | `[X] Tu Node.js es muy viejo` | Instala la versión LTS más nueva (Paso 2). |
   | `[!] OneDrive no esta configurado` | Haz el Paso 3 y vuelve a ejecutar `instalar.cmd`. |

4. **Si ya tenías datos en otro PC** (por ejemplo, porque se dañó el anterior), aparece la lista de respaldos encontrados en OneDrive. Ve a la sección [Recuperar los datos de otro PC](#recuperar-los-datos-de-otro-pc).
   **Si es la primera vez que usas la app**, no aparece nada de eso: sigue con el Paso 5.

5. El instalador muestra: *"Ahora se abrira la aplicacion por primera vez"*. Presiona cualquier tecla.

---

## Paso 5 — Crear la cuenta de administrador

Se abren dos cosas:

- Una **ventana negra** (la aplicación) con una línea como:
  `Código inicial de configuración: AbC123...`
- El **navegador** con la pantalla **"Crear cuenta de administrador"**.

En el navegador llena:

1. **Usuario:** el tuyo (por ejemplo `admin` o tu nombre).
2. **Contraseña:** **mínimo 12 caracteres**. Guárdala en un lugar seguro.
3. **Repite la contraseña.**
4. **Código inicial:** el de la ventana negra.
5. Presiona **Crear cuenta y entrar**.

> **Para copiar el código de la ventana negra:** selecciónalo con el mouse, presiona **Enter** (se copia) y pégalo con **Ctrl+V**.
> Mientras haya texto seleccionado en esa ventana, la aplicación queda en pausa: si el navegador no responde, haz clic en la ventana negra y presiona **Esc**.
> También puedes leer el código en el archivo `%LOCALAPPDATA%\App-inventario\app.log` (pega esa ruta en la barra del Explorador).

Quedas dentro de **Administración**.

---

## Paso 6 — Pasar a la forma normal (sin ventana negra)

1. **Cierra la ventana negra** (la X de arriba). La aplicación se cierra guardando el respaldo.
2. En el Escritorio, haz doble clic en **Inventario y Caja**.
3. Se abre el navegador con la caja, **sin ventana negra**. Desde ahora siempre será así.

---

## Paso 7 — Configurar el negocio

En **Administración** (`http://127.0.0.1:5173/admin.html`):

1. **Productos → Nuevo producto.** Para cada uno: dibujo o foto (es lo que verá quien vende), nombre, precio, costo y stock inicial.
2. **Usuarios → Crear cuenta de vendedor.** Una cuenta por persona que use la caja (contraseña de 12 caracteres o más).
3. Arriba a la derecha debe decir **"Respaldo OneDrive activo"** en verde.

---

## Paso 8 — Comprobar que todo funciona

- [ ] **Venta de prueba:** en la caja, toca un producto → cobrar → ✓. El total de "hoy" sube.
- [ ] **Respaldo:** en el Explorador abre `OneDrive\App-inventario\backups`. Debe haber un archivo `inventario-AAAA-MM-DD.sqlite`.
- [ ] **Arranque automático:** reinicia el PC. Al entrar a Windows, la caja se abre sola en el navegador.
- [ ] **Copia en USB (opcional):** en Administración, botón de descarga (arriba, junto al estado del respaldo). Guarda el archivo en la USB.

Si todo está marcado, **la instalación terminó**. 🎉

---

## Uso diario

| Para… | Haz esto |
|---|---|
| Abrir la caja | Se abre sola al prender el PC. Si cerraste el navegador: ícono **Inventario y Caja** del Escritorio. |
| Entrar a Administración | Desde la caja, o `http://127.0.0.1:5173/admin.html` (guárdala en favoritos). |
| Cerrar la aplicación | Doble clic en **`cerrar-inventario.cmd`** (en la carpeta). Normalmente no hace falta: puede quedar abierta todo el día. |
| Ver la aplicación con ventana (si algo falla) | Doble clic en **`iniciar-inventario.cmd`**: muestra los mensajes. |

---

## Si algo sale mal

| Mensaje o problema | Solución |
|---|---|
| *"La aplicación no está abierta…"* | Doble clic en el ícono **Inventario y Caja** del Escritorio. |
| *"Tu sesión terminó…"* | Vuelve a entrar con tu usuario y contraseña (pasa cada 12 horas). |
| *"Demasiados intentos…"* | Espera un minuto y vuelve a intentar. |
| La caja no se abrió al prender el PC | Ícono del Escritorio. Si sigue sin abrir, ejecuta `instalar.cmd` de nuevo. |
| Arriba dice *"Error en respaldo OneDrive"* | Revisa que OneDrive tenga la sesión iniciada y espacio libre. |
| Olvidaste la contraseña de un vendedor | Administración → Usuarios → cambiar contraseña. |
| Quieres ver qué pasó | Abre `%LOCALAPPDATA%\App-inventario\app.log`. |

---

## Recuperar los datos de otro PC

Para cuando se dañó el computador anterior o cambias de PC. Los productos, el stock, las ventas, los fiados y las cuentas están en los respaldos de OneDrive.

1. Haz los pasos 1 a 3 en el PC nuevo, con **la misma cuenta de OneDrive**.
2. Espera a que OneDrive termine de sincronizar (la nube sin flechas azules).
3. Ejecuta **`instalar.cmd`**. Como el PC está vacío, muestra algo así:

   ```
   Este PC todavía no tiene datos, pero se encontraron respaldos. Puedes recuperar tu inventario:
     1. inventario-2026-12-02.sqlite (OneDrive)
        120 productos · 3.450 ventas · 18 clientes · última venta: 2/12/2026, 6:40 p. m.
   ```

4. Presiona **Enter** para elegir el más reciente (el 1).
5. Escribe **S** y presiona **Enter** para confirmar.
6. Se abre la aplicación. Entra con **tu mismo usuario y contraseña** de antes: también se recuperan. **No** hay que hacer el Paso 5.

**Otros casos:**

- **Volver a los datos de un día anterior:** doble clic en `restaurar-respaldo.cmd` y elige el número del día.
- **Usar una copia de una USB:** arrastra el archivo `.sqlite` sobre `restaurar-respaldo.cmd`.

> Antes de reemplazar, la restauración guarda una copia de los datos que había (`inventario-antes-de-restaurar-…sqlite`). Si te equivocas de respaldo, puedes volver atrás.

---

## Actualizar la aplicación (versiones nuevas)

1. Doble clic en `cerrar-inventario.cmd`.
2. Copia la carpeta nueva **encima** de la anterior (reemplazar archivos).
3. Abre con el ícono **Inventario y Caja**.

Tus datos **no** están en esa carpeta, así que no se pierden.
