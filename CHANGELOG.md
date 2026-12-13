# Changelog

Todos los cambios notables de **LuxPine** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/) y Conventional Commits.

## [Unreleased]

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
- La prueba en vivo usó el modo fallback. Sigue pendiente verificar la generación con el servicio de Nebius Token Factory.
