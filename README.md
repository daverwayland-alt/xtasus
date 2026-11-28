# Xtasis

Juego privado de verdad o reto para mayores de 18 años. Permite jugar en una sola pantalla o en una sala compartida por enlace o código.

## Desarrollo local

```sh
npm install
npm run dev
```

Abre [localhost:3000](http://localhost:3000/). Para probar una sala en línea, crea una desde una sesión de navegador y entra con el código desde otra.

## Editar el contenido desde el juego

En **Ajustes → Contenido del juego** puedes elegir un nivel o un minijuego, buscar entradas y modificar sus textos. Puedes desactivar y restaurar entradas originales y agregar tus propias cartas o consignas en las secciones que lo admiten. Pulsa **Guardar contenido** para aplicar el borrador.

Los cambios del dispositivo se usan en pantalla compartida y como punto de partida para nuevas salas. En una sala, el anfitrión puede ajustar ese catálogo para las próximas jugadas. Los comodines conservan sus efectos y los que ya se repartieron se conservan en el inventario.

## Organización

| Ruta | Contenido |
| --- | --- |
| `src/features/game/content/` | Mazo por nivel, comodines, preguntas de minijuegos, eventos y símbolos |
| `src/features/game/engine/` | Selección de cartas, vidas, rachas, recompensas y reglas de los modos |
| `src/features/game/server/` | Almacén de salas y efectos de comodines en línea |
| `src/features/game/client/` | Identidad local y sincronización por SSE |
| `src/features/game/screens/` | Pantalla compartida, vestíbulo y partida sincronizada |
| `src/features/game/components/` | Mesa, paneles, participantes, minijuegos, diálogos y resumen |
| `src/shared/` | Controles y utilidades del navegador compartidos |
| `src/app/` | Rutas de Next.js, endpoints, portada y estilos |

Consulta la [guía para añadir contenido](AÑADIR_CONTENIDO.md) y el [manual técnico ilustrado en PDF](doc/XTASIS-Manual-Tecnico.pdf). El [original editable del manual](doc/manual/index.html) incluye el diseño de impresión A4.

## Verificación y operación

```sh
npm run lint -- src scripts
npm run build
npm run start
```

`scripts/verify-night.cjs`, `scripts/verify-desktop.cjs` y `scripts/verify-content.cjs` comprueban los recorridos en Chrome, incluido el editor y su sincronización. Ejecuta los scripts con el sitio en el puerto 3000 y Playwright disponible, o pasa la ruta al paquete de Playwright como primer argumento.

Las salas se guardan en la memoria del proceso Node y se sincronizan mediante Server-Sent Events, con sondeo HTTP de respaldo. El despliegue actual presupone una sola instancia. Reiniciar el proceso elimina las salas activas.
