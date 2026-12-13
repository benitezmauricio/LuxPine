# LuxPine
Interactive AI holiday storytelling agent that completes short family tales with 2D animated scenes, turning every finished story into a glowing ornament on a shared Christmas tree.

## Backend local

Configurá la conexión de PostgreSQL en el archivo `.env` de la raíz. Usá `.env.example` como referencia de nombres. El rol de LuxPine necesita permisos para crear tablas en el esquema de la base al ejecutar el seed.

Desde la raíz en PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m backend.app.seed
```

## Ejecutar localmente (API + Agente Fetch.ai)

Abrí dos terminales de PowerShell en la raíz del proyecto. Mantené la API en ejecución mientras usás el agente.

**Terminal 1 — API**

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Agente Fetch.ai**

```powershell
.\.venv\Scripts\python.exe -m backend.agent
```

La documentación interactiva está en `http://127.0.0.1:8000/docs`. Configurá `ALLOWED_ORIGINS` con los orígenes de frontend separados por comas. El modo demo de sugerencias funciona si la clave de Nebius está vacía.

Si configuraste `AGENTVERSE_API_KEY`, el agente intenta registrar el Mailbox al arrancar. También podés vincularlo desde el enlace del Agent Inspector que aparece en la consola. Si `LUXPINE_AGENT_SEED` está vacía, uAgents conserva la identidad local en `private_keys.json`, excluido de Git. Para otro alojamiento, configurá `LUXPINE_API_URL`. `LUXPINE_PUBLIC_URL` permite responder con el enlace al cuento mediante `?story=<id>`.
