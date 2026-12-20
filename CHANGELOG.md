# Changelog

Todos los cambios notables de **LuxPine** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/) y Conventional Commits.

## [Unreleased]

### Added

- Documentación bilingüe con el README en inglés como página principal y la versión original en [español](README.es.md). Ambas incluyen las capturas del pino y del lector.
- La estrella del pino abre un directorio bilingüe con búsqueda por título y temática, filtros por público y la opción de abrir una historia al azar.
- La ayuda inicial y el formulario de creación incluyen un enlace al agente de LuxPine en ASI:One.
- Introducción bilingüe y ayuda que se puede cerrar y volver a abrir. (#37)

### Changed

- Escenas más desarrolladas, con un objetivo de 50 a 75 palabras por escena y mayor continuidad de la premisa. El generador local incluye un respaldo bilingüe para historias de pesebre. (#37)
- Lector más liviano en pantallas táctiles, recuperación de la conexión al volver a la pestaña y mayor volumen de música en móvil. (#32, #34, #35)
- Portada JPEG optimizada y metadatos para compartir por WhatsApp. (#33)

### Fixed

- ASI:One conserva la temática indicada por el usuario. Cuando el generador elige la temática, evita agregar calificativos navideños redundantes. (#36)
- Comedia se distingue de Nostalgia con una esfera verde oliva en la vista previa. (#38)

## v2 — Experiencia bilingüe

### Added

- Interfaz ES/EN, traducción automática al abrir historias y caché en PostgreSQL. El lector indica el idioma original y muestra ilustraciones por escena con respaldo local. (`6995a30`, `719d98d`, `3849d5c`)
- Configuración de Groq mediante las variables `LLM_*`, con respaldo narrativo local. El agente detecta idioma, público y temática, y responde en ASI:One con las tres escenas y un enlace a la esfera. (`68e2c54`, `ea007cb`, `f0c0c43`, `1bc8799`)
- Isotipo del libro con destello, favicon SVG y PNG, portada Open Graph basada en el banner y metadatos para compartir. (`10cd523`, `029ab96`)
- Guía de instalación local, diagramas actualizados, enlaces públicos y capturas del despliegue. (`5f3bdee`)

### Fixed

- Reintentos y reconexión automática mientras despierta Render. La API actualiza el esquema durante el arranque y registra los errores de PostgreSQL. (`430d45c`, `886e6f7`)

## v1 — Primera versión desplegable

### Added

- Pino interactivo con esferas, lector de tres escenas y creación de historias desde la web. (`d76bf1a`)
- Configuración de producción para Vercel y Render, con healthchecks para la API y el agente. El frontend toma las historias exclusivamente de la API y usa `VITE_API_URL` para conectarse. (`be19efe`, `8b0831e`, `d516201`)

## MVP — Backend y agente

### Added
- Especificación técnica completa del MVP (`SPEC.md`) con arquitectura modular en Python, PostgreSQL, Fetch.ai, Nebius Token Factory, Shelled AI y Lovable.
- Reglas de desarrollo, nomenclatura de ramas y Conventional Commits para Codex (`AGENTS.md`).
- Configuración inicial del repositorio público bajo licencia MIT.
- Backend FastAPI con CORS y rutas para verificar PostgreSQL, listar adornos, consultar cuentos, generar borradores y guardar cuentos.
- Tablas PostgreSQL `stories` y `story_scenes`, asignación de posiciones del árbol y carga inicial idempotente de tres cuentos navideños.
- Motor narrativo de Nebius Token Factory con validación del resultado y modo demo cuando el proveedor no está disponible.
- Agente Fetch.ai con protocolo de chat de ASI:One y telemetría de Merry Shipmas. Los mensajes de chat generan y guardan cuentos mediante la API.
- Plantilla de variables de entorno sin valores y pasos para ejecutar la API, cargar el seed y arrancar el agente localmente.

### Changed
- El agente intenta registrar el Mailbox de Agentverse al arrancar, muestra la URL del Agent Inspector y apunta a `http://127.0.0.1:8000` por defecto. uAgents conserva una identidad local cuando no se configura una semilla.

### Verification
- API y seed verificados contra PostgreSQL local. La segunda ejecución del seed agregó cero cuentos.
- Validación en vivo reportada por el responsable del proyecto en la [Issue #6](https://github.com/benitezmauricio/LuxPine/issues/6): el agente respondió desde ASI:One a través de Agentverse, guardó el cuento en PostgreSQL y se confirmó la telemetría de Merry Shipmas.
- La prueba en vivo del MVP usó el generador local.
