# Xtasis

Juego privado de verdad o reto para mayores de 18 años. Permite jugar en una sola pantalla o en una sala compartida por enlace o código.

## Desarrollo local

```sh
npm install
npm run db:migrate
npm run dev
```

Abre [localhost:3000](http://localhost:3000/). Para probar una sala en línea, crea una desde una sesión de navegador y entra con el código desde otra.

Usa Node.js 24 y la configuración de la rama de Neon que corresponda a tu entorno. `neon deploy --env .env.local` aplica `neon.ts` y carga las variables de los servicios. Antes de desplegar la función, define las variables locales `NEON_AUTH_COOKIE_SECRET` y `XTASIS_BACKUP_SECRET` con secretos aleatorios independientes. En el alojamiento web, configura las variables de `render.yaml` con los mismos valores del entorno de destino. Vercel omite el despliegue automático si faltan esas variables. Usa una rama de pruebas para desarrollar y verificar cambios en el catálogo.

## Editar el contenido desde el juego

En **Ajustes → Contenido del juego** puedes elegir un nivel o un minijuego, buscar entradas y modificar sus textos. Puedes desactivar y restaurar entradas originales y agregar tus propias cartas o consignas en las secciones que lo admiten. Pulsa **Guardar contenido** para aplicar el borrador.

Inicia sesión con Neon Auth para guardar cambios. El catálogo compartido se aplica a las próximas jugadas en pantalla compartida y en salas nuevas y activas. Desde una sala, el anfitrión tiene acceso al editor. Los comodines repartidos y las cartas que ya están en la mesa conservan su texto y efectos.

Si este navegador tenía un catálogo guardado, **Importar cambios de este dispositivo** lo incorpora al borrador común para que puedas revisarlo y guardarlo. **Exportar catálogo guardado** crea una copia JSON de la revisión actual en el bucket privado de Neon y la descarga.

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

`scripts/verify-night.cjs`, `scripts/verify-desktop.cjs` y `scripts/verify-content.cjs` comprueban los recorridos en Chrome. Ejecuta los scripts con el sitio en el puerto 3000 y Playwright disponible, o pasa la ruta al paquete de Playwright como primer argumento. La prueba del editor usa `XTASIS_QA_EMAIL` y `XTASIS_QA_PASSWORD` de una cuenta de prueba y retira las entradas que agregó. `scripts/verify-basta.mjs` verifica el flujo de Basta mediante la API.

Postgres guarda el catálogo y el estado de las salas, incluidas las de Basta. Las salas expiran después de seis horas de inactividad. Neon Realtime avisa al servidor de los cambios y la app los recibe mediante Server-Sent Events, con sondeo de respaldo.

Para importar salas activas del almacén anterior, configura `KV_REST_API_URL` y `KV_REST_API_TOKEN` (o sus equivalentes `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`) y ejecuta `npm run db:migrate -- --import-redis` al cambiar el tráfico a Neon.
