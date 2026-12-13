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

### Verification
- API y seed verificados contra PostgreSQL local. La segunda ejecución del seed agregó cero cuentos.
- Protocolo de chat, telemetría y respuesta de Nebius verificados con servicios simulados. Pendiente validar el flujo real en ASI:One y Nebius.
