# LuxPine

![A lit Christmas tree with illustrated stories in a snowy village](docs/assets/luxpine-banner.png)

**English** · [Español](README.es.md)

*Where stories become glowing ornaments*

[Try it live](#try-it-live) · [Screenshots](#screenshots) · [Local setup](#local-setup) · [Architecture](#architecture) · [Data model](#uml-diagram--domain-model) · [ASI:One agent](#fetchai-agent--asione) · [Deployment](#deployment-on-render-and-vercel)

LuxPine turns any idea into a 3-scene holiday story hung as a glowing ornament on a shared Christmas tree. Explore it in English or Spanish on the web or through the ASI:One agent.

[Live app](https://luxpine.vercel.app) · [Demo walkthrough (Spanish narration, English subtitles)](https://www.youtube.com/watch?v=JlwtatOWNhM) · [Fetch.ai / Agentverse agent profile](https://agentverse.ai/agents/details/agent1qdvlkld9lkqy9t28n503jwwrqx0npdej9npg3t09dpea7u42f9mnxenwlqj/profile)

## Merry Shipmas v3

- The `ES | EN` switch detects the browser’s preferred supported language on the first visit and remembers a manual choice. The reader can translate a story when opened and show its original language.
- Story titles stay visible directly on the ornaments, including on touchscreens. Use the audience filters to browse, or select the star to search by title or theme and open the three-scene reader. Empty categories display “Coming soon” or “Próximamente.”
- The connection indicator shows when the API is connecting, connected, or offline. The app retries while Render wakes up and rechecks the connection when the network returns or you revisit the tab.
- Turn on the ambient playlist as you explore the plaza. You can mute it or skip to the next track.
- Create an ornament in the web app without signing in, or send your idea to `@luxpine-agent` in ASI:One. FastAPI uses **Groq** through an OpenAI-compatible client for story generation and falls back to a local generator when needed.

[API health check](https://luxpine-api.onrender.com/api/v1/health) · [Stories API](https://luxpine-api.onrender.com/api/v1/stories)

## Try it live

1. Open the [web app](https://luxpine.vercel.app). Select an ornament or use the star to find a story and read its three scenes.
2. Select **Create ornament**, enter an idea, choose an audience and theme, and hang the new story on the tree. The title field is optional.
3. On [ASI:One](https://asi1.ai/), find `@luxpine-agent` and send it a story idea. The reply includes all three scenes and a link to the ornament.

## Screenshots

![LuxPine's interactive tree with the English interface and audience filters](docs/assets/luxpine-tree-en.jpg)

![The first illustrated scene of The Little Fox and the Star of Purmamarca in English](docs/assets/luxpine-reader-en.jpg)

*These screenshots show an earlier iteration with a simpler opening view.*

## Monorepo structure

| Path | Contents |
| --- | --- |
| [`frontend/`](frontend/) | Interactive tree, illustrated story reader, and story creation form. |
| [`backend/`](backend/) | API, story engine, PostgreSQL models, migrations, and optional illustration regeneration. |
| [`backend/agent.py`](backend/agent.py) | Fetch.ai agent entry point. It receives chat messages, calls FastAPI, and sends telemetry. |
| [`docs/`](docs/) | Documentation assets and the project banner. |

## Author and context

| Developer | Role | Event |
| --- | --- | --- |
| [@benitezmauricio](https://github.com/benitezmauricio) | Full-stack development and AI agent integration | Merry Shipmas hackathon |

## Tech stack

| Layer | Technologies and purpose |
| --- | --- |
| Frontend | React, Vite, TypeScript, and Tailwind CSS. MP3 playlist with an instrumental Web Audio API fallback. |
| Backend | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy, and Pydantic. |
| Database | PostgreSQL with the `stories` and `story_scenes` tables. |
| Agent and AI | Fetch.ai `uagents`, Agentverse Mailbox, and the Chat Protocol for ASI:One. Groq with local fallback. |
| Telemetry | Merry Shipmas ingestion API. The agent authenticates with `MS_INGEST_KEY` and sends an HMAC-derived identifier. |

## Architecture

```mermaid
flowchart LR
    Web["Web user"] --> Frontend["Frontend (React + Vite)"]
    Frontend -->|HTTP / JSON| API["FastAPI · local story fallback"]
    Chat["ASI:One user"] --> Mailbox["Agentverse Mailbox (Fetch.ai)"]
    Mailbox -->|Agent Chat Protocol| Agent["Fetch.ai agent (backend.agent)"]
    Agent -->|HTTP / JSON| API
    API --> DB[("PostgreSQL · stories, scenes, and translation cache")]
    API -->|Generation and translation| Groq["Groq"]
    API -.-> Images["Optional image provider"]
    Agent -->|MS_INGEST_KEY| Telemetry["Merry Shipmas telemetry"]
```

The web app and the agent share the REST API. The reader uses local illustrations when a scene has no remote image or the image fails to load.

## UML diagram — Domain model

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
    Story "1" *-- "0..3" StoryScene : contains
```

`Story` and `StoryScene` map to `stories` and `story_scenes`. Brackets show `VARCHAR` length limits. For `palette`, the limit applies to each element. `story_id` references `stories.id` with cascading deletion. Nullable fields include `author_name`, `prompt_seed`, `language`, `audience`, `translations`, `image_prompt`, and `image_url`.

The API requires three scenes per story. PostgreSQL limits `scene_order` to 1–3 and enforces uniqueness within each story. `tree_slot` is positive and unique, `source` accepts `WEB` or `ASI_ONE`, and `created_at` defaults to `now()`. Translations are cached by language in the `stories.translations` JSONB column.

## Local setup

You need Python 3.11+, a running PostgreSQL instance, and Node.js 20.19+ or 22.12+ for the frontend. Run these PowerShell commands from the repository root.

### Configuration and seed data

On first setup, create a virtual environment and copy the configuration template. The command preserves an existing `.env` file.

```powershell
if (-not (Test-Path .\.venv)) { python -m venv .venv }
if (-not (Test-Path .\.env)) { Copy-Item .env.example .env }
```

Set `DATABASE_URL` in the root `.env`. The PostgreSQL role needs permission to create and update tables, as well as read and save stories.

| Variable | Service | When to set it | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | API | Required | PostgreSQL connection. |
| `ALLOWED_ORIGINS` | API | When the frontend uses another origin | Comma-separated CORS origins. |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | API | To enable Groq | API key, OpenAI-compatible base URL, and model for generation and translation. |
| `IMAGE_PROVIDER`, `IMAGE_BASE_URL`, `IMAGE_MODEL` | API | Optional | Adapter, base URL, and model for remote illustrations. |
| `IMAGE_API_KEY` | API | When the image provider requires it | Authenticates the adapter. |
| `AGENTVERSE_API_KEY` | Agent | For automatic registration | Registers the Mailbox on Agentverse. |
| `LUXPINE_AGENT_SEED` | Agent | Optional locally, stable in production | Preserves the agent's public address. |
| `LUXPINE_API_URL`, `LUXPINE_PUBLIC_URL` | Agent | For deployment | FastAPI URL and base URL for ornament links. |
| `MS_INGEST_KEY` | Agent | To enable telemetry | Authenticates requests to Merry Shipmas. |
| `PORT` | API, Agent | Assigned by Render | Service HTTP port. |
| `VITE_API_URL` | Frontend | For deployment | Public FastAPI URL. |
| `VITE_ASI_ONE_URL` | Frontend | Optional | HTTPS override for the ASI:One link in the welcome card and creation form. |

To use Groq, set all three `LLM_*` variables with `https://api.groq.com/openai/v1` as the base URL. If credentials are missing or generation fails, the API uses the local story engine.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

FastAPI prepares the schema at startup. To load three sample stories, optionally run `.\.venv\Scripts\python.exe -m backend.app.seed`. Running the command again does not create duplicates.

### Terminal 1 — FastAPI

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Open the [interactive API docs](http://127.0.0.1:8000/docs) or check the [API health endpoint](http://127.0.0.1:8000/api/v1/health) to verify the PostgreSQL connection. CORS allows `http://localhost:5173` by default. Add other frontend origins to `ALLOWED_ORIGINS`, separated by commas.

### Terminal 2 — Fetch.ai agent

With the API running, complete the [Agentverse setup](#fetchai-agent--asione) and start the agent.

```powershell
.\.venv\Scripts\python.exe -m backend.agent
```

### Terminal 3 — Frontend

Install the frontend dependencies from the lockfile and start Vite.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Open [http://localhost:5173](http://localhost:5173). Set `VITE_API_URL` before starting Vite to specify the API URL. Otherwise, the local frontend defaults to `http://localhost:8000` and lets you change it from the connection indicator.

## Scene illustrations and translations

The reader displays scene illustrations from the app and supports remote scene images. The optional image adapter uses `IMAGE_PROVIDER=openai` and expects a permanent public HTTPS URL in `data[0].url` from `POST /images/generations`. The API stores each scene's visual description and image URL when available.

To prepare the schema manually, run `python -m backend.app.migrate`. With an image provider configured, you can update a story's illustrations with `python -m backend.app.regenerate_images UUID_DE_LA_HISTORIA`.

When you open a story in another language, the reader uses the cached translation if available or sends `POST /api/v1/stories/{id}/translations` with `language` set to `es` or `en`. The original text stays visible while translation is in progress. PostgreSQL stores the result by language, and the tree displays translated titles when available.

## Fetch.ai agent / ASI:One

1. Set a stable, private `LUXPINE_AGENT_SEED` to keep the same agent address. You can leave it unset locally, in which case uAgents stores and reuses the identity in the Git-ignored `private_keys.json` file.
2. Start the API and agent. Copy the **Agent Inspector** link and public agent address (`agent1…`) from the console.
3. The agent attempts to register its Mailbox at startup when `AGENTVERSE_API_KEY` is set. To connect it manually during local setup, sign in to Agentverse, open the Inspector, and select **Connect → Mailbox**.
4. On [ASI:One](https://asi1.ai/), find `@luxpine-agent` and send it an idea. If you leave out the audience, the agent offers **Kids**, **Adults**, or **Skip**. It can also answer questions about how to get started. The finished reply includes the title, all three scenes, and a direct link to the ornament. The link uses `LUXPINE_PUBLIC_URL` and defaults to the Vercel URL.
5. Check `GET /api/v1/stories` for the story with source `ASI_ONE`. If you set `MS_INGEST_KEY`, verify telemetry in the Merry Shipmas dashboard.

The live flow was verified with the local generator. ASI:One returned the story, PostgreSQL saved it, and Merry Shipmas received telemetry. The LLM is configured in the API service.

## Deployment on Render and Vercel

Create two Python Web Services on Render. Use the repository root and `pip install -r backend/requirements.txt` as the build command for both. Use a PostgreSQL instance that the API can reach.

| Service | Start command | Health check path |
| --- | --- | --- |
| API | `python -m uvicorn backend.app.main:app --host 0.0.0.0 --port "$PORT"` | `/api/v1/health` |
| Agent | `python -m backend.agent` | `/health` |

- **API on Render.** Set the database connection in `DATABASE_URL`, the Vercel HTTPS origin in `ALLOWED_ORIGINS`, and the `LLM_*` variables for Groq. The health check verifies that PostgreSQL can query the story and scene tables.
- **Agent on Render.** Set a stable, private `LUXPINE_AGENT_SEED`, `AGENTVERSE_API_KEY` for the Mailbox, `MS_INGEST_KEY` for telemetry, `LUXPINE_API_URL` to the HTTPS API URL, and `LUXPINE_PUBLIC_URL` to the Vercel URL. Render sets `PORT`. The process serves `/` and `/health` on that port while uAgents handles the Mailbox. The health check reports process availability. Check the startup logs for Mailbox registration.
- **Frontend on Vercel.** Select the Vite preset, with `frontend` as the root directory, `npm run build` as the build command, and `dist` as the output directory. Point `VITE_API_URL` to the HTTPS API URL on Render. Store credentials in the corresponding Render service.

If Agentverse reports `Agent mailbox not found`, compare the public `agent1…` address in the Render log with the address registered on Agentverse. To create a missing Mailbox, use the same `LUXPINE_AGENT_SEED` as Render and select **Connect → Mailbox** from the local Inspector. Then stop the local agent and restart the service on Render.

To verify the deployment, check `/api/v1/health` on the API and `/health` on the agent. Open the Vercel app and verify that the tree loads stories from the API.

Render Free spins down a service after 15 minutes without incoming traffic. Before the demo, open the agent's URL to wake it up and verify that it responds on ASI:One. [Render Web Services](https://render.com/docs/web-services) · [Render Free](https://render.com/docs/free) · [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)

[Official Fetch.ai guide to the Chat Protocol and Mailbox](https://innovationlab.fetch.ai/resources/docs/examples/chat-protocol/asi-compatible-uagents) · [MIT license](LICENSE)
