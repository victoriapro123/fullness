# Backoffice Fullness · 1 de diciembre de 2026

Carlos autorizó publicar la navegación y el editor del backoffice con Carta del local y Menús especiales separados, y aplicar la migración pendiente. Se aisló el lote sobre el main productivo con el lector oscuro ya publicado. No incluye la ruta pública de especiales ni cambios al checkout, tienda, imágenes del QR o datos de negocio; Menús especiales permite preparar borradores con fotos y precio.

La conexión OAuth dedicada respondió por MCP sin navegador, limitada a Fullness `allyjctrrtvibwchjouu`. El preflight confirmó RLS y las definiciones instaladas. La migración quedó registrada por Supabase como `20261201205002_restaurant_commerce_menus` (misma lógica del borrador `20261130234328`; timeout de bloqueo de 5 segundos). Verificación posterior: dos columnas nuevas, RLS activo, trigger activo y cero menús especiales. No se crearon productos.

QA: build Vite, pruebas de navegación anterior, carta e imágenes originales; migración probada también en PostgreSQL local aislado. Se conserva el checkout anterior y la carta pública.
