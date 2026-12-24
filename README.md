# PoC: Mapa de Sistemas Multicapa

> **Nota / Disclaimer:** Este proyecto (código de los PoCs, datos ficticios en `public/data.json` y notas técnicas) fue generado con asistencia de IA como prueba de concepto comparativa.

Pruebas de concepto 100% estáticas (desplegadas en GitHub Pages desde `public/`) para evaluar distintas librerías de visualización sobre un mismo modelo de datos multicapa (`systems`, `db`, `etl`).

## Estructura

* [`public/data.json`](./public/data.json): Fuente de datos única compartida entre todos los PoCs.
* [`public/poc-cytoscape/`](./public/poc-cytoscape/index.html): PoC con **Cytoscape.js** ([notas técnicas](./public/poc-cytoscape/NOTES.md)).

## Prueba local

Por restricciones CORS del navegador sobre `file://`, `fetch('../data.json')` requiere servir la carpeta `public/` por HTTP:

```powershell
python -m http.server 8765 --directory public
```

Luego abrir `http://localhost:8765/`.