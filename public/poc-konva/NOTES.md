# Notas Técnicas — PoC Konva.js

## A. Complejidad de Código y Mantenibilidad

* **Capas de primer nivel (`Konva.Layer`):** Es la librería cuyo modelo de capas se parece más al requerimiento (`base`, `tx`, `frontend`, `backend`, `bbdd`). `layer.visible(...)` y `layer.opacity(...)` actúan sobre toda la capa sin recorrer nodos uno por uno.
* **Flechas y animaciones nativas:** `Konva.Arrow` con `tension` resuelve curvas con punta de flecha sin plugins, y `stage.to(...)` da animaciones de cámara suaves (`flyTo`) de fábrica (algo que faltaba en `svg-pan-zoom`).
* **Código pegamento:** ~440 líneas en `app.js` sin build. Al ser Canvas 2D, todo estilo/texto/hover se define por JS en lugar de CSS.

## B. Bugs Típicos y Casos Borde (*Edge Cases*)

* **Nitidez vs. Canvas:** En pantallas HiDPI (Retina), Konva escala automáticamente con `devicePixelRatio`, por lo que se ve nítido en zoom normal, aunque al hacer zoom extremo los textos rasterizados por canvas pueden verse ligeramente menos precisos que SVG.
* **Selección y accesibilidad:** No hay DOM por nodo (ni selección de texto ni navegación por teclado Tab nativa dentro del mapa). El tooltip e inspector se mantienen en HTML encima del canvas.
* **Múltiples `<canvas>` en el DOM:** Cada `Konva.Layer` crea su propio elemento `<canvas>`. Con 5 capas está perfecto; si hubiera 50 capas simultáneas se recomienda agrupar con `Konva.Group`.

## C. Experiencia de Usuario (UX)

* **Zoom con rueda del mouse:** Implementado manualmente centrado en el puntero (`stage.on('wheel', ...)`). Es instantáneo, suave y sin la inversión de dirección vista en Leaflet.
* **Velocidad de carga y paneo:** Carga instantánea (sin cuadrículas/tiles) y escalado sobresaliente si el mapa crece a cientos o miles de nodos.
* **Balance general:** Muy buena combinación entre **rendimiento (Canvas)**, **capas nativas**, **flechas curvas** y **transiciones suaves de cámara**.