# Menús especiales: galería y descripción con formato · 7 de diciembre

Carlos pidió editar el Menú navideño con hasta 10 fotos y personalizar las fuentes del texto. El módulo publicado en el lote anterior es sólo para borradores; se reemplaza la indicación técnica de despliegue por «Borradores privados» y un guardado explícito. No se habilita publicación pública ni ventas, ni se cambia carta del local, tienda o checkout.

Galería con carga múltiple, conteo, ordenar y quitar. La primera foto será portada, la segunda vista alternativa. Las dos anteriores se leen sin alterar los datos. Qué incluye se edita por bloques de párrafo, título o lista con fuente, tamaño, negrita y cursiva; la vista previa renderiza texto estructurado, sin HTML arbitrario. El campo plano se conserva como salida compatible.

Migración aditiva `20261207131721_restaurant_menu_gallery_and_rich_description.sql`: agrega columnas opcionales sin modificar fichas existentes, valida máximo de diez fotos y estructura de bloques; conserva RLS. La API de administración conserva permisos y control por revisión. Probada en PostgreSQL local con un borrador anterior, formato nuevo y rechazo de un undécimo archivo. No se aplicó SQL remoto ni se modificó el Menú navideño real.

Referencia Stitch Fullness Lab: `f55c759691af44c58a7d3261be10b3ba`. Checkout local de main, sin rama, con recibos anteriores, actualización de caché de CLI y temporales excluidos. Publicación pendiente de autorización.

QA adicional: navegador a 320 px con API y cargas simuladas — borrador antiguo con dos fotos, rechazo de carga que supera diez, reordenamiento, guardar y volver a abrir, fuente y lista persistentes, vista previa sin desborde. Build de Vite y prueba de navegación aprobados. No se cargaron archivos a R2 ni se escribió en Supabase productivo.
