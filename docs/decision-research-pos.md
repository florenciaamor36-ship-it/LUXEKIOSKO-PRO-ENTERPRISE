# Comparativa de repositorios POS y decisión para LuxeKiosko

Fecha de revisión: 2026-12-10. Comparación documental de repositorios públicos; no se clonaron ni ejecutaron los repos de terceros.

## Decisión

Mantener LuxeKiosko como base del prototipo y no sustituirlo ni copiar código de otros repos en esta etapa. La copia local ya resuelve varios flujos propios en React/TypeScript con IndexedDB. Posnic y Dikasir tienen stacks y licencias copyleft diferentes; su mejor uso inmediato es comparar funciones y pruebas, no una fusión apresurada.

## Posnic

- Repositorio: https://github.com/Posnic/POS
- Enfoque: POS minorista/restaurante, local-first y escritorio con Electron; el repositorio también describe instalación de servidor.
- Funciones relevantes anunciadas: venta con código de barras, inventario, compras, devoluciones, alertas, caja, perfiles de usuario y caminos para periféricos.
- Actividad observada: rama develop muy activa al 2026-12-10. Release más reciente observado: `v1.9.4-beta.1131`, marcado como prueba/beta; la release estable que el repositorio describía para los paquetes en ese momento era `v1.6.2`.
- Licencia propia del proyecto: AGPL-3.0-only. Las instalaciones empaquetadas incluyen componentes con términos separados; el repositorio destaca MongoDB Community Server/SSPL en paquetes recientes. Revisar `THIRD-PARTY-NOTICES.md` y la licencia del artefacto exacto antes de distribuir.
- Referencia útil para: flujo local/offline, recuperación de tickets, impresoras/cajón y empaquetado desktop.
- Riesgos: grande; tecnología y modelo de datos distintos al prototipo React/Vite/IndexedDB. Una guía o prueba publicada por el proyecto no sustituye pruebas en los equipos de LuxeKiosko.

## Dikasir

- Repositorio: https://github.com/aryadwiputra/point-of-sales
- Stack indicado en el repositorio: Laravel 13, React, Inertia, Tailwind, MySQL y PWA; requiere PHP 8.3+ según `composer.json`.
- Funciones anunciadas: checkout, búsqueda/escaneo, inventario, compras, cajas/turnos, multi-outlet, roles/permisos, reportes y colas offline con sincronización.
- Release observada: `v3.1.2`, publicada el 2026-11-29. Último commit de la rama principal consultado: 2026-11-30.
- El archivo LICENSE contiene GNU AGPL v3; la API de GitHub no lo clasificaba automáticamente y devolvía `NOASSERTION`, por lo que se verificó el texto del archivo, no solo el metadato.
- El README sitúa parte de impuestos, pagos y ejemplos en Indonesia. Requiere adaptación y comprobación para Argentina; no se verificó ARCA ni Mercado Pago argentino.
- Referencia útil para: roles, sucursales, movimientos de stock, flujo offline/sincronización y definición de backend.
- Riesgos: adopción supone pasar a un backend PHP/MySQL y desplegar/operar servicios; revisión documental no demuestra integridad o calidad de cada módulo.

## TRV Solutions POS en español

- Repositorio: https://github.com/trvthomas/POS-es
- Funciones indicadas: caja, control de stock, usuarios, código de barras e informes; interfaz/README en español.
- El autor declara que no lo mantiene activamente y su último cambio consultado fue en febrero de 2025.
- Licencia que figura en el repositorio: AGPL-3.0.
- Referencia posible para vocabulario y flujos simples, no recomendado como base productiva sin auditoría y modernización.

## Mejora aplicada en la copia de LuxeKiosko

Se agregó un importador de productos por CSV con vista previa, tolerancia a separadores comunes, encabezados en español/inglés, validación de cantidades y códigos, y creación de los productos de forma atómica. La importación no modifica productos existentes; cancela el lote si algún código ya existe. Las altas con stock inicial dejan un movimiento de stock. Se agregó plantilla CSV.

Archivos principales: `utils/productCsv.ts`, `services/dataStore.ts`, `components/Inventory.tsx`, `App.tsx`, `tests/productCsv.test.ts`, `tests/dataStore.test.ts` y `public/plantilla-productos.csv`.

Estado de verificación: pruebas unitarias añadidas, pero no ejecutadas en este entorno porque no hay Node.js/npm. No se afirma que compile ni que esté probada en navegador o hardware. Esta copia no tiene nueva sincronización, autenticación/roles, nube, ARCA ni pagos reales.

## Próximas prioridades sugeridas

1. Ejecutar typecheck, suite de pruebas y build en CI/entorno con Node 20+ antes de aceptar esta mejora.
2. Validar con una planilla real anonimizada y una pequeña importación de ensayo; exportar y reimportar una copia, inspeccionar códigos, precios y cantidades.
3. Implementar edición masiva de precio/costo con vista previa y guardado transaccional, sin mezclarla con importación aditiva.
4. Antes de varias cajas, diseñar backend/autenticación y sincronización idempotente; decidir si conviene seguir con LuxeKiosko o adoptar arquitectura de servidor.
5. Seleccionar lector, impresora y sistema operativo, y hacer pruebas físicas. Tratar integración fiscal ARCA y cobros como proyectos independientes.
6. Auditar licencias de cualquier componente que se vaya a redistribuir y confirmar los derechos sobre el código original de LuxeKiosko antes de publicarlo o comercializarlo.
