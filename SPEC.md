# LuxPine | Especificación de referencia para Codex
Convertí cada cuento navideño terminado en una esfera luminosa en un árbol compartido.
Merry Shipmas Hackathon · Online (San Salvador de Jujuy, AR) · 12/12/2026 – 20/12/2026
Versión 1.1 | Alcance exclusivo: MVP de hackathon | Owner: @mauribntz (Solo builder)

## 01. Decisiones cerradas y propósito
Esta especificación consolida la arquitectura definitiva de **LuxPine** para trabajar de forma individual con **Codex App** (backend, agente y base de datos) y **Lovable** (frontend visual), coordinando el flujo desde **Alook**. Evita reabrir discusiones de stack (C++, Spring Boot o microservicios).

- **Producto:** LuxPine es una experiencia interactiva navideña para familias, niños y narradores. Un agente de IA ayuda a superar la hoja en blanco sugiriendo giros o autocompletando cuentos cortos en 3 escenas y generando su animación 2D. Cada cuento terminado enciende una nueva esfera luminosa en un árbol de Navidad digital compartido; al hacer clic en cualquier esfera se revive el cuento con su escena animada.
- **Problema:** La fricción de inventar historias desde cero y el tiempo de pantalla pasivo dificultan crear tradiciones navideñas creativas en familia.
- **Propuesta diferencial:** Un agente autónomo accesible tanto desde la web como desde **ASI:One (Fetch.ai)**, potenciado con generación estructurada (**Nebius Token Factory**) y herramientas **MCP sin llave (Shelled AI)**, que persiste cada historia como un adorno interactivo real en **PostgreSQL**.
- **Regla clave del hackathon:** Publicar una `v1` funcional temprano para cumplir el gate **Feedback 2/2/1** (2 comentarios de builders + 1 actualización) antes del cierre (**20/12/2026 04:59 ART** / 19/12 23:59 PT).

## 02. Mapa de Sponsors y Premios

| Sponsor | ¿Aplica? | Rol en LuxPine / Motivo |
| :--- | :---: | :--- |
| **Fetch.ai** | **Sí (Obligatorio)** | **Reto principal.** Agente `uAgents` conectado a ASI:One + `MS_INGEST_KEY`. |
| **Nebius** | **Sí (Power-Up)** | Motor de cuentos y JSON estructurado vía Token Factory. |
| **Shelled AI** | **Sí (Power-Up)** | Herramientas externas vía **MCP sin llave** (`shelled.ai/merry-shipmas`). |
| **Lovable** | **Sí (Frontend)** | Construcción rápida de la web del pino interactivo y las escenas 2D. |
| **Alook** | **Sí (Entorno)** | Chat oficial del hackathon y puente con Codex App. |
| **Linq** | **No** | Es otro reto principal (iMessage/SMS); no se mezcla con Fetch.ai. |
| **Luxor** | **No** | Requiere tarjeta para créditos de sandbox y no suma al núcleo de LuxPine. |
| **OpenAI** | **No** | Créditos solo presenciales en San Francisco (solo usamos su SDK cliente para llamar a Nebius). |

## 03. Actores y flujo principal
- **Narrador / Familia (Web):** Entra al pino compartido, escribe una idea inicial (o elige un tema), pide sugerencias de giro o autocompletado al agente, guarda el cuento y ve encenderse su esfera en el árbol.
- **Usuario de ASI:One (Fetch.ai):** Encuentra y conversa con el agente `LuxPine` en ASI:One; el agente completa su historia, la guarda en PostgreSQL y le devuelve el link directo a su esfera en el árbol web.
- **Visitante (Solo lectura):** Explora el árbol compartido, hace clic en las esferas encendidas y reproduce los cuentos con sus escenas 2D animadas.

## 04. Alcance funcional y prioridades
P0 = obligatorio para la `v1` y demo base. P1 = solo cuando P0 esté desplegado y probado. Fuera de alcance = prohibido desarrollar en el hackathon.

