# Presupuesto

Presupuesto mensual centrado en el mes actual: cuánto te queda, cuánto puedes gastar por día y cómo vas a cerrar el mes. En los últimos días del mes muestra el cierre y prepara el siguiente.

## La planilla de Google

Los datos viven en una planilla de tu Google Drive, que puedes abrir y editar sin la app. En **⚙︎ › Planilla de Google**:

- **Crear planilla nueva en mi Drive**: crea "Presupuesto" con sus pestañas y sube lo que tengas en el teléfono.
- **Conectar planilla**: pega el enlace de una planilla existente. La app agrega sus pestañas si faltan y no toca las demás.

| Pestaña | Columnas |
| --- | --- |
| Movimientos | Fecha · Descripción · Categoría · Monto (gastos en negativo) · ID |
| Presupuesto | Mes (`2026-12`) · Categoría · Monto |
| Categorías | Categoría · Emoji · Tipo (Ingreso, Gasto fijo, Gasto variable) |
| Resumen | Presupuesto y real por mes y categoría. Lo escribe la app: no lo edites |

Puedes agregar o corregir filas a mano: deja el ID vacío y la app le pone uno al sincronizar. Para tus propios cálculos usa otras pestañas; la app reescribe estas cuatro completas.

La app sincroniza al abrirse, al volver a ella y 2 segundos después de cada cambio. Google da permiso por una hora: después de eso aparece arriba "Entra a Google…", y con un toque vuelve a sincronizar.

### Activar Google Sheets (una vez)

La app usa el mismo proyecto de Google Cloud que Muebles.

1. En [console.cloud.google.com](https://console.cloud.google.com), abre el proyecto del ID de cliente de Muebles.
2. *APIs y servicios › Biblioteca*: busca **Google Sheets API** y toca **Habilitar**.
3. *Pantalla de consentimiento de OAuth › Usuarios de prueba*: agrega la cuenta de Google donde estará la planilla.

La primera vez, Google pide permiso para "ver, editar, crear y borrar tus hojas de cálculo" y puede avisar que la app no está verificada: toca *Avanzado › Ir a…*. La app solo abre la planilla que conectaste.
