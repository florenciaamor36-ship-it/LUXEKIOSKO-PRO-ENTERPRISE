# LuxeKiosko Pro Enterprise

Copia de trabajo aislada del prototipo de POS. La rama `main` del repositorio original no se reemplaza con esta preparación.

## Requisitos

- Node.js 20 o superior y npm.
- Navegador moderno.

## Ejecutar en desarrollo

```sh
npm install
npm run dev
```

Vite muestra la URL local en la terminal.

## Crear y previsualizar el build

```sh
npm run build
npm run preview
```

El resultado estático se genera en `dist/`.

## Estado de esta copia

La primera etapa recupera la fuente original y agrega una compilación de Vite verificada por GitHub Actions. También se eliminaron del panel las tendencias/margen que eran valores de muestra y se aplicó formato de moneda argentina a las pantallas de ventas, inventario e historial. Se conserva la UI y los flujos actuales. Los datos siguen guardándose en `localStorage` del navegador; las terminales no se sincronizan entre equipos y no hay base de datos, autenticación, backups, compras/proveedores ni facturación ARCA. Todavía no debe usarse para ventas reales.

El consultor IA original llamaba a Gemini desde el navegador usando una clave de API. Eso expondría el secreto dentro del cliente, por lo que la llamada queda desactivada en esta copia hasta que exista un backend seguro. No coloques claves API en variables `VITE_*`: Vite las incrusta en el bundle público.

La hoja Tailwind y la tipografía todavía se cargan desde CDNs externos como en el prototipo original; el build no es completamente autónomo sin internet. El empaquetado local de estilos queda para una etapa posterior.

No se declara licencia de redistribución en el repositorio original. Este archivo no concede derechos adicionales sobre el código. Si se va a distribuir la copia, primero hay que definir la licencia y conservar avisos de terceros.
