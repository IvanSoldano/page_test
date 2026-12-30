# Notas Técnicas — PoC Editor `SceneTree` (Iteración 1)

## Objetivo
Permitir a colegas no técnicos editar la arquitectura del mapa **sin tocar JSON crudo ni coordenadas (`x, y, w, h`)**, usando una UX tipo **SceneTree / Inspector** inspirada en Godot/Unity.

## Qué se validó en esta iteración
* **Cero dependencias externas:** 100% HTML + CSS + JS vanilla, sin paso de build ni CDN.
* **Separación semántica vs. geometría:** El editor trabaja solo con `id`, `label`, `type`, `layer`, `parentId`, `description` y `edges`.
* **Auto-layout determinístico basado en el orden del árbol:** Los botones `↑ / ↓` del `SceneTree` mueven el orden real de los hermanos y la vista previa SVG se recalcula de forma predecible.
* **Integridad referencial:**
  * Renombrar el `id` de un nodo actualiza automáticamente `parentId`, `source` y `target`.
  * El dropdown de `parentId` oculta el propio nodo y sus descendientes (impide ciclos).
  * Validador en vivo en la barra superior (`✓ Válido` / `⚠ N avisos`).
* **Exportación dual:**
  * `solo árbol (sin coords)`: JSON semántico limpio para versionar en Git.
  * `con auto-layout (x,y,w,h)`: compatible directamente con `poc-svg`, `poc-konva`, `poc-leaflet` y `poc-cytoscape`.

## Limitaciones actuales (y próximos pasos)
* **Sin guardado directo a GitHub:** Funciona con borrador automático en `localStorage` + `Importar / Copiar / Descargar JSON`.
* **Memoria espacial vs. auto-layout:** Al agregar nodos nuevos en un sistema, el auto-layout puede desplazar contenedores vecinos. Un equilibrio posible es permitir fijar `bounds` opcionalmente solo en los `macro-system` raíz, o sumar una vista dinámica centrada en un sistema y sus vecinos directos (estilo DER de DBeaver).
* **Escenas por archivo (`manifest.json`):** Queda pendiente para una Iteración 2 si varios equipos editan sistemas distintos en paralelo.