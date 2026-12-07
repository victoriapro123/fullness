# Ficha pública del QR · 7 de diciembre de 2026

Alcance: Fullness, cambio local de la ficha `/producto/:slug` para mealpreps y familiares, sin cambiar sus enlaces, disponibilidad, compras o textos guardados. No se modificaron datos de producción. El mealprep recibe `rethermalizationInstructions` de la biblioteca por el catálogo público existente.

Referencia: [Fullness Lab en Stitch](https://stitch.withgoogle.com/projects/14591150104259298217), pantalla móvil `3c6c177b54f9438e93060b1253b9757a`. Revisado el diseño generado: foto íntegra, acceso directo y sección abierta de termalización, ingredientes/alérgenos, nutrición y acción existente. No se usaron sus textos de ejemplo.

El bloque conserva los saltos de línea y muestra un aviso si el texto está vacío, en vez de usar como reemplazo la descripción comercial o la receta. Se mantienen los beneficios interactivos junto al detalle nutricional. La ficha de planes no toma el nuevo diseño.

QA local: build de Vite, prueba de slugs y exportación, y Playwright a 320, 390 y 1024 px con el contrato del catálogo simulado. Verificados el acceso directo con el mismo QR, la navegación al bloque, el texto multilínea y el caso sin instrucciones. El fixture no accede a medios ni fuentes remotas. Sin push ni despliegue; excluidos WIP, recibos previos y temporales.
