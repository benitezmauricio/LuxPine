# LuxPine

![Pino navideño iluminado con esferas de cuentos en un pueblo nevado](docs/assets/luxpine-banner.png)

[Probar en local](#arranque-en-local) · [Arquitectura](#arquitectura) · [Modelo de datos](#diagrama-uml-modelo-de-dominio) · [Agente ASI:One](#agente-fetchai--asione)

LuxPine es un agente conversacional navideño que transforma ideas familiares en cuentos cortos con tres escenas ilustradas en 2D. Cada cuento guardado se convierte en una esfera luminosa interactiva en un pino compartido. Podés crear historias desde la web o conversar con el agente en ASI:One.

El backend genera borradores con **Nebius Token Factory** y ofrece un modo demo integrado cuando falta la clave del proveedor. Si el frontend queda sin acceso a la API, ofrece cinco cuentos de muestra y guarda las esferas de prueba en el navegador.

## Estructura del monorepo

| Ruta | Contenido |
| --- | --- |
| `frontend/` | Aplicación web de React con el pino interactivo, el visor de escenas y la creación de cuentos. Su incorporación a `main` se sigue en la [Issue #7](https://github.com/benitezmauricio/LuxPine/issues/7). |
| [`backend/`](backend/) | API, configuración, modelos de PostgreSQL, motor narrativo y carga de cuentos iniciales. |
| [`backend/agent.py`](backend/agent.py) | Punto de entrada del agente de Fetch.ai. Recibe mensajes de chat, llama a FastAPI y envía la telemetría. |
| [`docs/`](docs/) | Recursos de documentación y banner del proyecto. |

## Autor y contexto

| Desarrollador | Rol | Evento |
| --- | --- | --- |
| [@benitezmauricio](https://github.com/benitezmauricio) | Desarrollador Full Stack e Integración de Agentes IA | Hackathon Merry Shipmas |

## Stack tecnológico

| Capa | Tecnologías y función |
| --- | --- |
| Frontend | React, Vite, TypeScript y Tailwind CSS. Web Audio API para sintetizar música instrumental. |
| Backend | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy y Pydantic. |
| Base de datos | PostgreSQL con las tablas `stories` y `story_scenes`. |
| Agente e IA | Fetch.ai `uagents`, Agentverse Mailbox y Agent Chat Protocol para ASI:One. Nebius Token Factory con fallback local. |
| Telemetría | API de ingesta de Merry Shipmas. El agente autentica el envío con `MS_INGEST_KEY` y reporta un identificador derivado por HMAC. |

## Arquitectura

```mermaid
flowchart LR
    Web["Usuario web"] --> Frontend["Frontend (React + Vite)"]
    Frontend -->|HTTP / JSON| API["FastAPI (backend/app)"]
    Chat["Usuario ASI:One"] --> Mailbox["Agentverse Mailbox (Fetch.ai)"]
    Mailbox -->|Agent Chat Protocol| Agent["Agente Fetch.ai (backend.agent)"]
    Agent -->|HTTP / JSON| API
    API --> DB[("PostgreSQL")]
    API -->|Generación de borradores| Nebius["Nebius Token Factory"]
    Agent -->|MS_INGEST_KEY| Telemetry["Telemetría Merry Shipmas"]
```

FastAPI concentra la generación y el guardado de cuentos. La web y el agente comparten la misma API REST. La telemetría sale del agente cuando recibe un mensaje y las credenciales se configuran en el entorno del backend o del agente.

<a name="diagrama-uml-modelo-de-dominio"></a>

## Diagrama UML — Modelo de dominio

```mermaid
classDiagram
    class Story {
        UUID id
        VARCHAR title [160]
        VARCHAR author_name [100]
        TEXT prompt_seed
        VARCHAR source [7]
        VARCHAR ornament_color [40]
        INTEGER tree_slot
        VARCHAR theme [100]
        VARCHAR weather [100]
        VARCHAR[] palette [40]
        VARCHAR character [160]
        TIMESTAMPTZ created_at
    }
    class StoryScene {
        UUID id
        UUID story_id
        INTEGER scene_order
        TEXT narrative_text
        VARCHAR visual_cue [240]
        VARCHAR mood [80]
    }
    Story "1" *-- "1..*" StoryScene : contiene
```

`Story` corresponde a `stories` y `StoryScene` a `story_scenes`. Los corchetes con un número indican el límite de cada `VARCHAR`. En `palette` ese límite aplica a cada color del arreglo. Ambas tablas usan `id` como clave primaria. `story_id` referencia al cuento con borrado en cascada. `author_name` y `prompt_seed` admiten nulos.

La API exige exactamente tres escenas por cuento. PostgreSQL restringe `scene_order` al rango 1–3, garantiza un orden único por cuento y reserva un `tree_slot` único y positivo por esfera. El origen es `WEB` o `ASI_ONE`.

## Arranque en local

Necesitás Python 3.11+, PostgreSQL en ejecución y Node.js 20.19+ o 22.12+ para el frontend. Ejecutá los comandos de PowerShell desde la raíz del proyecto.

### Configuración y carga inicial

Si estás configurando el proyecto por primera vez, creá el entorno virtual y copiá la plantilla de configuración. El comando conserva un `.env` que ya exista.

```powershell
if (-not (Test-Path .\.venv)) { python -m venv .venv }
if (-not (Test-Path .\.env)) { Copy-Item .env.example .env }
```

Configurá `DATABASE_URL` en el `.env` de la raíz con la conexión de PostgreSQL. El rol local necesita permisos para crear tablas en el esquema y guardar cuentos. Configurá `NEBIUS_API_KEY` y, si corresponde, `NEBIUS_MODEL` para habilitar la generación con el proveedor. Con la clave vacía, las sugerencias usan el modo demo.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m backend.app.seed
```

El seed crea las tablas que falten y carga tres cuentos iniciales. Podés volver a correrlo sin duplicar los cuentos.

### Terminal 1 — API FastAPI

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Abrí la [documentación interactiva](http://127.0.0.1:8000/docs) o consultá el [estado de la API](http://127.0.0.1:8000/api/v1/health) para verificar la conexión con PostgreSQL. CORS admite `http://localhost:5173` por defecto. Si usás otros orígenes de frontend, agregalos a `ALLOWED_ORIGINS` separados por comas.

### Terminal 2 — Agente Fetch.ai

Con la API en ejecución, completá la [configuración de Agentverse](#agente-fetchai--asione) y arrancá el agente.

```powershell
.\.venv\Scripts\python.exe -m backend.agent
```

### Terminal 3 — Frontend

En una copia que incluya `frontend/package.json`, instalá las dependencias y arrancá Vite.

```powershell
npm.cmd --prefix frontend install
npm.cmd --prefix frontend run dev
```

Abrí [http://localhost:5173](http://localhost:5173). Vite usa `http://localhost:8000` como URL predeterminada para la API. Podés cambiarla desde el indicador de conexión o definir `VITE_API_URL` en la terminal de Vite antes de arrancarlo. Esta variable contiene una URL pública del backend.

## Agente Fetch.ai / ASI:One

1. En `main`, definí una `LUXPINE_AGENT_SEED` privada y estable en el `.env` para conservar la dirección del agente. En `feat/backend-setup`, la semilla es opcional. Si la dejás vacía, uAgents guarda y reutiliza la identidad local en `private_keys.json`, excluido de Git.
2. Arrancá la API y el agente. Copiá de la consola el enlace del **Agent Inspector** y la dirección pública del agente (`agent1…`).
3. En `feat/backend-setup`, el agente intenta registrar el Mailbox al arrancar si configurás `AGENTVERSE_API_KEY`. Para conectarlo manualmente, abrí el Inspector con tu sesión de Agentverse y seleccioná **Connect → Mailbox**. Este es el paso de conexión en `main`.
4. Entrá a [ASI:One](https://asi1.ai/), abrí el chat y buscá tu agente en **Agents** por su nombre o handle. Mandale una idea, por ejemplo «Un zorrito busca una estrella que cayó en la plaza». El agente genera y guarda el cuento mediante la API. Si configuraste `LUXPINE_PUBLIC_URL` con el origen del frontend, devuelve un enlace directo a la esfera.
5. Confirmá que el cuento aparezca en `GET /api/v1/stories` con origen `ASI_ONE`. Si configuraste `MS_INGEST_KEY`, podés comprobar la recepción de telemetría en el panel de Merry Shipmas.

El flujo completo se validó en vivo con el generador local integrado. El agente respondió desde ASI:One, el cuento quedó guardado en PostgreSQL y se confirmó la recepción de la telemetría de Merry Shipmas. El soporte para Nebius Token Factory se habilita configurando `NEBIUS_API_KEY`. [Validación en la Issue #6](https://github.com/benitezmauricio/LuxPine/issues/6)

[Guía oficial de Fetch.ai para el protocolo de chat y el Mailbox](https://innovationlab.fetch.ai/resources/docs/examples/chat-protocol/asi-compatible-uagents) · [Licencia MIT](LICENSE)
