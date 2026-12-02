# Wheels Alpes - Entrega 3 NoSQL 

Módulo de reputación (reseñas y calificaciones) con MongoDB, expuesto en Oracle APEX mediante una API.

## Estructura
- `docs/`: informe en PDF (y Word editable) y el Excel de diseño con los Anexos A, B y C (`Anexos_A_B_C_Fase_de_diseno.xlsx`).
- `apex/`: exportación de la aplicación APEX (`f181061.sql`) y respaldos del código de las páginas 30 a 34 (HTML y JavaScript).
- `api/`: API en FastAPI + PyMongo (`main.py`, `requirements.txt`). Variables de entorno: `MONGO_URI` y `MONGO_DB`.
- `mongo/`: scripts de MongoDB.
  - `01_crear_colecciones.js`, `02_validacion_esquemas.js`: colecciones, índices y validadores.
  - `esquemas/*.json`: esquemas `$jsonSchema` de `valoraciones` y `viajes_completados`.
  - `03_pruebas_validacion.js`: pruebas de validación (RF1, RF2, duplicados).
  - `06_viajes_desde_oracle.sql`, `06b_cargar_viajes_completados.js`, `07_poblar_valoraciones.js`: población de datos.
  - `05_consultas_rfc_rfa.js`, `08_rfa1_rfa2.js`: consultas RFC1 a RFC3 y RFA1 y RFA2.
- `capturas/app/`: pantallazos de RF1 a RF9, RFC y RFA en la aplicación.
- `capturas/mongo/`: pantallazos de Compass (colecciones, validadores, índices, pruebas y consultas).

## Orden de ejecución
01, 02, 06 (en Oracle), 06b, 07, 03, 05, 08.
