# Tecnologías del proyecto

Las versiones del frontend corresponden a las dependencias resueltas en [package-lock.json](../FrontEcommerceITH/package-lock.json). El [pyproject.toml](../BackEcommerceITH/pyproject.toml) declara versiones mínimas para Python y las dependencias del backend.

## Tecnologías implementadas

### Frontend

| Tecnología | Versión | Propósito en el proyecto |
| --- | --- | --- |
| Angular y Angular CLI | Angular Core 20.3.33 y CLI 20.3.37 | Construyen y compilan la aplicación de página única. Angular organiza las vistas del catálogo, la cuenta, el carrito, el proceso de compra y la administración. |
| TypeScript y RxJS | TypeScript 5.8.3 y RxJS 7.8.2 | TypeScript define los tipos y la lógica de la aplicación. RxJS permite combinar y procesar operaciones asíncronas, como la carga del catálogo. |
| Tailwind CSS y PostCSS | Tailwind CSS 4.3.3 y PostCSS 8.5.29 | Generan los estilos de la interfaz y apoyan el diseño adaptable a distintos tamaños de pantalla. |
| Angular CDK y Lucide Angular | CDK 20.2.14 y Lucide Angular 1.0.0 | Implementan menús, diálogos y elementos superpuestos. Lucide aporta los iconos de la interfaz. |
| Transloco | 8.4.0 | Carga y aplica las traducciones de la interfaz en español de Perú e inglés de Estados Unidos. |
| Google Model Viewer y Three.js | Model Viewer 4.4.0 y Three.js 0.183.2 | Permiten visualizar modelos de productos en 3D y abrir la vista de realidad aumentada en dispositivos compatibles. Three.js es una dependencia del visor. |
| Angular SSR, Express y Node.js | Angular SSR 20.3.37, Express 5.2.1 y Node.js 22 en el flujo de compilación | El proyecto incluye un servidor Express que sirve los archivos del frontend y delega las solicitudes a Angular. Las rutas están configuradas para renderizarse en el navegador. |
| Jasmine, Karma y axe-core | Jasmine 5.8.0, Karma 6.4.4 y axe-core 4.14.0 | Ejecutan las pruebas del frontend y permiten comprobar automáticamente reglas de accesibilidad. |

El catálogo y los datos de prueba se cargan desde archivos JSON. La aplicación utiliza el almacenamiento local del navegador para conservar datos de la demostración, como el carrito, los pedidos y las preferencias. En navegadores compatibles, el reconocimiento de voz y el escaneo de códigos usan APIs del navegador.

### Backend

| Tecnología | Versión declarada | Propósito en el proyecto |
| --- | --- | --- |
| Python y FastAPI | Python >=3.12 y FastAPI >=0.115 | Proporcionan la base de la API, con configuración CORS y un endpoint de verificación en `GET /api/v1/health`. |
| Pydantic Settings | >=2.6 | Lee y valida la configuración del backend, incluida la configuración prevista para Supabase y los orígenes permitidos por CORS. |

El backend declara **pytest >=8** como dependencia opcional de desarrollo. La carpeta de pruebas contiene únicamente un archivo marcador.

## Integraciones pendientes

| Integración | Estado en el repositorio |
| --- | --- |
| API de la tienda | FastAPI tiene implementado el endpoint de verificación. Queda pendiente conectar el frontend a las rutas de negocio para el catálogo, la búsqueda, la consulta de códigos, los pedidos y el inventario. Estas funciones se resuelven actualmente en el navegador. |
| Supabase, PostgreSQL y Supabase Auth | El cliente de Python `supabase>=2.10` figura en las dependencias y el backend ya carga sus parámetros de configuración. Quedan pendientes la conexión con la base de datos, las migraciones del esquema y la autenticación con Supabase Auth. La sesión se simula con cuentas de prueba y datos locales. |
| Pasarela de pago | El proceso de compra usa un simulador local para tarjeta y Yape. El cobro con proveedores reales queda pendiente. |

## Archivos de referencia

- [Dependencias del frontend](../FrontEcommerceITH/package.json)
- [Configuración de renderizado de Angular](../FrontEcommerceITH/src/app/app.routes.server.ts)
- [Flujo de compilación y publicación en GitHub Pages](../.github/workflows/deploy-pages.yml)
- [Punto de entrada de FastAPI](../BackEcommerceITH/app/main.py)
- [Configuración del backend](../BackEcommerceITH/app/core/config.py)
- [Simulador de pagos](../FrontEcommerceITH/src/app/core/orders/payment-simulator.ts)
