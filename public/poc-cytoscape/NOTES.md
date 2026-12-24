# Notas Técnicas — PoC Cytoscape.js

## A. Complejidad de Código y Mantenibilidad

* **Código pegamento (*glue code*):** Relativamente bajo (~340 líneas en `app.js`, sin paso de build). Cytoscape trae de fábrica *compound nodes*, *pan/zoom*, `fit()`, selectores CSS-like y eventos de clic/zoom. La mayor parte del código propio corresponde a la barra lateral, el panel de detalle y la sincronización de capas.
* **Fragilidad del posicionamiento (`x, y`):**
  * Con el layout `preset`, las coordenadas de las tablas y jobs ETL están fijas en `data.json`. Si se agregan más tablas dentro de `db-erp` o `db-crm`, hay que ajustar manualmente sus `position` para que no se pisen ni estiren de más el contenedor padre.
  * Cytoscape ignora `bounds.w` y `bounds.h` en nodos compuestos (`system`, `database`) mientras tengan hijos visibles: el tamaño real del contenedor lo calcula dinámicamente a partir del *bounding box* de sus hijos + `padding`. Esto significa que `bounds` en `data.json` solo sirve como referencia inicial o para nodos sin hijos (`sys-ecom`).
  * Si se quisiera evitar coordenadas manuales en el futuro, habría que sumar un motor de layout externo compatible con grafos compuestos (como `cytoscape-fcose` o `cytoscape-elk`), lo que añade peso y cambia el mapa cada vez que se agrega un nodo.

## B. Bugs Típicos y Casos Borde (*Edge Cases*)

* **Z-index y capas (limitación importante):**
  * En Cytoscape, **ocultar un nodo padre (`display: none`) oculta automáticamente a todos sus descendientes**, sin importar su propia capa. Si el usuario apaga la capa `systems` dejando `db` encendida, las bases de datos y tablas hijas de `sys-erp`, `sys-crm` y `sys-dwh` desaparecen igual. Para evitar esto habría que hacer *reparenting* dinámico (sacar temporalmente los hijos del padre al ocultar `systems`), lo cual es frágil y complica el estado.
  * Cuando se apaga `db` y queda encendida `etl`, las aristas ETL que conectan tablas (`db-erp-orders` → `etl-cdc-erp`) quedan ocultas automáticamente por Cytoscape porque uno de sus extremos está oculto. No quedan líneas huérfanas, pero visualmente los nodos ETL (`Debezium CDC ERP`, `Airflow DAG CRM Nocturno`) quedan flotando sin mostrar de qué sistema extraen datos, a menos que se agreguen aristas resumidas a nivel sistema.
  * Las aristas entre un nodo padre y su propio hijo directo (como `sys-erp` → `sub-erp-billing`) se dibujan hacia el centro del contenedor padre, lo que puede verse extraño o quedar parcialmente tapado por el relleno del propio contenedor.
* **Contenedores (*bounding boxes*):**
  * Al apagar `db`, los contenedores `sys-erp` y `sys-crm` pasan de tener hijos visibles a quedar vacíos (o solo con `sub-erp-billing`), reduciendo su tamaño bruscamente hasta el `min-width`/`min-height` definido en el estilo. Ese salto visual puede desorientar levemente.
  * Las etiquetas de los contenedores (`text-valign: top`, `text-halign: left`) pueden superponerse con hijos si el `padding` y `text-margin-y` no están calibrados con cuidado.
* **Zoom y selección:**
  * `cy.animate({ fit: { eles: focusSet, padding: 70 } })` centra bien al hacer clic en la barra lateral, incluso tras redimensionar la ventana, aunque Cytoscape recalcula el viewport automáticamente solo si no se destruye el contenedor flex.

## C. Experiencia de Usuario (UX) en un Canvas 2D Inmenso

* **Desorientación:** La barra lateral buscable y el botón **Reset View** resuelven bien la navegación. El foco animado ayuda a mantener el contexto espacial de hacia dónde se movió la cámara.
* **Saturación visual (*hairball effect*):**
  * Con todas las capas encendidas y ~19 nodos / 17 aristas, el grafo ya muestra cruces de flechas y etiquetas cercanas entre `db-erp` → `etl-cdc-erp` → `sys-dwh`. Con 50+ tablas y 100+ aristas, `curve-style: bezier` sin ruteo ortogonal se volvería difícil de leer.
  * El nivel de detalle básico (ocultar etiquetas de tablas y aristas por debajo de 65% de zoom) alivia bastante el ruido visual al alejar la vista.
* **Interacción:** El paneo y zoom con rueda/trackpad son fluidos en Canvas HTML5 y no chocan con el scroll de la barra lateral (`<aside>`). Sin embargo, las descripciones largas no caben en los nodos y dependen por completo del panel de detalle inferior derecho.