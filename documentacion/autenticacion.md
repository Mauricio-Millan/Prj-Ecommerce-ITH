# Autenticación y control de acceso

La autenticación actual es una simulación en Angular. `SessionApi` consulta las cuentas de demostración de `public/data/seed/usuarios.json` y las cuentas registradas en el navegador. FastAPI expone un endpoint de verificación y la integración con Supabase Auth está pendiente.

## Flujos de cuenta

### Inicio de sesión

En `/auth/login`, el usuario introduce su correo y contraseña. El formulario exige ambos campos y valida el formato del correo. `SessionApi` elimina los espacios exteriores del correo, lo convierte a minúsculas y compara el hash SHA-256 de la contraseña con el de la cuenta. Si las credenciales no coinciden, la pantalla muestra un mensaje genérico, conserva el correo escrito y devuelve el foco a la contraseña después de vaciarla.

Tras un inicio de sesión correcto, Angular vuelve a la ruta interna indicada en `volver`. Si el parámetro falta o se descarta, usa la última página visitada fuera de `/auth` durante esa ejecución, con el inicio como destino por defecto. El mismo criterio se aplica tras el registro.

### Registro

En `/auth/registro`, el formulario pide nombres, apellidos, correo y contraseña, y exige aceptar los términos y la política de privacidad. La contraseña debe tener al menos ocho caracteres e incluir una letra y un número. El servicio comprueba el correo normalizado contra las cuentas de demostración y las cuentas locales. Si ya existe, el formulario marca el campo de correo.

Cuando el registro es válido, el servicio crea una cuenta con rol `cliente`, la guarda en el navegador e inicia sesión de inmediato. El formulario aplica la aceptación de términos y privacidad durante el registro.

### Recuperación

En `/auth/recuperar`, la pantalla valida el formato del correo y muestra un mensaje de confirmación simulado. El flujo termina en ese mensaje. El envío de correo y el restablecimiento de contraseña quedan pendientes.

Las tres pantallas se muestran dentro de `AuthLayout`. Inicio de sesión y registro usan `PasswordField` para alternar la visibilidad de la contraseña. El registro también muestra los requisitos conforme se escribe y abre los textos de términos y privacidad mediante `TermsDialog`. Los formularios muestran errores junto a los campos correspondientes.

## Roles y restricciones de acceso

- **Visitante.** Puede navegar por la tienda, consultar el catálogo y usar el carrito. Los flujos privados requieren iniciar sesión.
- **Cliente (`cliente`).** Es el rol asignado a las cuentas creadas por registro. Permite entrar al proceso de compra si el carrito es pagable y consultar los pedidos propios.
- **Administrador (`admin`).** Está presente en las cuentas de demostración. La cabecera muestra el enlace de administración solo a este rol y la guarda comprueba el rol al acceder al panel. El registro público crea únicamente clientes.

| Ruta o flujo | Restricción aplicada |
| --- | --- |
| `/cuenta/pedidos`, `/cuenta/pedidos/:codigo`, `/checkout` y `/pedido/:codigo/confirmado` | `authGuard` exige una sesión. Sin ella, redirige a `/auth/login` y lleva la ruta solicitada en `volver`. |
| `/admin` y sus subrutas | `adminGuard` exige el rol `admin`. Para visitantes y clientes, muestra un aviso y redirige al inicio. |
| `/auth/login` y `/auth/registro` | `invitadoGuard` redirige a quienes ya tienen sesión, siguiendo el mismo criterio de destino que el inicio de sesión. `/auth/recuperar` es accesible con o sin sesión. |
| Carrito y proceso de compra | Además de la sesión, `carritoPagableGuard` comprueba si el carrito permite pagar. Si la comprobación falla, redirige a `/carrito`. |
| Pedidos de la cuenta | El servicio filtra el listado por usuario y comprueba que el pedido pertenezca a la sesión al consultar el detalle o la confirmación. La comprobación se ejecuta en el navegador. |

## Persistencia y cierre de sesión

`SessionApi` mantiene el usuario activo en una señal de Angular y guarda sus datos y rol en `localStorage` bajo `ts_session`, sin el hash de la contraseña. Al iniciar la aplicación, restaura la sesión desde esa clave. Las cuentas creadas se guardan aparte, en `ts_usuarios`, con su hash SHA-256. La persistencia se limita al almacenamiento del navegador para ese origen.

`LogoutService` borra la sesión en memoria y en `ts_session` y muestra un aviso. Desde una ruta marcada como privada, vuelve al inicio. Desde una ruta pública, conserva la página actual. Las cuentas registradas permanecen en el almacenamiento local.

## Limitaciones actuales

- Las guardas y comprobaciones de propiedad se aplican en Angular y dependen de datos almacenados en el cliente. La autorización del servidor y la persistencia centralizada siguen pendientes.
- La sesión local carece de caducidad automática y de sincronización entre dispositivos. Su recuperación depende de que el navegador conserve el almacenamiento.
- El hash SHA-256 se calcula con Web Crypto en el navegador. El flujo requiere un contexto seguro, como HTTPS o `localhost`. Las cuentas de demostración se distribuyen como recurso estático.
- El panel de investigación incluye un acceso de prueba sin contraseña para preparar sesiones de demostración. Forma parte de la simulación local.
- La gestión de identidad en Supabase Auth, la verificación de correo y la recuperación real de contraseña quedan pendientes.

## Referencias en el repositorio

- [Páginas de autenticación](../FrontEcommerceITH/src/app/pages/auth/)
- [Servicio de sesión](../FrontEcommerceITH/src/app/core/auth/session.api.ts)
- [Servicio de cierre de sesión](../FrontEcommerceITH/src/app/core/auth/logout.service.ts)
- [Rutas y guardas](../FrontEcommerceITH/src/app/app.routes.ts)
- [Servicio de pedidos](../FrontEcommerceITH/src/app/core/orders/orders.api.ts)