| Prioridad | Funcionalidad y criterio mínimo |
| :--- | :--- |
| **P0** | Base de datos **PostgreSQL** real con tablas `stories` y `story_scenes` + seed inicial de 3 cuentos navideños para que el árbol no arranque vacío. |
| **P0** | Backend **FastAPI (Python)** con endpoints REST para listar esferas, ver detalle de un cuento, sugerir giro/autocompletar cuento y guardar cuento nuevo. |
| **P0** | Motor narrativo conectado a **Groq** con un cliente compatible con OpenAI y respaldo local. Devuelve JSON estructurado con título, 3 escenas cortas, temática, paleta y personaje. |
| **P0** | Agente **Fetch.ai (`uAgents`)** operativo con el snippet oficial de Merry Shipmas (`X-MS-Ingest-Key`) que procesa mensajes y crea cuentos en la misma base PostgreSQL. |
| **P0** | Frontend creado en **Lovable** (React + Tailwind) conectado a FastAPI: pino interactivo con esferas encendidas, modal de creación asistida y visor de cuento + escena 2D animada (SVG/Canvas/CSS). |
| **P0** | Despliegue público sin muro de contraseña (URL viva para `v1`) + README reproducible. |
| **P1** | Integración de **Shelled AI (Keyless MCP)** en el motor del agente como herramienta auxiliar con degradación elegante si no responde. |
| **P1** | Modo "Continuar por turnos" (el usuario escribe 1 frase, la IA sugiere 2 giros posibles y el usuario elige antes de cerrar). |
| **P1** | Narración por voz en el navegador (Web Speech API gratuita del navegador, sin costos de API). |

**Fuera de alcance:** Login/registro complejo con contraseñas, pagos reales, generación de video pesado, modelos locales en GPU, microservicios separados, Docker obligatorio, Kubernetes, Redis o Kafka.

**Guion de demo (60-90 segundos):**
1. Abrir la URL pública de LuxPine: se ve el pino con las esferas iniciales brillando.
2. Hacer clic en una esfera existente: se abre el cuento y su escena 2D animada (nieve cayendo, cabaña/reno, paleta nocturna).
3. Crear un cuento nuevo con una frase corta ("Un zorrito en Jujuy busca la estrella perdida"), presionar *Completar con LuxPine* → Nebius genera las 3 escenas + metadatos 2D → se guarda en PostgreSQL y se enciende una esfera nueva en el pino.
4. Mostrar el agente de Fetch.ai respondiendo en ASI:One (o log de `MS_INGEST_KEY`) y creando otra esfera que aparece al recargar el pino.

## 05. Stack tecnológico y responsabilidades

| Componente | Decisión para el MVP |
| :--- | :--- |
| Frontend | **Lovable** (React, TypeScript, Vite, Tailwind CSS). Renderiza el pino, el formulario y las escenas 2D animadas (SVG/CSS/Canvas). |
| Backend API | **Python 3.11+ + FastAPI + Uvicorn**. Concentra toda la lógica de negocio, validaciones y llamadas a IA. |
| Agente Fetch.ai | **Python (`uAgents`)**. Corre el agente autónomo conectado a Agentverse / ASI:One con el snippet `MS_INGEST_KEY`. |
| IA Generativa | **Nebius Token Factory** (vía librería oficial `openai` apuntando a `https://api.studio.nebius.com/v1/`). |
| Herramientas MCP | **Shelled AI** (Keyless MCPs en `shelled.ai/merry-shipmas`). |
| Persistencia | **PostgreSQL** (alojado gratis en Supabase o Neon, o local) + **SQLAlchemy 2.0** (o `psycopg`) en Python. |
| Despliegue | Frontend en **Lovable / Vercel**; Backend + Agente en **Render o Railway** (capa gratuita). |

