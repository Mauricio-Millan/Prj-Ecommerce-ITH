# Manual de administrador de ByteZone

## Acceso al panel

1. En la tienda, pulsa **Iniciar sesión** y usa una cuenta de demostración con rol de administrador.
2. Abre el menú **Cuenta** y selecciona **Panel de administración**.
3. Usa el menú del panel para cambiar de sección. Al terminar, pulsa **Cerrar sesión**. La tienda vuelve al inicio.

El registro público crea cuentas de cliente. Si un visitante o un cliente intenta acceder directamente a `/admin` o a una de sus secciones, Angular muestra un aviso y redirige a la tienda. La comprobación del rol se realiza en el navegador a partir de la sesión de demostración.

## Resumen del panel

La pantalla inicial muestra recuentos de productos **Activos**, **Ocultos**, **Agotados** y con **Pocas unidades**. Esta última tarjeta cuenta los productos visibles con entre una y cinco unidades y puede coincidir con **Activos**. También muestra los pedidos pagados por enviar, enviados, entregados y cancelados. Selecciona una tarjeta para abrir el listado con el filtro correspondiente. El bloque **Tipo de cambio vigente** muestra el último valor registrado y permite abrir **Registrar un tipo de cambio**.

## Productos

1. Usa **Buscar** para localizar un producto por nombre, SKU, número de parte o código de barras. Puedes combinar la búsqueda con los filtros **Categoría** y **Estado**.
2. Pulsa **Nuevo producto** o **Editar**. Define el SKU al crear el producto, ya que queda fijo al editarlo.
3. Completa los datos básicos, la descripción, el **Precio en USD** y el **Stock**. Añade al menos una imagen con su ruta o dirección y texto alternativo. La categoría determina las especificaciones que debes completar. Cuando aparece **Compatibilidad**, puedes vincular los modelos de equipo que correspondan.
4. En **Visibilidad en la tienda**, usa **Ocultar producto** o **Mostrar producto**. Confirma los cambios con **Guardar producto**. Un producto oculto deja de aparecer en los listados, la búsqueda y su ficha pública. Los pedidos anteriores conservan su información.

Si sales del formulario con cambios pendientes, el panel pide confirmar la salida.

## Pedidos

1. En **Pedidos**, busca por código o nombre del cliente y filtra por **Estado**. Pulsa **Ver pedido** para consultar los datos de envío, los productos, los intentos de pago y el **Historial de estados**.
2. Elige una acción según el estado actual. Un pedido pagado puede avanzar con **Marcar como enviado** o pasar a **Cancelar pedido**. Un pedido enviado puede avanzar con **Marcar como entregado**. Los demás estados carecen de acciones de avance.
3. Pulsa **Confirmar** para aplicar el cambio. Para cancelar, escribe el **Motivo de la cancelación**. El motivo queda en el historial y se reponen las unidades de los productos que todavía existen en el catálogo.

Los pagos y los estados se gestionan dentro de la demostración. Los cambios aparecen en el seguimiento del cliente en el mismo navegador.

## Inventario

1. Selecciona **Ingreso** para sumar unidades al stock o **Conteo** para ajustar el stock a la cantidad que contaste.
2. Escribe el SKU, el número de parte o el código de barras y pulsa **Agregar**. Si aparece **Escanear con la cámara**, también puedes usarla. Revisa y corrige las cantidades antes de continuar.
3. Pulsa **Confirmar ingreso** o **Confirmar conteo** para abrir el resumen. Si el conteo difiere del stock, selecciona el **Motivo del ajuste**. Pulsa **Confirmar** en el resumen para aplicar los cambios.
4. Abre **Historial** para filtrar los movimientos por **Producto** y **Tipo**, y consultar la fecha, la cantidad, el stock anterior y posterior y quién registró el movimiento. El historial admite nuevas entradas y se consulta en modo de lectura.

## Marcas y equipos

- En **Marcas**, escribe **Nueva marca** y pulsa **Agregar marca**. El panel comprueba si ya existe una marca con ese nombre.
- En **Equipos**, elige la **Marca**, escribe el **Modelo** y, si está disponible, el **Código de modelo** de la etiqueta. Pulsa **Guardar equipo**. Para modificar un equipo, pulsa **Editar** en su fila. El modelo y el código sirven para identificarlo en el selector **Mi equipo** y en el escaneo.

## Tipo de cambio

1. Consulta el **Tipo de cambio vigente** y el **Historial**.
2. En **Soles por 1 dólar**, escribe un valor mayor que cero con hasta cuatro decimales. Pulsa **Revisar** y después **Confirmar y registrar**.
3. El valor nuevo actualiza los precios en soles de la tienda. Para corregir un valor, registra uno nuevo. El historial conserva las entradas anteriores.

## Datos de demostración y almacenamiento

| Sección | Datos que utiliza |
| --- | --- |
| Acceso | La cuenta administradora proviene del archivo de usuarios de demostración. La sesión se guarda en el navegador. |
| Resumen | Calcula los indicadores a partir del catálogo, los pedidos y el tipo de cambio del navegador. |
| Productos y marcas | Parten del catálogo de demostración. Los cambios y el stock se guardan en `ts_catalogo`. |
| Equipos y vínculos de compatibilidad | Parten de los datos de compatibilidad de demostración y se guardan en `ts_compatibilidad`. |
| Pedidos | Se generan al probar el proceso de compra. Se guardan junto con su historial en `ts_pedidos`. Una cancelación también actualiza el stock del catálogo. |
| Inventario | Actualiza el stock en `ts_catalogo` y agrega los movimientos confirmados a `ts_inventario_movimientos`. |
| Tipo de cambio | Usa un historial inicial de ejemplo. Los registros se guardan en `ts_tipos_cambio`. |

Las claves de la tabla corresponden a `localStorage`. Los cambios se conservan en ese navegador y origen. Otro navegador mantiene sus propios datos y borrar el almacenamiento del sitio elimina los cambios locales. La integración administrativa con FastAPI y Supabase sigue pendiente.
