# Instalación y ejecución local en Windows

La tienda Angular se puede explorar con los datos de demostración incluidos en el repositorio. El backend FastAPI se ejecuta por separado y ofrece un endpoint de verificación. Para probar estos dos componentes en local basta con usar la configuración de ejemplo, sin crear un proyecto de Supabase.

## Requisitos

- Windows con PowerShell y una copia local del repositorio.
- Node.js **22.12 o superior dentro de la rama 22**, con npm. Angular 20 admite esa rama a partir de esa versión y el flujo de compilación del proyecto usa Node.js 22.
- Python **3.12 o superior**, con los módulos `venv` y `pip`.
- Conexión a Internet para descargar las dependencias de npm y Python.

Abre PowerShell en la raíz del repositorio y comprueba las versiones.

```powershell
node --version
npm.cmd --version
python --version
```

## Frontend con Angular

Desde la raíz del repositorio, instala las versiones fijadas en el archivo de dependencias y arranca el servidor de desarrollo.

```powershell
Set-Location -LiteralPath '.\FrontEcommerceITH'
npm.cmd ci
npm.cmd start
```

Abre [la tienda local](http://localhost:4200/) cuando termine la compilación. El catálogo se carga desde los archivos JSON de `public/data/seed/` y los flujos de demostración guardan datos en el navegador.

## Backend con FastAPI

Abre una segunda ventana de PowerShell en la raíz del repositorio. Crea un entorno virtual e instala las dependencias declaradas en `pyproject.toml`. Los comandos llaman directamente a los ejecutables del entorno virtual, por lo que funcionan sin ejecutar el script de activación de PowerShell.

```powershell
Set-Location -LiteralPath '.\BackEcommerceITH'
python -m venv .venv
& '.\.venv\Scripts\python.exe' -m pip install -e .
```

Crea el archivo `.env` a partir de la plantilla si todavía no existe. Los valores ficticios de la plantilla bastan para el endpoint de verificación porque FastAPI carga las variables como texto y esa ruta no abre una conexión a Supabase.

```powershell
if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}
& '.\.venv\Scripts\fastapi.exe' dev app/main.py --host 127.0.0.1 --port 8000
```

Abre [la documentación interactiva de la API](http://127.0.0.1:8000/docs) o ejecuta el siguiente comando desde otra ventana de PowerShell. La respuesta esperada es `{"status":"ok"}`.

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/v1/health' | ConvertTo-Json -Compress
```

Para detener cada servidor, pulsa Ctrl+C en la ventana correspondiente.

## Problemas frecuentes

| Problema | Qué revisar |
| --- | --- |
| PowerShell bloquea `npm.ps1` | Usa `npm.cmd` como en la guía. Los comandos del backend llaman directamente a los ejecutables de `.venv`. |
| `node` o `python` no se encuentran, o la versión es incompatible | Comprueba las versiones en una ventana nueva después de instalar las herramientas. Si `python` abre Microsoft Store y tienes instalado el lanzador de Python, prueba `py -3.12 --version` y usa `py -3.12 -m venv .venv` para crear el entorno. |
| `npm.cmd ci` falla al leer el archivo de dependencias | Ejecuta el comando desde `FrontEcommerceITH` y comprueba que `package.json` y `package-lock.json` pertenezcan a la misma revisión del repositorio. |
| FastAPI muestra un error de validación al iniciar | Ejecuta FastAPI desde `BackEcommerceITH`. Comprueba que el archivo se llame `.env`, sin extensión `.txt`, y que defina `SUPABASE_URL` y `SUPABASE_KEY` como en la plantilla. |
| El puerto 4200 u 8000 está ocupado | Detén el proceso que lo usa o cambia el puerto. Para Angular puedes usar `npm.cmd start -- --port 4201`. Para FastAPI cambia `--port 8000` por `--port 8001` y usa ese puerto en las URL de verificación. |
| El navegador bloquea una llamada de prueba por CORS | El backend permite por defecto el origen `http://localhost:4200`. Si pruebas desde otro origen, añade en el `.env` una lista JSON como `CORS_ORIGINS=["http://localhost:4201"]` y reinicia FastAPI. |
| La tienda abre, pero faltan productos | Desde el servidor de Angular, comprueba que `/data/seed/catalogo.json` se pueda abrir. Si el navegador conserva datos de una sesión anterior, usa una ventana privada para probar con datos iniciales. |

## Archivos de referencia

- [Dependencias y comandos del frontend](../FrontEcommerceITH/package.json)
- [Configuración de Angular](../FrontEcommerceITH/angular.json)
- [Dependencias y versión de Python](../BackEcommerceITH/pyproject.toml)
- [Plantilla de variables de entorno](../BackEcommerceITH/.env.example)
- [Configuración del backend](../BackEcommerceITH/app/core/config.py)
