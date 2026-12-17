# Añadir contenido a Xtasis

Para publicar cambios en todas las partidas, usa **Ajustes → Contenido del juego**. Las ediciones guardadas se aplican a través del catálogo compartido en Neon. Si tienes cambios de la versión anterior en este navegador, puedes importarlos al borrador y guardarlos ahí.

Los archivos de `src/features/game/content/` sirven para inicializar una base nueva. La migración conserva el catálogo de una base ya inicializada. Las reglas y los efectos de juego se implementan en `engine/` y `server/`.

## Verdades y retos

1. Abre `deck.js` y busca el comentario de nivel y tipo. Los niveles son **1 · Insinuación**, **2 · Seducción** y **3 · Xtasis**.
2. Agrega una pareja de ID numérico y texto al arreglo correspondiente. Usa un ID libre en el mazo completo y conserva los existentes.
3. Para mencionar a otro participante usa `{player1}`. Para una segunda persona usa `{player2}`.
4. Prueba el nivel y el tipo en las dos modalidades cuando el cambio afecte la extracción.

```js
// NIVEL 1 · INSINUACIÓN · VERDADES
[426, '¿Qué canción elegirías para describir a {player1}?'],
```

## Comodines y modos

| Cambiar | Archivo |
| --- | --- |
| Nombre, texto, símbolo o efecto declarado de un comodín | `abilities.js` |
| Preguntas de Quién es más probable y Yo nunca, misiones, pausas y caos | `modes.js` |
| Botella, Paranoia, Silla caliente, Impostor, reto colectivo, complementos y castigos | `special-modes.js` |
| Símbolos de jugador y compatibilidad de identificadores | `symbols.js` |
| Material de referencia del generador anterior | [`legacy-seeds.txt`](doc/archive/legacy-seeds.txt) |

Los efectos de los comodines se ejecutan en `server/apply-ability.js`, `engine/special-modes.js` y, cuando existe la variante local, en `screens/LocalGame.js`. Los parámetros de un efecto deben coincidir con su ficha y con las pantallas que lo presentan.

Las cartas del confesionario se agregan a una sala específica en tiempo de ejecución y se guardan con el estado de esa sala.
