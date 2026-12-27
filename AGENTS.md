# AGENTS.md - Reglas de trabajo para LuxPine

## Contexto y Arquitectura
- Leer `SPEC.md` antes de crear, modificar o eliminar archivos.
- Mantener la arquitectura monolítica modular en `backend/` (Python + FastAPI + uAgents + PostgreSQL) y `frontend/` (React, TypeScript, Vite y Tailwind CSS).
- El frontend nunca accede directo a PostgreSQL ni guarda secretos; toda escritura e integración de IA pasa por FastAPI.

## Git, Ramas y Conventional Commits
- Nunca crear ni nombrar ramas con el prefijo `codex/` (prohibido `codex/...`).
- Usar convenciones estándar de desarrollador según el tipo de tarea: `feat/<descripcion>`, `fix/<descripcion>`, `refactor/<descripcion>`, `chore/<descripcion>` o `docs/<descripcion>` (por ejemplo: `feat/backend-setup`, `feat/fetch-agent`, `fix/cors-origins`).
- Escribir la descripción de cada rama nueva en inglés, en minúsculas y con guiones entre palabras. Por ejemplo, `feat/user-experience` o `fix/story-creation`.
- Todos los mensajes de commit deben seguir **Conventional Commits**:
  - `feat: <descripción corta>` — nuevas funcionalidades o endpoints (ej. `feat: add story suggestion endpoint with nebius`).
  - `fix: <descripción corta>` — corrección de errores o bugs (ej. `fix: handle empty nebius response fallback`).
  - `refactor: <descripción corta>` — mejoras internas de código sin cambiar comportamiento (ej. `refactor: extract database session dependency`).
  - `docs: <descripción corta>` — cambios en documentación, `SPEC.md`, `AGENTS.md` o `README.md` (ej. `docs: update api contract in spec`).
  - `chore: <descripción corta>` — tareas de mantenimiento, dependencias o `.gitignore` (ej. `chore: add python requirements`).
- Mantener `main` siempre estable y ejecutable; no hacer `force push` ni `push` remoto sin autorización explícita.

## Copias de trabajo y pruebas
- Si hace falta una copia aislada para probar cambios, crearla como carpeta hermana del repositorio, directamente dentro de su carpeta padre. Por ejemplo, `../LuxPine-pruebas` desde la raíz del repositorio.
- No crear copias del repositorio fuera de esa carpeta padre.
- Si falta permiso de escritura en la carpeta padre, pedir acceso antes de crear la copia.

## Seguridad y Secretos
- Nunca leer, imprimir, loguear ni commitear `.env`, `MS_INGEST_KEY`, `NEBIUS_API_KEY`, `AGENTVERSE_API_KEY` ni `DATABASE_URL`.
- Mantener `.env.example` actualizado solo con nombres de variables sin valores reales.

## Ejecución y Verificación
- Hacer cambios pequeños, incrementales y verificables.
- Probar cada endpoint, script o migración antes de dar una tarea por terminada y reportar los resultados reales sin asumir que algo funcionó.
