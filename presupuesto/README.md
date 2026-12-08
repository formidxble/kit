# Presupuesto

Muestra y edita tu planilla de presupuesto de Google Sheets, tal como la tienes armada, con el mes actual como pantalla principal: cuánto te sobra o te falta, en qué se va la plata y cómo cambió cada cosa respecto del mes anterior.

## La planilla

La app no tiene datos propios: todo vive en tu planilla, que sigues usando igual sin la app. La primera vez pega el enlace de la planilla y entra con la cuenta de Google donde está.

Entiende planillas con un bloque por mes:

- En la **fila 1**, el nombre del mes (`DICIEMBRE`) y, a su derecha, lo que sobra en el mes: una fórmula que suma ingresos y resta salidas, como `=SUM(I2;-I7;-I23;-I35)`.
- Debajo, filas **nombre | monto**. Cada celda de esa fórmula es una sección (Ingresos, Gastos…). Cada `=SUM(...)` agrupa las filas que suma (Arriendo, Cuentas…).
- Los bloques van uno al lado del otro, uno por mes, separados por una columna vacía.

Al tocar una fila puedes cambiar el nombre y el monto: la app escribe esas dos celdas y la planilla recalcula los totales. Las filas con fórmula no se editan desde la app. "+ Agregar" escribe en la primera fila vacía dentro del rango de un `=SUM`.

Si tienes varias pestañas con meses, elige cuál ver en **⚙︎ › Pestaña**. La app lee la planilla al abrirse y al volver a ella; Google da permiso por una hora y después aparece arriba "Entra a Google…".

### Activar Google Sheets (una vez)

La app usa el ID de cliente OAuth del proyecto **formidxble-server** de Google Cloud (`CLIENT_ID` en `index.html`).

1. *APIs y servicios › Credenciales*: el ID de cliente es de tipo *Aplicación web*, con `https://formidxble.github.io` en **Orígenes autorizados de JavaScript**.
2. *APIs y servicios › Biblioteca*: **Google Sheets API** habilitada.
3. *Público › Usuarios de prueba*: la cuenta de Google donde está la planilla.

La primera vez, Google pide permiso para "ver, editar, crear y borrar tus hojas de cálculo" y puede avisar que la app no está verificada: toca *Avanzado › Ir a…*. La app solo abre la planilla que conectaste.
