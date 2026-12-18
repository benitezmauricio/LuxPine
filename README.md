# LuxPine

![Pino navideño iluminado con esferas de cuentos en un pueblo nevado](docs/assets/luxpine-banner.png)

[Probar en local](#arranque-en-local) · [Arquitectura](#arquitectura) · [Modelo de datos](#diagrama-uml-modelo-de-dominio) · [Agente ASI:One](#agente-fetchai--asione) · [Despliegue](#despliegue-en-render-y-vercel)

LuxPine es un agente conversacional navideño que transforma ideas familiares en cuentos cortos con tres escenas ilustradas en 2D. Cada cuento guardado se convierte en una esfera luminosa interactiva en un pino compartido. Podés crear historias desde la web o conversar con el agente en ASI:One.

El backend genera borradores con **Nebius Token Factory** y usa el generador local integrado cuando falta la clave del proveedor. Las esferas se cargan desde la API. Mientras responde, el pino muestra un estado de carga; si falla la conexión, permite reintentar.

## Estructura del monorepo

| Ruta | Contenido |
| --- | --- |
| [`frontend/`](frontend/) | Aplicación web de React con el pino interactivo, el visor de escenas y la creación de cuentos. |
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
| Frontend | React, Vite, TypeScript y Tailwind CSS. Playlist MP3 con respaldo instrumental por Web Audio API. |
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

Configurá `DATABASE_URL` en el `.env` de la raíz con la conexión de PostgreSQL. El rol local necesita permisos para crear tablas en el esquema y guardar cuentos.

Para generar cuentos con un proveedor compatible con la API de OpenAI en modo JSON, configurá `LLM_API_KEY`, `LLM_BASE_URL` y `LLM_MODEL`. Sin `LLM_API_KEY`, se usa `NEBIUS_API_KEY` con la URL de Nebius. Sin `LLM_BASE_URL` se usa la URL de Nebius, y sin `LLM_MODEL` se usa `NEBIUS_MODEL` o su valor predeterminado. Sin claves o si el proveedor falla o devuelve un cuento inválido, las sugerencias usan el generador local.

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

Instalá las dependencias con el archivo de bloqueo del frontend y arrancá Vite.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Abrí [http://localhost:5173](http://localhost:5173). Definí `VITE_API_URL` antes de arrancar Vite para fijar la URL de la API. Si no está configurada, el frontend local usa `http://localhost:8000` por defecto y permite cambiarlo desde el indicador de conexión.

## Ilustraciones por escena y traducciones

La API conserva tres escenas por cuento. El generador guarda una descripción visual en inglés por escena y el lector usa la ilustración de esa escena cuando está disponible. Para activar el proveedor, configurá `IMAGE_PROVIDER=openai`, `IMAGE_BASE_URL`, `IMAGE_MODEL` y, si el servicio requiere autenticación, `IMAGE_API_KEY` en el entorno de FastAPI. Con `IMAGE_PROVIDER` vacío o en `none`, el lector usa las ilustraciones locales.

El adaptador envía un `POST` a `<IMAGE_BASE_URL>/images/generations` por escena, en paralelo. Envía JSON con `model`, `prompt` y `n: 1`, más `Authorization: Bearer …` si hay clave. Espera una respuesta JSON con `data[0].url`, una **URL HTTPS pública y permanente** servida por el proveedor o por su almacenamiento durable. Si el servicio devuelve imágenes en base64 o enlaces temporarios, el adaptador del proveedor debe publicarlas en almacenamiento durable y devolver ese enlace. LuxPine guarda los enlaces en PostgreSQL. Ante cuotas, errores o al superar 12 segundos, conserva las imágenes que llegaron y usa ilustraciones locales para las escenas restantes.

El arranque de FastAPI crea las tablas faltantes y aplica la migración aditiva de forma idempotente. Para inicializar el esquema manualmente, usá `python -m backend.app.migrate`. La carga de cuentos de muestra es opcional y se ejecuta aparte con `python -m backend.app.seed`. Para ilustrar un cuento anterior bajo demanda, ejecutá `python -m backend.app.regenerate_images UUID_DEL_CUENTO` con el proveedor configurado. Si faltan las descripciones visuales, ese comando usa el LLM para prepararlas. Una regeneración parcial conserva las ilustraciones que no pudo reemplazar.

Al abrir un cuento o cambiar el idioma del lector, se usa la traducción guardada si está disponible. Si falta, el lector llama a `POST /api/v1/stories/{id}/translations` con `language` igual a `es` o `en` y mantiene el original visible mientras espera. PostgreSQL guarda el resultado por cuento e idioma. El listado usa los títulos ya traducidos, y los cuentos antiguos sin idioma guardado se clasifican según su texto.

## Agente Fetch.ai / ASI:One

1. Definí una `LUXPINE_AGENT_SEED` privada y estable para conservar la dirección del agente. En local podés dejarla vacía. En ese caso, uAgents guarda y reutiliza la identidad en `private_keys.json`, excluido de Git.
2. Arrancá la API y el agente. Copiá de la consola el enlace del **Agent Inspector** y la dirección pública del agente (`agent1…`).
3. El agente intenta registrar el Mailbox al arrancar si configurás `AGENTVERSE_API_KEY`. Para conectarlo manualmente en local, abrí el Inspector con tu sesión de Agentverse y seleccioná **Connect → Mailbox**.
4. Entrá a [ASI:One](https://asi1.ai/), abrí el chat y buscá tu agente en **Agents** por su nombre o handle. Mandale una idea, por ejemplo «Un zorrito busca una estrella que cayó en la plaza». El agente genera y guarda el cuento mediante la API, y responde con el título, las tres escenas y un enlace directo a la esfera. El enlace usa `LUXPINE_PUBLIC_URL` cuando está configurada y `https://luxpine.vercel.app` por defecto.
5. Confirmá que el cuento aparezca en `GET /api/v1/stories` con origen `ASI_ONE`. Si configuraste `MS_INGEST_KEY`, podés comprobar la recepción de telemetría en el panel de Merry Shipmas.

El flujo completo se validó en vivo con el generador local integrado. El agente respondió desde ASI:One, el cuento quedó guardado en PostgreSQL y se confirmó la recepción de la telemetría de Merry Shipmas. El soporte para Nebius Token Factory se habilita configurando `NEBIUS_API_KEY`.

## Despliegue en Render y Vercel

Configurá dos Web Services de Python en Render, ambos desde la raíz del repositorio y con el build `pip install -r backend/requirements.txt`. Usá una instancia PostgreSQL accesible desde la API.

| Servicio | Comando de inicio | Ruta de healthcheck |
| --- | --- | --- |
| API | `python -m uvicorn backend.app.main:app --host 0.0.0.0 --port "$PORT"` | `/api/v1/health` |
| Agente | `python -m backend.agent` | `/health` |

- **API en Render.** Configurá `DATABASE_URL` y `ALLOWED_ORIGINS` con el origen HTTPS exacto de Vercel. Definí las variables del proveedor LLM en el entorno del servicio, según la configuración de arriba. El healthcheck verifica que las tablas de cuentos y escenas se puedan consultar con el esquema actual.
- **Agente en Render.** Configurá `LUXPINE_AGENT_SEED` con una semilla privada estable, `AGENTVERSE_API_KEY` para el Mailbox, `MS_INGEST_KEY` para telemetría, `LUXPINE_API_URL` con la URL HTTPS de la API y `LUXPINE_PUBLIC_URL` con la URL de Vercel. Render define `PORT`. El proceso sirve `/` y `/health` en ese puerto mientras uAgents atiende el Mailbox. El healthcheck mide la disponibilidad del proceso y el registro del Mailbox se verifica en los logs de arranque.
- **Frontend en Vercel.** Elegí el preset Vite con directorio raíz `frontend`, build `npm run build` y salida `dist`. Configurá `VITE_API_URL` con la URL HTTPS de la API de Render. Guardá las credenciales en el servicio correspondiente de Render.

Si Agentverse informa `Agent mailbox not found`, compará la dirección pública `agent1…` del log de Render con la dirección registrada en Agentverse. Si falta el Mailbox, podés crearlo desde el Inspector local con **Connect → Mailbox** usando la misma `LUXPINE_AGENT_SEED` de Render. Después de conectarlo, detené el agente local y reiniciá el servicio en Render.

Para verificar el despliegue, consultá `/api/v1/health` en la API y `/health` en el agente. Abrí Vercel y comprobá que el árbol cargue cuentos de la API. Mandá una idea por ASI:One y abrí la esfera desde el enlace que devuelve el agente.

Render Free suspende un servicio después de 15 minutos sin tráfico entrante. Antes de la demo, abrí la URL del agente para despertarlo y confirmá en ASI:One que responde. [Render Web Services](https://render.com/docs/web-services) · [Render Free](https://render.com/docs/free) · [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite)

[Guía oficial de Fetch.ai para el protocolo de chat y el Mailbox](https://innovationlab.fetch.ai/resources/docs/examples/chat-protocol/asi-compatible-uagents) · [Licencia MIT](LICENSE)
