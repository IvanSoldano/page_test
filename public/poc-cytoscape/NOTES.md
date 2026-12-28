# Notas Técnicas — PoC Cytoscape.js (Modelo Geográfico Multicapa)

## A. Complejidad de Código y Mantenibilidad

* **Adaptación al modelo "países fijos":** Para evitar que Cytoscape achicara o agrandara los sistemas al ocultar/atenuar capas, se **renunció a los nodos compuestos (`parent`) nativos**. Los territorios (`macro-system`, `system`, `subsystem`) se dibujan como nodos bloqueados (`grabbable: false`) con `width`/`height` fijos en `z-index: 1..3`, mientras que `frontend`, `backend` y `bbdd` flotan encima (`z-index: 20`).
* **Código pegamento:** ~390 líneas en `app.js`. El minimapa SVG sincronizado con `cy.extent()` y el control de opacidad por foco + ojo (`👁`) fueron directos gracias a las clases CSS-like de Cytoscape (`.dimmed`).

## B. Bugs Típicos y Casos Borde (*Edge Cases*)

* **Territorios no arrastrables vs. selección:** Al tener rectángulos grandes en el fondo (`macro-transaccional` de 920×800), hacer clic en cualquier espacio vacío dentro de un sistema selecciona el sistema en lugar de limpiar la selección. Es natural como "país", pero obliga a usar el botón `✕` del inspector o hacer clic fuera del mapa para deseleccionar.
* **Sin `parent` nativo:** Si en el futuro se quisiera arrastrar un sistema completo junto con todo lo que tiene adentro, habría que mover manualmente sus descendientes por código, porque ya no están vinculados como *compound nodes* en Cytoscape.
* **Transacciones entre capas:** Cuando una capa se oculta con el ojo (`👁`), Cytoscape oculta automáticamente las aristas conectadas a nodos ocultos (sin dejar líneas sueltas). Cuando todas están visibles y solo cambia el foco, atenuar aristas que no tocan la capa en foco (`opacity: 0.1`) mantiene limpio el grafo.

## C. Experiencia de Usuario (UX)

* **Memoria espacial:** Muy buena al fijar `bounds` por territorio; cambiar entre `Frontend`, `Backend` y `BBDD` ya no hace saltar las cajas.
* **Rendimiento y zoom:** El paneo/zoom en Canvas HTML5 es muy fluido. A bajo zoom (`< 65%`), ocultar etiquetas evita el ruido visual, aunque el minimapa en la esquina inferior izquierda ayuda a no perderse.