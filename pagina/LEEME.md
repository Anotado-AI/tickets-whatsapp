# Página de tu negocio en un solo archivo HTML

Esta carpeta trae la pieza sin dependencias y la plantilla para armar la página de tu negocio como un solo archivo `index.html`, listo para publicar sin costo y sin cookies ni rastreo.

## Qué incluye

- `pagina.mjs`: función `generarPaginaNegocio(datos)` que limpia y escapa todo el texto, arma el HTML completo con CSS interno, acciones principales («Pide por WhatsApp» y «Cómo llegar»), productos con precio y botón «Pedir», horario habitual y horario de días festivos (estructurados por fecha o en texto), liga discreta «Califícanos en Google» al pie, Open Graph y datos estructurados `LocalBusiness` de schema.org. También trae `leerLigaAppTickets(url)` para reusar nombre y liga de reseñas de tu app de tickets.
- `plantilla.json`: ejemplo editable con los datos de Panadería San José (con dirección y teléfono ficticios de ejemplo).
- `armar.mjs`: script corto de Node (versión 18 o superior) para generar `index.html` desde tu JSON.
- `guia.md`: la misma guía publicada en https://anotado.ai/pagina/guia para dejar listo tu Perfil de Negocio en Google y armar y publicar tu página.
- `pagina.test.mjs`: pruebas unitarias de la pieza.

## Cómo armar tu página a mano

1. Copia `plantilla.json` (por ejemplo a `mi-negocio.json`) y cambia los datos por los de tu negocio. Pon `"esEjemplo": false` para quitar la franja de ejemplo (y `"mostrarCredito": false` si prefieres quitar el pie discreto de Anotado).
2. Corre en tu terminal:

```bash
node armar.mjs mi-negocio.json index.html
```

3. Abre `index.html` en tu navegador para revisarlo en tamaño de celular y computadora.
4. Empaqueta `index.html` en un `.zip` (o en una carpeta junto con tus fotos si agregaste imágenes locales) y súbelo sin costo a Cloudflare Pages o publícalo con Netlify.

## Cómo correr las pruebas

```bash
node --test pagina.test.mjs
```

Si prefieres armarla sin terminal y descargar directo el `.zip` listo para subir, usa el generador en https://anotado.ai/pagina/.
