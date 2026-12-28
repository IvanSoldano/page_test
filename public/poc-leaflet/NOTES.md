# Notas Técnicas — PoC Leaflet `CRS.Simple`

## A. Complejidad de Código y Mantenibilidad

* **Encaje natural con el modelo geográfico:** En Leaflet `CRS.Simple`, el concepto de "países fijos + capas encima + capa de tránsito" es nativo (`L.rectangle` en `pane-base`, `L.layerGroup` para `frontend`/`backend`/`bbdd`, y `pane-tx` para transacciones). No hubo que hacer *hacks* ni renunciar a nada.
* **Código pegamento:** ~370 líneas en `app.js` sin build. La única adaptación obligatoria es invertir el eje Y (`lat = -y, lng = x`) porque en mapas geográficos `lat` crece hacia el norte.
* **Estilos con DOM (`L.divIcon`):** Usar `divIcon` para los componentes internos permite aplicar CSS puro para `opacity` (atenuación `.dimmed`), resaltado (`.highlighted`), formas por tipo y *level-of-detail* al hacer zoom out (`.zoomed-out`).

## B. Bugs Típicos y Casos Borde (*Edge Cases*)

* **Flechas direccionales en `L.polyline`:** Leaflet no trae puntas de flecha nativas en `L.polyline`. En este PoC se resolvió con una etiqueta en el punto medio (`label →`), lo cual funciona para leer dirección, pero si hay muchas líneas superpuestas o muy cortas, las etiquetas centrales pueden pisarse o no indicar claramente el sentido sin un plugin como `leaflet-polylinedecorator`.
* **Zoom discreto (`zoomSnap: 0.25`):** Aunque `zoomSnap: 0.25` suaviza el zoom respecto al valor por defecto (`1`), el zoom de Leaflet se siente ligeramente más escalonado que el zoom continuo de Cytoscape o SVG.
* **Recálculo al volver a agregar un `LayerGroup`:** Al apagar y volver a encender una capa con el ojo (`👁`), Leaflet recrea los elementos DOM del `divIcon`, por lo que hay que re-aplicar `.dimmed` / `.highlighted` después de `map.addLayer()` (ya contemplado en `applyVisualState()`).

## C. Experiencia de Usuario (UX)

* **Navegación y `flyTo`:** `map.flyToBounds` y `map.flyTo` se sienten exactamente como explorar un mapa geográfico real.
* **Tooltips e Inspector:** Los tooltips nativos de Leaflet (`bindTooltip`) y los saltos entre capas desde el inspector funcionan con cero fricción.
* **Escalabilidad:** Con decenas de nodos HTML (`divIcon`), Leaflet sigue siendo rápido, pero si el mapa creciera a cientos de nodos simultáneos y cientos de flechas SVG, el DOM podría volverse más pesado que el Canvas de Cytoscape.

## D. Hallazgos en Prueba Real

* **Carga y renderizado:** Se percibe cierta lentitud/pesadez al renderizar las áreas/cuadrículas iniciales.
* **Comportamiento errático de la rueda del mouse (zoom):** Al girar la rueda repetidamente en la misma dirección, en ocasiones Leaflet interpreta el gesto de forma invertida (aleja cuando antes acercaba), probablemente por el *debounce*/acumulación interna de eventos wheel junto con zoomSnap: 0.25.
