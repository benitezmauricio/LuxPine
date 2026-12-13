# LuxPine
Interactive AI holiday storytelling agent that completes short family tales with 2D animated scenes, turning every finished story into a glowing ornament on a shared Christmas tree.

## Backend local

Configurá la conexión de PostgreSQL en el archivo `.env` de la raíz. Usá `.env.example` como referencia de nombres. El rol de LuxPine necesita permisos para crear tablas en el esquema de la base al ejecutar el seed.

Desde la raíz en PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m backend.app.seed
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --port 8000
```

La documentación interactiva está en `http://localhost:8000/docs`. Configurá `ALLOWED_ORIGINS` con los orígenes de frontend separados por comas. El modo demo de sugerencias funciona si la clave de Nebius está vacía.

Con la API en ejecución, configurá una semilla privada en `LUXPINE_AGENT_SEED` y arrancá el agente con `.\.venv\Scripts\python.exe -m backend.agent`. Vinculá su buzón desde Agentverse para usarlo en ASI:One. Si la API y el agente están en distintos alojamientos, configurá `LUXPINE_API_URL` con el origen de la API. `LUXPINE_PUBLIC_URL` permite responder con el enlace al cuento mediante `?story=<id>`.
