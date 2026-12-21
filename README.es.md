# LuxPine

![Pino navideño iluminado con historias ilustradas en un pueblo nevado](docs/assets/luxpine-banner.png)

[English](README.md) · **Español**

*Donde las historias se convierten en esferas luminosas*

[Probar en vivo](#probar-en-vivo) · [Capturas](#capturas) · [Arranque en local](#arranque-en-local) · [Arquitectura](#arquitectura) · [Modelo de datos](#diagrama-uml-modelo-de-dominio) · [Agente ASI:One](#agente-fetchai--asione) · [Despliegue](#despliegue-en-render-y-vercel)

LuxPine transforma cualquier idea en una historia navideña de tres escenas que se cuelga como una esfera luminosa en un pino compartido. Podés usarlo en español o en inglés desde la web o a través del agente de ASI:One.

[App en vivo](https://luxpine.vercel.app) · [Video de la demo (narración en español, subtítulos en inglés)](https://www.youtube.com/watch?v=JlwtatOWNhM) · [Perfil del agente de Fetch.ai en Agentverse](https://agentverse.ai/agents/details/agent1qdvlkld9lkqy9t28n503jwwrqx0npdej9npg3t09dpea7u42f9mnxenwlqj/profile)

## Funciones

- El selector `ES | EN` detecta el idioma compatible preferido del navegador en la primera visita y recuerda tu elección manual. El lector puede traducir la historia al abrirla e indica su idioma original.
- Los títulos aparecen en las esferas, también en pantallas táctiles. Usá los filtros por público o tocá la estrella para buscar por título o temática y abrir el lector de tres escenas. Las categorías vacías muestran «Próximamente» o «Coming soon».
- El indicador muestra si la API se está conectando, está conectada o está sin conexión. La app reintenta mientras Render arranca y vuelve a comprobar la conexión cuando recuperás la red o regresás a la pestaña.
- Activá la música ambiente mientras recorrés la plaza. Podés silenciarla o pasar a la siguiente pista.
- Creá una esfera desde la web sin registrarte o mandale tu idea a `@luxpine-agent` en ASI:One. FastAPI usa **Groq** mediante un cliente compatible con OpenAI y recurre al generador local cuando hace falta.

[Estado de la API](https://luxpine-api.onrender.com/api/v1/health) · [API de historias](https://luxpine-api.onrender.com/api/v1/stories)

## Probar en vivo

1. Abrí la [web](https://luxpine.vercel.app). Elegí una esfera o usá la estrella para encontrar una historia y leer sus tres escenas.
2. Seleccioná **Crear nueva esfera**, escribí tu idea, elegí el público y la temática, y colgá la historia en el pino. El título es opcional.
3. En [ASI:One](https://asi1.ai/), buscá `@luxpine-agent` y mandale una idea. Su respuesta incluye las tres escenas y un enlace a la esfera.

## Capturas

![Pino interactivo de LuxPine con sus esferas, filtros y paginación](docs/assets/luxpine-tree.jpg)

![Lector de LuxPine abierto en la primera escena de una historia ilustrada](docs/assets/luxpine-reader.jpg)

*Estas capturas muestran una etapa anterior con una vista inicial más sencilla.*

## Estructura del monorepo

| Ruta | Contenido |
| --- | --- |
| [`frontend/`](frontend/) | Pino interactivo, lector ilustrado y formulario de creación. |
| [`backend/`](backend/) | API, motor narrativo, modelos de PostgreSQL, migraciones y regeneración opcional de ilustraciones. |
| [`backend/agent.py`](backend/agent.py) | Punto de entrada del agente de Fetch.ai. Recibe mensajes de chat, llama a FastAPI y envía la telemetría. |
| [`docs/`](docs/) | Recursos de documentación y banner del proyecto. |

## Autor y contexto

| Desarrollador | Rol | Evento |
| --- | --- | --- |
| [@benitezmauricio](https://github.com/benitezmauricio) | Desarrollador Full Stack e Integración de Agentes IA | Hackathon Merry Shipmas |

## Stack tecnológico

| Capa | Tecnologías y función |
| --- | --- |
| Frontend | React, Vite, TypeScript y Tailwind CSS. Playlist MP3 con respaldo instrumental por Web Audio API. |
| Backend | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy y Pydantic. |
| Base de datos | PostgreSQL con las tablas `stories` y `story_scenes`. |
| Agente e IA | Fetch.ai `uagents`, Agentverse Mailbox y Chat Protocol para ASI:One. Groq con respaldo local. |
| Telemetría | API de ingesta de Merry Shipmas. El agente autentica el envío con `MS_INGEST_KEY` y reporta un identificador derivado por HMAC. |

## Arquitectura

```mermaid
flowchart LR
    Web["Usuario web"] --> Frontend["Frontend (React + Vite)"]
    Frontend -->|HTTP / JSON| API["FastAPI · respaldo narrativo local"]
    Chat["Usuario ASI:One"] --> Mailbox["Agentverse Mailbox (Fetch.ai)"]
    Mailbox -->|Agent Chat Protocol| Agent["Agente Fetch.ai (backend.agent)"]
    Agent -->|HTTP / JSON| API
    API --> DB[("PostgreSQL · relatos, escenas y caché de traducción")]
    API -->|Generación y traducción| Groq["Groq"]
    API -.-> Images["Proveedor de imágenes opcional"]
    Agent -->|MS_INGEST_KEY| Telemetry["Telemetría Merry Shipmas"]
```

La web y el agente comparten la API REST. El lector usa ilustraciones locales cuando la escena carece de imagen remota o esa imagen no carga.

<a name="diagrama-uml-modelo-de-dominio"></a>

## Diagrama UML — Modelo de dominio

```mermaid
classDiagram
    class Story {
        UUID id PK
        VARCHAR title [160]
        VARCHAR author_name [100]
        TEXT prompt_seed
        VARCHAR source [7]
        VARCHAR language [2]
        VARCHAR audience [6]
        JSONB translations
        VARCHAR ornament_color [40]
        INTEGER tree_slot
        VARCHAR theme [100]
        VARCHAR[] palette [40]
        VARCHAR character [160]
        TIMESTAMPTZ created_at
    }
    class StoryScene {
        UUID id PK
        UUID story_id FK
        INTEGER scene_order
        TEXT narrative_text
        VARCHAR visual_cue [240]
        TEXT image_prompt
        TEXT image_url
    }
    Story "1" *-- "0..3" StoryScene : contiene
```

`Story` y `StoryScene` corresponden a `stories` y `story_scenes`. Los números entre corchetes indican límites de `VARCHAR`, por elemento en `palette`. `story_id` referencia a `stories.id` con borrado en cascada. Admiten nulos `author_name`, `prompt_seed`, `language`, `audience`, `translations`, `image_prompt` e `image_url`.

La API exige tres escenas por historia. PostgreSQL restringe `scene_order` a 1–3 y garantiza su unicidad por historia. `tree_slot` es positivo y único, `source` admite `WEB` o `ASI_ONE` y `created_at` usa `now()` por defecto. La caché por idioma vive en `stories.translations` como JSONB.

## Arranque en local

Necesitás Python 3.11+, PostgreSQL en ejecución y Node.js 20.19+ o 22.12+ para el frontend. Ejecutá los comandos de PowerShell desde la raíz del proyecto.

### Configuración y carga inicial

Si estás configurando el proyecto por primera vez, creá el entorno virtual y copiá la plantilla de configuración. El comando conserva un `.env` que ya exista.

```powershell
if (-not (Test-Path .\.venv)) { python -m venv .venv }
if (-not (Test-Path .\.env)) { Copy-Item .env.example .env }
```

Configurá `DATABASE_URL` en el `.env` de la raíz. El rol de PostgreSQL necesita permisos para crear y actualizar tablas, además de leer y guardar historias.

| Variable | Servicio | Cuándo se configura | Propósito |
| --- | --- | --- | --- |
| `DATABASE_URL` | API | Requerida | Conexión a PostgreSQL. |
| `ALLOWED_ORIGINS` | API | Si el frontend usa otro origen | Orígenes CORS separados por comas. |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | API | Para habilitar Groq | Clave, URL compatible con OpenAI y modelo para generación y traducción. |
| `IMAGE_PROVIDER`, `IMAGE_BASE_URL`, `IMAGE_MODEL` | API | Opcionales | Adaptador, URL y modelo para ilustraciones remotas. |
| `IMAGE_API_KEY` | API | Si el proveedor de imágenes la exige | Autenticación del adaptador. |
| `AGENTVERSE_API_KEY` | Agente | Para el registro automático | Registra el Mailbox en Agentverse. |
| `LUXPINE_AGENT_SEED` | Agente | Opcional en local, estable en producción | Conserva la dirección pública del agente. |
| `LUXPINE_API_URL`, `LUXPINE_PUBLIC_URL` | Agente | Para despliegue | URL de FastAPI y base de los enlaces a esferas. |
| `MS_INGEST_KEY` | Agente | Para habilitar telemetría | Autentica la ingesta de Merry Shipmas. |
| `PORT` | API, Agente | Lo asigna Render | Puerto HTTP del servicio. |
| `VITE_API_URL` | Frontend | Para despliegue | URL pública de FastAPI. |
| `VITE_ASI_ONE_URL` | Frontend | Opcional | URL HTTPS para personalizar el enlace a ASI:One en la bienvenida y el formulario de creación. |

Para usar Groq, configurá las tres variables `LLM_*` con base `https://api.groq.com/openai/v1`. Si faltan credenciales o falla la generación, la API usa el motor narrativo local.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

FastAPI prepara el esquema al arrancar. Para cargar tres historias de muestra de forma opcional e idempotente, ejecutá `.\.venv\Scripts\python.exe -m backend.app.seed`.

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

Instalá las dependencias con el archivo de bloqueo del frontend y arrancá Vite.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Abrí [http://localhost:5173](http://localhost:5173). Definí `VITE_API_URL` antes de arrancar Vite para fijar la URL de la API. Si no está configurada, el frontend local usa `http://localhost:8000` por defecto y permite cambiarlo desde el indicador de conexión.

## Ilustraciones por escena y traducciones

El lector muestra las ilustraciones incluidas en la app y admite imágenes remotas por escena. El adaptador opcional se activa con `IMAGE_PROVIDER=openai` y espera una URL HTTPS pública y permanente en `data[0].url` de `POST /images/generations`. La API guarda la descripción visual y la URL de cada escena cuando están disponibles.

Para preparar el esquema manualmente, usá `python -m backend.app.migrate`. Con el proveedor de imágenes configurado, podés actualizar las ilustraciones de una historia con `python -m backend.app.regenerate_images UUID_DE_LA_HISTORIA`.

Al abrir una historia en otro idioma, el lector usa la traducción guardada o envía `POST /api/v1/stories/{id}/translations` con `language` igual a `es` o `en`. El texto original sigue visible durante la traducción. PostgreSQL guarda el resultado por idioma, y el pino aprovecha los títulos ya traducidos.

## Agente Fetch.ai / ASI:One

1. Definí una `LUXPINE_AGENT_SEED` privada y estable para conservar la dirección del agente. En local podés dejarla vacía. En ese caso, uAgents guarda y reutiliza la identidad en `private_keys.json`, excluido de Git.
2. Arrancá la API y el agente. Copiá de la consola el enlace del **Agent Inspector** y la dirección pública del agente (`agent1…`).
3. El agente intenta registrar el Mailbox al arrancar si configurás `AGENTVERSE_API_KEY`. Para conectarlo manualmente en local, abrí el Inspector con tu sesión de Agentverse y seleccioná **Connect → Mailbox**.
4. En [ASI:One](https://asi1.ai/), buscá `@luxpine-agent` y mandale una idea. Si no indicás el público, el agente te ofrece **Infantil**, **Para grandes** o **Me da igual (omitir)**. También responde preguntas sobre cómo empezar. La respuesta final incluye el título, las tres escenas y un enlace directo a la esfera. Ese enlace usa `LUXPINE_PUBLIC_URL`, con la URL de Vercel como valor predeterminado.
5. Consultá `GET /api/v1/stories` para verificar la historia con origen `ASI_ONE`. Si configuraste `MS_INGEST_KEY`, verificá la recepción en el panel de Merry Shipmas.

El flujo se validó en vivo con el generador local: respuesta en ASI:One, historia guardada en PostgreSQL y telemetría recibida por Merry Shipmas. La configuración del LLM se administra en el servicio de la API.

## Despliegue en Render y Vercel

Configurá dos Web Services de Python en Render, ambos desde la raíz del repositorio y con el build `pip install -r backend/requirements.txt`. Usá una instancia PostgreSQL accesible desde la API.

| Servicio | Comando de inicio | Ruta de healthcheck |
| --- | --- | --- |
| API | `python -m uvicorn backend.app.main:app --host 0.0.0.0 --port "$PORT"` | `/api/v1/health` |
| Agente | `python -m backend.agent` | `/health` |

- **API en Render.** Configurá la conexión con `DATABASE_URL`, el origen HTTPS de Vercel en `ALLOWED_ORIGINS` y las variables `LLM_*` para Groq. El healthcheck verifica que PostgreSQL permita consultar las tablas de historias y escenas.
- **Agente en Render.** Configurá `LUXPINE_AGENT_SEED` con una semilla privada estable, `AGENTVERSE_API_KEY` para el Mailbox, `MS_INGEST_KEY` para telemetría, `LUXPINE_API_URL` con la URL HTTPS de la API y `LUXPINE_PUBLIC_URL` con la URL de Vercel. Render define `PORT`. El proceso sirve `/` y `/health` en ese puerto mientras uAgents atiende el Mailbox. El healthcheck mide la disponibilidad del proceso y el registro del Mailbox se verifica en los logs de arranque.
- **Frontend en Vercel.** Elegí el preset Vite con directorio raíz `frontend`, build `npm run build` y salida `dist`. Configurá `VITE_API_URL` con la URL HTTPS de la API de Render. Guardá las credenciales en el servicio correspondiente de Render.

Si Agentverse informa `Agent mailbox not found`, compará la dirección pública `agent1…` del log de Render con la dirección registrada en Agentverse. Si falta el Mailbox, podés crearlo desde el Inspector local con **Connect → Mailbox** usando la misma `LUXPINE_AGENT_SEED` de Render. Después de conectarlo, detené el agente local y reiniciá el servicio en Render.

Para verificar el despliegue, consultá `/api/v1/health` en la API y `/health` en el agente. Abrí Vercel y comprobá que el árbol cargue las historias de la API.

Render Free suspende un servicio después de 15 minutos sin tráfico entrante. Antes de la demo, abrí la URL del agente para despertarlo y confirmá en ASI:One que responde. [Render Web Services](https://render.com/docs/web-services) · [Render Free](https://render.com/docs/free) · [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite)

[Guía oficial de Fetch.ai para el protocolo de chat y el Mailbox](https://innovationlab.fetch.ai/resources/docs/examples/chat-protocol/asi-compatible-uagents) · [Licencia MIT](LICENSE)