**Regla de arquitectura:** Lovable jamás accede directamente a PostgreSQL ni guarda claves de Nebius o `MS_INGEST_KEY`. Toda escritura y llamada a IA pasa por FastAPI.

### Arquitectura de componentes
```text
   Usuario Web (Familia)              Usuario en ASI:One
            |                                 |
   Frontend (Lovable / React)         Agente Fetch.ai (uAgents)
            | REST / JSON                     | (incluye X-MS-Ingest-Key)
            +---------------+-----------------+
                            |
                  Backend FastAPI (Python)
                 /          |            \
        PostgreSQL     Nebius Token     Shelled AI
     (Supabase/Neon)     Factory       (Keyless MCP)
```

## 06. Repositorio y estructura de carpetas
Repositorio público único en el perfil personal de GitHub (`LuxPine`, licencia **MIT**).

```text
LuxPine/
├── frontend/                 # Código React generado/sincronizado desde Lovable
│   ├── src/
│   └── package.json
├── backend/                  # Monolito modular en Python
│   ├── app/
│   │   ├── main.py           # Servidor FastAPI, rutas REST y CORS
│   │   ├── config.py         # Carga de variables .env con pydantic-settings
│   │   ├── database.py       # Conexión SQLAlchemy a PostgreSQL
│   │   ├── models.py         # Tablas ORM: Story, StoryScene
│   │   ├── schemas.py        # DTOs Pydantic (request/response)
│   │   ├── story_engine.py   # Cliente Nebius Token Factory + fallback seguro
│   │   ├── shelled_mcp.py    # Integración con MCP sin llave de Shelled AI
│   │   └── seed.py           # Script idempotente para cargar 3 cuentos demo
│   ├── agent.py              # Agente Fetch.ai (uAgents) + snippet MS_INGEST_KEY
│   └── requirements.txt
├── SPEC.md                   # Esta especificación
├── AGENTS.md                 # Reglas cortas persistentes para Codex
├── .env.example              # Plantilla sin secretos
├── .gitignore                # Ignora .env, venv/, __pycache__/, node_modules/
└── README.md
```

## 07. Contrato de datos (PostgreSQL)
Usar `UUID` como clave primaria y `TIMESTAMPTZ` en UTC.

| Tabla | Columnas clave |
| :--- | :--- |
| `stories` | `id (UUID PK)`, `title (VARCHAR)`, `author_name (VARCHAR)`, `prompt_seed (TEXT)`, `source (VARCHAR: 'WEB' \| 'ASI_ONE')`, `language (VARCHAR)`, `audience (VARCHAR)`, `translations (JSONB)`, `ornament_color (VARCHAR)`, `tree_slot (INT)`, `theme (VARCHAR)`, `palette (VARCHAR[])`, `character (VARCHAR)`, `created_at (TIMESTAMPTZ)` |
| `story_scenes` | `id (UUID PK)`, `story_id (UUID FK -> stories.id ON DELETE CASCADE)`, `scene_order (INT: 1..3)`, `narrative_text (TEXT)`, `visual_cue (VARCHAR)`, `image_prompt (TEXT)`, `image_url (TEXT)` |

## 08. Contrato REST (`/api/v1`)
Puerto local del backend: `8000`. CORS configurado para el origen de Lovable y `http://localhost:5173`.

| Método y ruta | Descripción |
| :--- | :--- |
| `GET /api/v1/health` | Verifica estado del servidor y conexión a PostgreSQL (sin exponer secretos). |
| `GET /api/v1/stories` | Devuelve lista de esferas/cuentos para pintar el árbol (`id`, `title`, `author_name`, `ornament_color`, `tree_slot`, `source`). |
| `GET /api/v1/stories/{id}` | Devuelve el cuento completo con sus 3 escenas ordenadas y metadatos para la animación 2D. |
| `POST /api/v1/stories/suggest` | Recibe `{ "idea": "...", "mode": "twist" \| "complete" }`. Llama a Nebius y devuelve borrador estructurado sin guardar todavía. |
| `POST /api/v1/stories` | Guarda el cuento confirmado en PostgreSQL, asigna el siguiente `tree_slot` libre y devuelve el objeto creado (`201 Created`). |

