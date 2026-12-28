# Notas Técnicas — PoC SVG + `svg-pan-zoom`

## A. Complejidad de Código y Mantenibilidad

* **Encaje más limpio hasta ahora:** Con SVG puro, cada capa (`layer-base`, `layer-tx`, `layer-frontend`, `layer-backend`, `layer-bbdd`) es un `<g>` nativo. Los estilos, transiciones de opacidad (`.dimmed`), resaltados y *level-of-detail* (`.zoomed-out`) se manejan 100% con CSS estándar.
* **Flechas direccionales reales:** `<marker id="arrow-tx">` en `<defs>` resuelve las puntas de flecha de forma nativa, sin plugins ni hacks de etiquetas `→` como en Leaflet.
* **Código pegamento:** ~395 líneas en `app.js` sin build. No requiere invertir el eje Y (usa coordenadas de pantalla `x, y` directas).

## B. Bugs Típicos y Casos Borde (*Edge Cases*)

* **Cálculo de cámara (`pan`/`zoom`):** `svg-pan-zoom` no trae un método nativo tipo `flyTo(bounds)` o animación suave de cámara como Leaflet o Cytoscape. Para centrar un nodo desde la barra lateral hay que calcular `x = width / 2 - wx * realZoom` manualmente y el salto es instantáneo (agregar animación requiere un `requestAnimationFrame` propio).
* **Recorte de puntas de flecha:** Se acorta manualmente el punto final de cada curva cuadrática (`pad = 26`) para que la punta de flecha no quede escondida debajo del nodo destino; si los nodos tuvieran anchos muy variables, ese padding debería calcularse según la intersección con cada rectángulo.
* **Orden Z en SVG:** En SVG no existe `z-index`: el orden de pintado depende estrictamente del orden de los elementos en el DOM (`layer-base` → `layer-tx` → `layer-frontend` → `layer-backend` → `layer-bbdd`). Funciona perfecto para este modelo.

## C. Experiencia de Usuario (UX)

* **Velocidad y nitidez:** Renderizado instantáneo (sin cuadrículas/tiles como Leaflet) y bordes/textos perfectamente nítidos en cualquier nivel de zoom.
* **Rueda del mouse (zoom):** El zoom continuo de `svg-pan-zoom` es predecible y fluido; no presenta la inversión de dirección observada en Leaflet.
* **Escalabilidad:** Ideal para decenas o pocos cientos de nodos y aristas vectoriales. Si el mapa creciera a miles de elementos simultáneos con filtros complejos, un renderer Canvas (como Cytoscape o PixiJS) sería más liviano.