# Guía del repositorio

@AGENTS.md

## Comandos

- `bun run dev` inicia el sitio de desarrollo.
- `bun run lint` revisa la aplicación actual y sus scripts.
- `bun run build` genera la aplicación de producción.
- `bun run start` inicia el servidor de producción.

## Puntos de entrada

- `src/app/` contiene rutas, endpoints y estilos.
- `src/features/game/content/` contiene el catálogo editable.
- `src/features/game/engine/` contiene las reglas de juego.
- `src/features/game/server/` contiene el estado de sala y sus operaciones.
- `src/features/game/screens/` y `components/` presentan el juego.
- `src/shared/` contiene infraestructura de interfaz y navegador.

El estado de las salas vive en la memoria de una instancia Node. Se sincroniza por SSE, con sondeo HTTP de respaldo. Las salas activas se pierden al reiniciar el proceso.

Consulta [README.md](README.md), [la guía de contenido](AÑADIR_CONTENIDO.md) y [el manual técnico](doc/XTASIS-Manual-Tecnico.pdf) para los flujos, contratos y pruebas. El material del generador anterior está en `doc/archive/`.
