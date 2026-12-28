# PoC: Mapa de Sistemas Multicapa

> **Nota / Disclaimer:** Este proyecto (código de los PoCs, datos ficticios en `public/data.json` y notas técnicas) fue generado con asistencia de IA como prueba de concepto comparativa.

Pruebas de concepto 100% estáticas (desplegadas en GitHub Pages desde `public/`) para evaluar distintas librerías de visualización sobre un mismo modelo geográfico multicapa:
* **Territorios base fijos (Bertalanffy):** Macro-sistemas (`Sistema Transaccional`, `Sistema Estadístico`), sistemas y subsistemas con posición y tamaño constantes.
* **3 capas principales:** `frontend`, `backend`, `bbdd` con foco (atenuación de las demás) y visibilidad independiente (`👁`).
* **Capa combinacional:** `Transacciones / Conexiones` superpuesta sobre el mapa.

## Estructura

* [`public/data.json`](./public/data.json): Fuente de datos única compartida entre todos los PoCs.
* [`public/poc-cytoscape/`](./public/poc-cytoscape/index.html): PoC con **Cytoscape.js** ([notas técnicas](./public/poc-cytoscape/NOTES.md)).
* [`public/poc-leaflet/`](./public/poc-leaflet/index.html): PoC con **Leaflet `CRS.Simple`** ([notas técnicas](./public/poc-leaflet/NOTES.md)).

## Prueba local

Por restricciones CORS del navegador sobre `file://`, `fetch('../data.json')` requiere servir la carpeta `public/` por HTTP:

```powershell
python -m http.server 8765 --directory public
```

Luego abrir `http://localhost:8765/`.