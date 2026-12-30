# Notas Técnicas — PoC Cartas (`HTML/CSS + @panzoom/panzoom + SVG overlay`)

## A. Complejidad de Código y Mantenibilidad

* **Componente compartido reutilizable:** Toda la lógica de layout y render de cartas vive en dos archivos pequeños sin build:
  * [`public/shared/cards.css`](../shared/cards.css)
  * [`public/shared/cards-renderer.js`](../shared/cards-renderer.js)
* Tanto el visor standalone (`poc-cards/`) como la vista previa de `poc-editor/` consumen exactamente el mismo componente `window.CardsRenderer`. Un cambio visual en la carta se aplica automáticamente en ambos lugares.

## B. Cómo funciona la metáfora de "carta" (sin animación de giro)

* **Carátula (frente):** Muestra título, **responsable (`owner`)**, **canal (`contact`)**, **descripción completa** con *word-wrap* HTML nativo y contadores (`FE`, `BE`, `BBDD`).
* **Interior (dorso):** Al hacer clic en `↻ Interior` (o en el botón global `Todas: Interior`), cambia en seco a la vista de componentes internos con foco/opacidad por capa y `👁`.
* **Flechas inteligentes (`<svg>` overlay):** Cuando una carta está en **Carátula**, las flechas hacia sus componentes internos se **anclan automáticamente al borde/centro de la carta** y se deduplican, para que nunca queden líneas huérfanas.

## C. Experiencia de Usuario (UX) y Trade-offs

* **Nitidez y tipografía:** Excelente. Al ser HTML/CSS real, las descripciones largas, el *word-wrap*, los badges y los botones funcionan de forma nativa sin hacks de SVG o Canvas.
* **Zoom y paneo:** `@panzoom/panzoom` (~5 KB) es fluido, sin cuadrículas ni inversiones de dirección de la rueda.
* **Trade-off honesto:** Si en el futuro el mapa tuviera 500+ nodos HTML simultáneos, Canvas (`Konva.js`) sería más liviano. Para decenas de sistemas/componentes con foco en legibilidad y cartas de responsabilidad, este enfoque es el más cómodo hasta ahora.