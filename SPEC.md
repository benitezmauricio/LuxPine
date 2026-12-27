# LuxPine | Especificación de referencia para Codex

Convertí una idea en una historia navideña de tres escenas y colgala como una esfera luminosa en un pino compartido.

Merry Shipmas Hackathon · Online (San Salvador de Jujuy, AR) · 12–20 de diciembre de 2026

## 01. Alcance de la entrega

- **Web.** El visitante puede explorar el árbol sin registrarse, filtrar por público, buscar historias por título o temática desde la estrella y abrir el lector. El pino muestra hasta 14 esferas por página con títulos visibles. La estrella también permite elegir una historia al azar. Si una categoría está vacía, la interfaz muestra «Próximamente».
- **Creación.** La web pide una idea, público y temática, con un título opcional. Al enviar el formulario, la web solicita un borrador a FastAPI y guarda la historia en una segunda llamada. Conserva el título que ingresó el usuario y la temática elegida. El agente de ASI:One recibe ideas en español o inglés, pregunta por el público si falta y devuelve las tres escenas con un enlace directo a la esfera. Los mensajes de ayuda y los vacíos se atienden sin generar historias.
- **Lectura.** La interfaz ofrece español e inglés, detecta el idioma del navegador y recuerda la elección. El lector indica el idioma original y traduce bajo demanda si hay un proveedor configurado. PostgreSQL guarda las traducciones disponibles y la API devuelve los títulos ya traducidos para el árbol.
- **Ilustraciones y audio.** El lector usa tres paneles de la ilustración incluida en el frontend. Si una escena tiene una imagen remota disponible, la muestra en su lugar. La música ambiente se reproduce desde el navegador.
- **Despliegue.** La entrega se desplegó con la web en Vercel, dos servicios en Render para la API y el agente, y PostgreSQL en Neon.