## 09. Integración de Sponsors
1. **Fetch.ai (`backend/agent.py`):**
   - Implementar agente con `uagents` y protocolo de chat compatible con ASI:One.
   - Integrar el **snippet oficial de Merry Shipmas** que envía el header `X-MS-Ingest-Key` usando `os.getenv("MS_INGEST_KEY")` (nunca hardcodeado).
   - `[PENDIENTE: Pegar aquí el snippet copiado del panel de LuxPine]`
2. **Nebius Token Factory (`backend/app/story_engine.py`):**
   - Usar el cliente oficial `openai.OpenAI(base_url="https://api.studio.nebius.com/v1/", api_key=...)`.
   - Exigir JSON válido con `title`, `ornament_color`, `theme`, `palette`, `character` y un arreglo `scenes` de 3 objetos. Las historias nuevas guardan una temática de hasta 3 palabras y 28 caracteres.
   - Incluir un modo *fallback* claro si `NEBIUS_API_KEY` está vacía en desarrollo local, etiquetado explícitamente como modo demo.
3. **Shelled AI (`backend/app/shelled_mcp.py`):**
   - Conectar al menos un MCP sin llave disponible en `shelled.ai/merry-shipmas` para enriquecer las sugerencias del agente sin requerir saldo de créditos.

## 10. Reglas para Codex (`AGENTS.md`)
- Leer `SPEC.md` antes de crear o modificar archivos.
- Trabajar en cambios pequeños y verificables; ejecutar `pytest` o probar endpoints con `curl`/FastAPI `/docs` antes de dar una tarea por terminada.
- No afirmar que una prueba o despliegue pasó si no se ejecutó realmente.
- Nunca leer, imprimir ni commitear el archivo `.env` real ni claves privadas.
- No instalar herramientas globales ni cambiar el stack acordado sin aprobación explícita.

## 11. Variables de entorno y seguridad

| Variable | Ubicación | Uso |
| :--- | :--- | :--- |
| `DATABASE_URL` | Backend `.env` | Cadena de conexión PostgreSQL (`postgresql://...`) |
| `MS_INGEST_KEY` | Backend `.env` | Clave secreta de Merry Shipmas para el snippet de Fetch.ai |
| `NEBIUS_API_KEY` | Backend `.env` | Clave de Nebius Token Factory |
| `NEBIUS_MODEL` | Backend `.env` | Modelo elegido en Nebius (ej. `meta-llama/Meta-Llama-3.1-8B-Instruct`) |
| `AGENTVERSE_API_KEY` | Backend `.env` | Clave para registrar el agente en Agentverse (opcional en local) |
| `ALLOWED_ORIGINS` | Backend `.env` | URL de Lovable / Vercel y localhost para CORS |
| `VITE_API_URL` | Frontend | URL pública del backend FastAPI (nunca secretos) |

## 12. Pruebas de aceptación (Definición de Terminado)
- **Backend + DB:** `/api/v1/health` responde `200 OK` con PostgreSQL conectado; `seed.py` carga 3 cuentos sin duplicarlos al re-ejecutarse.
- **IA:** `POST /api/v1/stories/suggest` devuelve JSON válido con 3 escenas y metadatos visuales 2D.
- **Fetch.ai:** `agent.py` arranca sin errores, procesa un mensaje de prueba y dispara la telemetría con `X-MS-Ingest-Key`.
- **Frontend (Lovable):** Muestra el árbol, renderiza las esferas desde FastAPI, permite crear un cuento nuevo y reproduce la animación 2D al abrir cualquier esfera.
- **Entrega:** Link público vivo cargado en `app.merryshipmas.com` como `v1` para iniciar el feedback 2/2/1.
