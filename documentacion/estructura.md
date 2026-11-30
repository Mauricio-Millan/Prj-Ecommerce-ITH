# Estructura del monorepo

## Árbol de carpetas

```text
Prj-Ecommerce-ITH/
├── .github/
│   └── workflows/
├── documentacion/
├── FrontEcommerceITH/
│   ├── public/
│   │   ├── data/
│   │   │   └── seed/
│   │   ├── i18n/
│   │   ├── images/
│   │   └── models/
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/
│   │   │   ├── layouts/
│   │   │   ├── pages/
│   │   │   └── shared/
│   │   │       ├── ui/
│   │   │       └── util/
│   │   ├── styles/
│   │   └── testing/
│   └── tools/
├── BackEcommerceITH/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       └── routes/
│   │   ├── core/
│   │   ├── repositories/
│   │   ├── schemas/
│   │   └── services/
│   └── tests/
└── supabase/
    └── migrations/
```

## Frontend Angular

| Directorio en `FrontEcommerceITH/` | Responsabilidad |
| --- | --- |
| `src/` | Contiene los puntos de entrada de Angular y del servidor del frontend, además de los estilos globales. |
| `src/app/core/` | Reúne los servicios, modelos y lógica del catálogo, la búsqueda, la sesión, el carrito, los pedidos, el inventario y el armador de PC. También gestiona el acceso al almacenamiento local del navegador. |
| `src/app/layouts/` | Define las estructuras de pantalla de la tienda, la autenticación, el proceso de compra y la administración. |
| `src/app/pages/` | Contiene las vistas del sitio, como el inicio, las categorías, las fichas de producto, el carrito, la cuenta y el panel administrativo. El archivo `src/app/app.routes.ts` vincula cada ruta con su vista y su estructura de pantalla. |
| `src/app/shared/` | Agrupa componentes reutilizables en `ui/`, como tarjetas de producto, filtros y diálogos, y utilidades compartidas en `util/`. |
| `src/styles/` y `src/testing/` | Contienen las variables de diseño y los auxiliares para las pruebas de accesibilidad con axe, respectivamente. Los archivos `*.spec.ts` se encuentran junto al código que verifican. |
| `public/` | Contiene los recursos estáticos del frontend. `data/seed/` aporta los JSON de demostración, `i18n/` las traducciones, `images/` las imágenes y `models/` los modelos 3D. |
| `tools/` | Aloja el script que genera modelos 3D a partir de las medidas del catálogo de demostración. |

## Backend FastAPI

| Directorio en `BackEcommerceITH/` | Responsabilidad y estado actual |
| --- | --- |
| `app/` | Contiene `main.py`, que inicializa FastAPI, configura CORS y expone `GET /api/v1/health`. |
| `app/core/` | Carga las variables de entorno en `config.py`, incluidos los parámetros previstos para Supabase y los orígenes permitidos por CORS. |
| `app/api/v1/routes/` | Reserva el espacio para los módulos de rutas de la API. Actualmente contiene solo `__init__.py`. |
| `app/services/`, `app/repositories/` y `app/schemas/` | Están previstos para la lógica de negocio, el acceso a datos y los esquemas de la API, respectivamente. Cada paquete contiene solo `__init__.py`. |
| `tests/` | Reserva el espacio para las pruebas del backend. Actualmente contiene solo `.gitkeep`. |

## Supabase y directorios de apoyo

- `supabase/migrations/` está reservado para las migraciones SQL de PostgreSQL. Actualmente contiene solo `.gitkeep`. La integración con la base de datos queda pendiente y la tienda usa los archivos de demostración y el almacenamiento del navegador.
- `.github/workflows/` contiene el flujo que compila y publica el frontend en GitHub Pages.
- `documentacion/` reúne los objetivos, las tecnologías, los pasos de instalación y la estructura del proyecto.