La [demo publicada](https://www.youtube.com/watch?v=JlwtatOWNhM) muestra el árbol, la búsqueda de la estrella, las tres escenas, el formulario de creación y el enlace a ASI:One. El [changelog](CHANGELOG.md) conserva la historia de la entrega y las [issues abiertas](https://github.com/benitezmauricio/LuxPine/issues) registran el trabajo pendiente.

## 02. Arquitectura y responsabilidades

| Componente | Implementación |
| --- | --- |
| Frontend | React, TypeScript, Vite y Tailwind CSS en [frontend/](frontend/). Consume FastAPI mediante HTTP y JSON. |
| API | Python, FastAPI y Uvicorn en [backend/app/](backend/app/). Valida, genera y guarda las historias. |
| Agente | Fetch.ai uAgents y Agentverse Mailbox en [backend/agent.py](backend/agent.py). Usa el Chat Protocol para ASI:One y la misma API que la web. |
| Motor narrativo | Groq mediante un cliente compatible con OpenAI. El generador local cubre la creación de historias cuando falta configuración o falla el proveedor. Las traducciones nuevas requieren un proveedor. |
| Persistencia | PostgreSQL con SQLAlchemy y Psycopg. Neon aloja la base del despliegue. En desarrollo se puede usar una instancia local independiente. |
| Telemetría | Con la credencial de ingesta configurada, el agente registra la interacción con Merry Shipmas usando un identificador derivado con HMAC. |

~~~mermaid
flowchart LR
    Web["Visita web"] --> Frontend["React y Vite · Vercel"]
    Frontend --> API["FastAPI · Render"]
    Chat["ASI:One"] <--> Mailbox["Agentverse Mailbox"]
    Mailbox <--> Agent["Agente Fetch.ai · Render"]
    Agent --> API
    API --> DB[("PostgreSQL · Neon")]
    API --> Groq["Groq"]
    Agent --> Telemetry["Telemetría de Merry Shipmas"]
~~~

El frontend accede a las historias por FastAPI. Las credenciales de PostgreSQL y de los proveedores se configuran en el backend. La web reintenta la carga de historias mientras Render arranca y vuelve a verificar la conexión cuando se recupera la red o se regresa a la pestaña.

## 03. Repositorio

| Ruta | Responsabilidad |
| --- | --- |
| [frontend/src/](frontend/src/) | Escena, directorio de la estrella, lector, formulario, idioma y cliente de la API. |
| [backend/app/main.py](backend/app/main.py) | Endpoints REST, CORS, healthcheck y arranque del esquema. |
| [backend/app/schemas.py](backend/app/schemas.py) y [models.py](backend/app/models.py) | Contratos de la API y modelos de PostgreSQL. |
| [backend/app/story_engine.py](backend/app/story_engine.py) y [image_engine.py](backend/app/image_engine.py) | Generación y traducción de historias e integración opcional con un proveedor de imágenes. |
| [backend/app/migrate.py](backend/app/migrate.py) y [seed.py](backend/app/seed.py) | Inicialización idempotente del esquema y carga opcional de tres historias de ejemplo. |
| [backend/agent.py](backend/agent.py) y [backend/tests/](backend/tests/) | Agente de ASI:One y pruebas automatizadas del backend. |
| [README.md](README.md) y [README.es.md](README.es.md) | Uso, instalación local, diagramas de datos y despliegue. |

## 04. Contrato de datos

| Tabla | Campos y restricciones |
| --- | --- |
| `stories` | `id` UUID, `title`, `author_name`, `prompt_seed`, `source` (`WEB` o `ASI_ONE`), `language` (`es` o `en`), `audience` (`kids` o `adults`), `translations` JSONB, `ornament_color`, `tree_slot` positivo y único, `theme`, `palette`, `character` y `created_at` con zona horaria. |
| `story_scenes` | `id` UUID, `story_id` con borrado en cascada, `scene_order` de 1 a 3 y único por historia, `narrative_text`, `visual_cue`, `image_prompt` e `image_url`. |

La API exige tres escenas por historia. La temática se normaliza a un máximo de tres palabras y 28 caracteres. La API asigna la primera posición libre del árbol dentro de la transacción de creación. Las traducciones se guardan por idioma y las ilustraciones remotas se referencian por URL.

La inicialización del esquema crea las tablas si faltan, agrega columnas introducidas después del MVP, retira `weather` y `mood` de esquemas anteriores y completa los valores de público nulos con `kids`. El seed se ejecuta por separado y conserva las filas que ya existen.

## 05. Contrato REST

La API local corre en el puerto `8000` por defecto. CORS permite `http://localhost:5173` y los orígenes adicionales establecidos en `ALLOWED_ORIGINS`.

| Método y ruta | Comportamiento |
| --- | --- |
| `GET /api/v1/health` | Comprueba que PostgreSQL permita consultar las tablas de historias y escenas. Devuelve `503` cuando no están disponibles. |
| `GET /api/v1/stories` | Lista las esferas ordenadas por `tree_slot`, con público y títulos traducidos ya guardados. |
| `GET /api/v1/stories/{story_id}` | Devuelve el relato con sus tres escenas, idioma original, traducciones disponibles y metadatos visuales. |
| `POST /api/v1/stories/suggest` | Acepta `idea` de hasta 1200 caracteres y `mode` (`twist` o `complete`), con idioma, público, tono y sugerencias opcionales de título o temática. Devuelve un borrador y el modo de generación. |
| `POST /api/v1/stories` | Valida y guarda la historia con sus tres escenas. Devuelve `201 Created`. |
| `POST /api/v1/stories/{story_id}/translations` | Acepta `language` (`es` o `en`). Devuelve el original cuando coincide el idioma, reutiliza una traducción guardada o genera y guarda una nueva. |

## 06. Configuración y operación

- **API.** `DATABASE_URL` define la base de PostgreSQL. `LLM_API_KEY`, `LLM_BASE_URL` y `LLM_MODEL` configuran Groq. `IMAGE_PROVIDER`, `IMAGE_BASE_URL`, `IMAGE_MODEL` e `IMAGE_API_KEY` configuran el adaptador opcional de imágenes.
- **Agente.** `AGENTVERSE_API_KEY` permite registrar el Mailbox. `LUXPINE_AGENT_SEED` conserva una dirección estable. `LUXPINE_API_URL` apunta a FastAPI y `LUXPINE_PUBLIC_URL` construye el enlace al cuento. `MS_INGEST_KEY` habilita la telemetría. El agente en Render usa `PORT` para su healthcheck HTTP.
- **Frontend.** `VITE_API_URL` apunta a FastAPI. `VITE_ASI_ONE_URL` permite personalizar el enlace a ASI:One. Para desarrollo y despliegue, seguí el [README en español](README.es.md).

## 07. Verificación

- **Frontend:** `npm --prefix frontend run build` valida TypeScript y genera el build de Vite. En una prueba manual, comprobar que el árbol carga, que la estrella filtra y que cada esfera abre la historia correspondiente.
- **Backend:** `python -m unittest discover -s backend/tests` verifica generación, normalización de relatos, agente y arranque del esquema con dependencias simuladas. Para una prueba de integración, usar una base PostgreSQL local y verificar el healthcheck y el listado.
- **ASI:One:** verificar que el agente responde en el idioma del usuario y devuelve las tres escenas y el enlace directo. Comprobar la telemetría solo en un entorno con la configuración del hackathon.
- **Cambios y pruebas:** seguir las reglas de [AGENTS.md](AGENTS.md) y registrar los cambios publicados en [CHANGELOG.md](CHANGELOG.md).
