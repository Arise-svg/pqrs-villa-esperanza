# Sistema Integral de Gestión de PQRS — Alcaldía de Villa Esperanza

Análisis de procesos AS-IS, TO-BE y arquitectura tecnológica · Seminario de Actualización 2026-2 · Ingeniería de Sistemas.
Repositorio: commit 5bf6fb8 más los cambios del 07/12/2026 (agente con Google Gemini 3.5 Flash Lite y tres herramientas).

## Contenido del paquete

| Archivo o carpeta | Contenido |
|---|---|
| informe-tecnico-pqrs.pdf | Informe técnico (15 páginas): texto en A4 y una página horizontal por diagrama |
| presentacion-diagramas.html | Presentación navegable: selección de diagramas, zoom, desplazamiento y descarga de .drawio y PNG |
| drawio/ | 10 diagramas nativos de draw.io, editables (formas y conectores, sin imágenes incrustadas) |
| svg/ | 10 diagramas vectoriales |
| png/ | 10 diagramas en alta resolución (escala 2x) |
| generador/ | Scripts Python que reproducen los diagramas, el informe y la presentación |

## Diagramas

| N.º | Archivo | Diagrama |
|---|---|---|
| 01 | 01-diagrama-as-is | Diagrama AS-IS (reconstrucción conceptual) |
| 02 | 02-cuello-de-botella | Análisis del cuello de botella |
| 03 | 03-verbo-to-be | Verbo TO-BE: eliminar, simplificar, integrar y automatizar |
| 04 | 04-diagrama-to-be-general | Diagrama TO-BE general |
| 05 | 05-radicacion-detallada | Subproceso de radicación de una PQRS |
| 06 | 06-alertas-vencimiento-detallado | Subproceso de alertas de vencimiento |
| 07 | 07-arquitectura-tecnologica | Arquitectura tecnológica |
| 08 | 08-capas-de-seguridad | Capas de seguridad del sistema |
| 09 | 09-indicadores-de-gestion | Indicadores de gestión |
| 10 | 10-comparativa-as-is-to-be | Comparación AS-IS frente a TO-BE |

Cada diagrama está en las carpetas drawio/, svg/ y png/ con el mismo nombre de archivo.

## Notas

- Para editar o exportar: abrir el .drawio en draw.io (diagrams.net) → Archivo → Exportar como.
- El proceso AS-IS caracteriza el escenario académico; la comparación con el TO-BE es funcional.
- Los indicadores corresponden a datos de prueba ficticios observados el 06/12/2026, con 37 PQRS registradas (el 07/12/2026, tras las pruebas integrales, hay 40).
- Los diagramas 02, 03, 04, 05, 07 y 10 se actualizaron el 07/12/2026: Groq Cloud se reemplazó por Google Gemini 3.5 Flash Lite y el diagrama 05 muestra las tres herramientas del agente.
- Para regenerar: en generador/ ejecutar los scripts d01 a d10 y luego informe.py y presentacion.py (requieren Python, Pillow, rsvg-convert o CairoSVG, Playwright con Chrome/Chromium, pypdf y reportlab).

## Sustentación

Extrae todo el ZIP en una carpeta y abre `presentacion-diagramas.html` en el navegador. El visor incluye los diez diagramas y funciona sin conexión a Internet. Usa la rueda del ratón para ampliar, arrastra para desplazar y pulsa Ajustar para volver a la vista completa. Los enlaces de descarga apuntan a las carpetas del paquete.
