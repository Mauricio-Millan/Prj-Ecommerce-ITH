# Catálogo de productos y carrito de compras

El catálogo, la búsqueda y el carrito funcionan en Angular con datos de demostración. El frontend carga archivos JSON estáticos y guarda los cambios en el almacenamiento local del navegador.

## Catálogo y búsqueda

`CatalogApi` precarga el catálogo y los datos de compatibilidad. El catálogo organiza los productos por categorías y subcategorías, y contiene marcas, atributos, precios y existencias. Las páginas públicas muestran los productos activos. Un producto activo puede estar agotado.

El buscador de la cabecera ofrece hasta cinco sugerencias desde que se escriben dos caracteres. Elegir un producto abre su ficha. Enviar la consulta abre `/buscar?q=...`, donde `SearchApi` consulta un índice construido en memoria a partir del catálogo. La búsqueda normaliza el texto, usa un diccionario de sinónimos y corrige algunos errores de escritura. Si el SKU, el número de parte o el modelo coincide con la consulta, el resultado exacto se destaca por separado. Los demás resultados se ordenan inicialmente por relevancia.

La página muestra cómo interpretó la consulta cuando aplicó una corrección o un sinónimo y ofrece repetir la búsqueda sin esas interpretaciones. Cuando la consulta queda sin resultados, puede sugerir variantes que sí encuentran productos.

## Filtros, orden y paginación

El componente `ListadoVista` se comparte entre las páginas de categoría y de resultados. Según los productos del listado, ofrece filtros por subcategoría, marca, rango de precio, disponibilidad y atributos técnicos. Si el usuario selecciona un equipo y hay productos a los que se aplica la comprobación, puede filtrar por compatibilidad.

El panel muestra recuentos de resultados para las opciones disponibles. Los filtros aplicados aparecen como etiquetas que se pueden quitar individualmente. La página permite limpiar los filtros, cambiar el orden y navegar por páginas de hasta 12 productos. Los filtros, el orden y la página se conservan en la URL. Cambiar un filtro vuelve a la primera página. El rango de precio se guarda en USD en la URL y se muestra en la moneda seleccionada cuando hay un tipo de cambio disponible.

## Ficha de producto

La ruta `/producto/:sku` consulta el producto activo por SKU. La ficha muestra la galería, el nombre, la marca, el modelo, el precio, las existencias, la condición y la garantía. Según los datos disponibles, también presenta el número de parte, las especificaciones, la descripción, los equipos compatibles y los productos relacionados. Los artículos con modelo 3D y medidas completas ofrecen una vista 3D y, en dispositivos compatibles, una opción de realidad aumentada.

La tarjeta y la ficha comparten el servicio `AddToCart`. La ficha permite indicar una cantidad hasta el stock disponible y deshabilita la compra si el producto está agotado. Si el componente es incompatible con el equipo seleccionado, se añade al carrito y se muestra un aviso con opciones para deshacer o ver alternativas compatibles.

## Gestión del carrito

- **Agregar y editar.** `CartApi` acumula las unidades en una sola línea por SKU y limita las nuevas cantidades al stock disponible. El aviso de agregado ofrece la opción de deshacer. El contador de la cabecera muestra el total de unidades.
- **Eliminar y vaciar.** La página permite quitar una línea y restaurarla desde el aviso. Vaciar todo el carrito requiere confirmación.
- **Actualizar existencias.** Al abrir el carrito y antes de pasar a la compra, el servicio lo concilia con el catálogo. Retira los productos inactivos o ausentes y reduce las cantidades que superan el stock cuando aún quedan unidades. Los productos agotados permanecen visibles para que el usuario pueda retirarlos.
- **Calcular importes y continuar.** Los precios se consultan en el catálogo y los subtotales y totales se calculan en céntimos. El total excluye las líneas agotadas. El carrito vacío, la presencia de agotados o la falta de tipo de cambio impiden continuar. Si el carrito permite pagar, el visitante pasa por el inicio de sesión antes de entrar al checkout.

## Almacenamiento de datos

| Datos | Origen y persistencia |
| --- | --- |
| Catálogo y compatibilidad | Se cargan desde `public/data/seed/catalogo.json` y `compatibilidad.json`. `CatalogApi` conserva las copias en `ts_catalogo` y `ts_compatibilidad` mientras coincida la versión de los JSON. Si cambia la versión, la copia local se reemplaza por los datos iniciales. |
| Búsqueda | El diccionario viene de `public/data/seed/sinonimos.json`. El índice de productos se mantiene en memoria y se reconstruye cuando cambia la lista del catálogo. |
| Carrito | Se guarda únicamente el SKU y la cantidad de cada línea. La clave del visitante es `ts_carrito` y la de una cuenta es `ts_carrito_<usuarioId>`. |

Al iniciar sesión desde un carrito de visitante, `CartApi` combina sus artículos con los de la cuenta respetando el stock y elimina la copia anónima. Al cerrar sesión, el carrito de la cuenta queda guardado y se vuelve al carrito de visitante. Los datos persisten en ese navegador y origen. La sincronización del catálogo y el carrito mediante FastAPI y Supabase queda pendiente.

## Referencias en el repositorio

- [Servicio de catálogo](../FrontEcommerceITH/src/app/core/catalog/catalog.api.ts)
- [Servicio de búsqueda](../FrontEcommerceITH/src/app/core/search/search.api.ts)
- [Listado y filtros](../FrontEcommerceITH/src/app/pages/listado/listado-vista.ts)
- [Ficha de producto](../FrontEcommerceITH/src/app/pages/producto/producto.ts)
- [Página del carrito](../FrontEcommerceITH/src/app/pages/carrito/carrito.ts)
- [Servicio del carrito](../FrontEcommerceITH/src/app/core/cart/cart.api.ts)
- [Reglas del carrito](../FrontEcommerceITH/src/app/core/cart/cart.logic.ts)
