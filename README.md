# PoC: Mapa de Sistemas Multicapa

> **Nota / Disclaimer:** Este proyecto (código de los PoCs, datos ficticios en `public/data.json` y notas técnicas) fue generado con asistencia de IA como prueba de concepto comparativa.

Pruebas de concepto 100% estáticas (desplegadas en GitHub Pages desde `public/`) para evaluar distintas librerías de visualización y un editor semántico sobre un mismo modelo geográfico multicapa:
* **Territorios base fijos (Bertalanffy):** Macro-sistemas (`Sistema Transaccional`, `Sistema Estadístico`), sistemas y subsistemas con posición y tamaño constantes.
* **3 capas principales:** `frontend`, `backend`, `bbdd` con foco (atenuación de las demás) y visibilidad independiente (`👁`, persistida aunque cambies el foco).
* **Capa combinacional:** `Transacciones / Conexiones` superpuesta sobre el mapa.

## Estructura

* [`public/data.json`](./public/data.json): Fuente de datos única compartida entre los PoCs actuales.
* [`public/poc-editor/`](./public/poc-editor/index.html): PoC de **Editor SceneTree** (estilo Godot/Unity, sin coordenadas manuales, con auto-layout SVG determinístico) ([notas técnicas](./public/poc-editor/NOTES.md)).
* [`public/poc-konva/`](./public/poc-konva/index.html): PoC con **Konva.js** (Canvas 2D con `Konva.Layer` nativas) ([notas técnicas](./public/poc-konva/NOTES.md)).
* [`public/poc-svg/`](./public/poc-svg/index.html): PoC con **SVG + `svg-pan-zoom`** ([notas técnicas](./public/poc-svg/NOTES.md)).
* [`public/poc-leaflet/`](./public/poc-leaflet/index.html): PoC con **Leaflet `CRS.Simple`** ([notas técnicas](./public/poc-leaflet/NOTES.md)).
* [`public/poc-cytoscape/`](./public/poc-cytoscape/index.html): PoC con **Cytoscape.js** adaptado a territorios fijos ([notas técnicas](./public/poc-cytoscape/NOTES.md)).
* [`public/poc-cytoscape-legacy/`](./public/poc-cytoscape-legacy/index.html): Referencia histórica de Cytoscape con *compound nodes* y esquema anterior (`data-legacy.json`).

## Prueba local

Por restricciones CORS del navegador sobre `file://`, `fetch('../data.json')` requiere servir la carpeta `public/` por HTTP:

```powershell
python -m http.server 8765 --directory public
```

Luego abrir `http://localhost:8765/`.