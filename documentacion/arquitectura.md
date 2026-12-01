# Arquitectura del proyecto

E-commerce ITH ejecuta los flujos de la tienda en el navegador. Angular carga datos de demostración y guarda cambios en el almacenamiento local. FastAPI se ejecuta por separado y expone un endpoint de verificación. La conexión entre la tienda, la API de negocio y Supabase está prevista para una fase posterior.

## Diagrama

Las flechas continuas muestran conexiones implementadas en el código. Las flechas punteadas muestran conexiones planificadas.

```mermaid
flowchart LR
    UI["Angular: rutas, layouts y componentes"] --> SERVICIOS["Servicios Angular"]
    SERVICIOS -->|HttpClient| JSON["Archivos JSON estáticos"]
    SERVICIOS -->|localStore| LOCAL["localStorage del navegador"]
    API["FastAPI"] --> SALUD["GET /api/v1/health"]
    SERVICIOS -. rutas de negocio .-> API
    API -. servicios y repositorios .-> BD["Supabase / PostgreSQL"]
```

## Frontend Angular

`src/main.ts` inicializa el componente raíz con `app.config.ts`, que registra el enrutador, `HttpClient` y Transloco. La configuración precarga el catálogo y los sinónimos de búsqueda e inicializa el idioma y el tipo de cambio. Las rutas de `app.routes.ts` cargan las pantallas bajo un layout. La configuración del servidor asigna `RenderMode.Client` a todas las rutas, por lo que el renderizado se realiza en el navegador.

| Layout | Responsabilidad |
| --- | --- |
| `StoreLayout` | Comparte la cabecera y el pie de página entre el inicio, el catálogo, la búsqueda, las fichas de producto, el armador, el carrito y las vistas de pedidos de la cuenta. |
| `AuthLayout` | Contiene las pantallas de inicio de sesión, registro y recuperación de cuenta. |
| `CheckoutLayout` | Agrupa el proceso de compra y la confirmación del pedido. |
| `AdminLayout` | Aloja el panel y la navegación de productos, equipos, inventario, tipo de cambio y pedidos. |

Cada layout muestra su pantalla activa mediante `router-outlet`. Las guardas del enrutador controlan el acceso a la cuenta, el proceso de compra y el panel administrativo. Las pantallas de `pages/` coordinan cada flujo y reutilizan componentes de `shared/ui/`, como tarjetas de producto, filtros y diálogos.

Los servicios de `core/` se organizan por funcionalidad. `CatalogApi` usa `HttpClient` para cargar los JSON del catálogo y de compatibilidad desde `public/data/seed/`. `SearchApi` busca en el navegador y carga un diccionario de sinónimos. `SessionApi` combina cuentas de prueba con cuentas creadas localmente. `CartApi` administra el carrito y `OrdersApi` consulta el carrito y el catálogo, valida el stock y llama al simulador de pago. Estos servicios usan `localStore` para leer y guardar el estado local cuando corresponde. Los nombres de clase terminados en `Api` son interfaces de acceso a datos dentro del frontend en esta fase.

## Backend FastAPI

`BackEcommerceITH/app/main.py` crea la aplicación, configura CORS y registra `GET /api/v1/health`, que devuelve el estado de la API. `app/core/config.py` lee la configuración del entorno con Pydantic Settings, incluidos los parámetros previstos para Supabase.

El backend tiene paquetes reservados para separar las rutas HTTP en `app/api/v1/routes/`, la lógica de negocio en `app/services/`, el acceso a datos en `app/repositories/` y los esquemas de la API en `app/schemas/`. Esos paquetes contienen por ahora solo archivos `__init__.py`. El endpoint de verificación vive directamente en `main.py`.

## Conexiones planificadas

- **Angular → FastAPI.** Los servicios del frontend pasarían a consultar las rutas de negocio para el catálogo, la búsqueda, los pedidos y el inventario. Actualmente estos flujos usan datos y lógica del navegador.
- **FastAPI → Supabase / PostgreSQL.** La persistencia compartida se prevé mediante los servicios y repositorios del backend. El cliente de Python está declarado como dependencia y `supabase/migrations/` contiene solo `.gitkeep`.
- **Supabase Auth y pagos.** Supabase Auth está previsto para sustituir la sesión de demostración. El proceso de compra usa un simulador local de tarjeta y Yape. La conexión con un proveedor de cobro real queda pendiente.

## Referencias en el repositorio

- [Configuración de Angular](../FrontEcommerceITH/src/app/app.config.ts)
- [Rutas y layouts](../FrontEcommerceITH/src/app/app.routes.ts)
- [Servicio de catálogo](../FrontEcommerceITH/src/app/core/catalog/catalog.api.ts)
- [Servicio de pedidos](../FrontEcommerceITH/src/app/core/orders/orders.api.ts)
- [Punto de entrada de FastAPI](../BackEcommerceITH/app/main.py)
- [Configuración del backend](../BackEcommerceITH/app/core/config.py)
- [Guía de estructura de carpetas](estructura.md)
