import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  generarPaginaNegocio,
  construirJsonLd,
  leerLigaAppTickets,
  analizarHorarioRegular,
  parsearHorarioRegular,
  parsearHorarioFestivos,
  normalizarFestivos,
  normalizarDatosPagina,
  normalizarWhatsApp,
  validarParaPublicar,
  limpiarUrlSegura,
  limpiarUrlFoto,
  leerPrecioCentavos,
  formatoPrecioCatalogo,
  nombreArchivoZip,
  nombreArchivoPagina,
} from "./pagina.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RUTA_EJEMPLO = existsSync(path.resolve(AQUI, "../datos/ejemplo.json"))
  ? path.resolve(AQUI, "../datos/ejemplo.json")
  : path.resolve(AQUI, "./plantilla.json");
const EJEMPLO = JSON.parse(await readFile(RUTA_EJEMPLO, "utf8"));

function extraerJsonLd(html) {
  const m = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(m, "Debe incluir bloque script application/ld+json");
  return JSON.parse(m[1]);
}

test("generarPaginaNegocio arma el ejemplo de Panadería San José adelgazado, sin cobro ni factura", () => {
  const html = generarPaginaNegocio(EJEMPLO);
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes('<html lang="es-MX">'));
  assert.ok(html.includes("<title>Panadería San José · Puebla, Pue.</title>"));
  assert.ok(html.includes("Página de ejemplo hecha con"));
  assert.ok(html.includes('href="/pagina/"'));

  // Solo dos acciones arriba: Pide por WhatsApp y Cómo llegar
  const heroMatch = html.match(/<div class="hero-acciones">([\s\S]*?)<\/div>/);
  assert.ok(heroMatch, "Debe incluir bloque hero-acciones");
  const linksHero = heroMatch[1].match(/<a /g) || [];
  assert.equal(linksHero.length, 2);
  assert.ok(heroMatch[1].includes("Pide por WhatsApp"));
  assert.ok(heroMatch[1].includes("Cómo llegar"));
  assert.ok(heroMatch[1].includes("https://wa.me/522220000000?text="));

  // Productos con precio y botón Pedir con producto y precio
  assert.ok(html.includes("Concha recién horneada"));
  assert.ok(html.includes("Vainilla o chocolate. Media docena: $72."));
  assert.ok(html.includes("$12"));
  assert.ok(html.includes("Pastel de tres leches"));
  assert.ok(html.includes("$280"));
  assert.ok(html.includes("Pastel por encargo"));
  assert.ok(!html.includes("Pastel por encargo para el sábado"));
  assert.ok(html.includes("$480"));
  assert.ok(html.includes("Concha%20reci%C3%A9n%20horneada%20%28%2412%29"));
  assert.ok(html.includes("Pastel%20de%20tres%20leches%20%28%24280%29"));

  // Horario de días festivos desde los renglones
  assert.ok(html.includes("24 de diciembre"));
  assert.ok(html.includes("7:00 a 18:00"));
  assert.ok(html.includes("25 de diciembre"));
  assert.ok(html.includes("31 de diciembre"));
  assert.ok(html.includes("1 de enero"));
  assert.ok(html.includes("Cerrado"));

  // Dirección, teléfono y reseñas discretas al pie (sin «Sin cookies ni rastreo»)
  assert.ok(html.includes("Calle del Horno s/n (dirección de ejemplo)"));
  assert.ok(html.includes("222 000 0000 (de ejemplo)"));
  const pieMatch = html.match(/<footer class="col pie">([\s\S]*?)<\/footer>/);
  assert.ok(pieMatch, "Debe incluir pie");
  assert.ok(pieMatch[1].includes("Califícanos en Google"));
  assert.ok(pieMatch[1].includes("https://anotado.ai/tickets/ejemplo/"));
  assert.ok(!html.includes("Sin cookies ni rastreo"), "El pie de la página generada ya no debe llevar «Sin cookies ni rastreo»");
  assert.ok(!html.includes("Pue.."), "La descripción no debe llevar doble punto tras abreviatura de estado");

  // Fuera CLABE, pago, factura, rayas, rastreo y scripts de ejecución
  assert.ok(!html.includes("CLABE"));
  assert.ok(!html.includes("Pide tu factura"));
  assert.ok(!html.includes("Paga con tarjeta"));
  assert.ok(!html.includes("Contacto y pagos"));
  assert.ok(!html.includes("—"), "No debe contener rayas largas (—)");
  assert.ok(!html.includes('property="og:image"'), "Sin foto absoluta no debe emitir og:image");
  assert.ok(!html.includes("google-analytics") && !html.includes("gtag") && !html.includes("document.cookie"));
  const scripts = html.match(/<script\b/g) || [];
  assert.equal(scripts.length, 1, "Solo debe llevar el bloque script de JSON-LD");
});

test("franja de ejemplo solo sale con esEjemplo:true y el pie discreto de Anotado se controla con mostrarCredito", () => {
  const sinEjemplo = generarPaginaNegocio({ ...EJEMPLO, esEjemplo: false });
  assert.ok(!sinEjemplo.includes("ejemplo-franja"));
  assert.ok(!sinEjemplo.includes("Los datos de contacto son ficticios"));
  assert.ok(!sinEjemplo.includes("(de ejemplo)"));
  assert.ok(sinEjemplo.includes("Página hecha con "));
  assert.ok(sinEjemplo.includes('href="https://anotado.ai/pagina/"'));

  const sinCredito = generarPaginaNegocio({ ...EJEMPLO, esEjemplo: false, urlPagina: "", mostrarCredito: false });
  assert.ok(!sinCredito.includes("ejemplo-franja"));
  assert.ok(!sinCredito.includes("Página hecha con"));
  assert.ok(!sinCredito.includes('href="https://anotado.ai/pagina/"'));
});

test("JSON-LD de Panadería San José trae LocalBusiness, horarios, 4 festivos con apertura real (07:00) y productos", () => {
  const html = generarPaginaNegocio(EJEMPLO);
  const ld = extraerJsonLd(html);
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "LocalBusiness");
  assert.equal(ld.name, "Panadería San José");
  assert.equal(ld.telephone, "+522220000000");
  assert.equal(ld.address["@type"], "PostalAddress");
  assert.equal(ld.address.addressCountry, "MX");
  assert.equal(ld.address.addressLocality, "Puebla, Pue.");

  assert.equal(ld.openingHoursSpecification.length, 2);
  assert.deepEqual(ld.openingHoursSpecification[0].dayOfWeek, [
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
  ]);
  assert.equal(ld.openingHoursSpecification[0].opens, "07:00");
  assert.equal(ld.openingHoursSpecification[0].closes, "21:00");
  assert.equal(ld.openingHoursSpecification[1].dayOfWeek, "Sunday");
  assert.equal(ld.openingHoursSpecification[1].opens, "08:00");
  assert.equal(ld.openingHoursSpecification[1].closes, "14:00");

  assert.equal(ld.specialOpeningHoursSpecification.length, 4);
  assert.deepEqual(ld.specialOpeningHoursSpecification[0], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-24",
    validThrough: "2026-12-24",
    opens: "07:00",
    closes: "18:00",
  });
  assert.deepEqual(ld.specialOpeningHoursSpecification[1], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-25",
    validThrough: "2026-12-25",
    opens: "00:00",
    closes: "00:00",
  });
  assert.deepEqual(ld.specialOpeningHoursSpecification[2], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-31",
    validThrough: "2026-12-31",
    opens: "07:00",
    closes: "18:00",
  });
  assert.deepEqual(ld.specialOpeningHoursSpecification[3], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2027-01-01",
    validThrough: "2027-01-01",
    opens: "00:00",
    closes: "00:00",
  });

  assert.equal(ld.hasOfferCatalog["@type"], "OfferCatalog");
  assert.equal(ld.hasOfferCatalog.itemListElement.length, 3);
  assert.equal(ld.hasOfferCatalog.itemListElement[0].price, "12.00");
  assert.equal(ld.hasOfferCatalog.itemListElement[0].priceCurrency, "MXN");
  assert.equal(ld.hasOfferCatalog.itemListElement[2].price, "480.00");
  for (const oferta of ld.hasOfferCatalog.itemListElement) {
    assert.equal("availability" in oferta, false, "No debe inventar availability/InStock sin preguntar inventario");
  }
});

test("parsearHorarioFestivos toma la hora de apertura del horario normal de ese día de la semana", () => {
  const regular = "Lunes a sábado de 7:00 a 21:00, domingo de 8:00 a 14:00";
  // 24-dic-2026 es jueves (abre 07:00); 27-dic-2026 es domingo (abre 08:00)
  const specs = parsearHorarioFestivos(
    "24 y 31 de diciembre hasta las 18:00; 27 de diciembre hasta las 12:00; 25 de diciembre y 1 de enero cerrado",
    { anioBase: 2026, horarioRegular: regular },
  );
  assert.equal(specs.length, 5);
  assert.deepEqual(specs[0], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-24",
    validThrough: "2026-12-24",
    opens: "07:00",
    closes: "18:00",
  });
  assert.deepEqual(specs[1], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-31",
    validThrough: "2026-12-31",
    opens: "07:00",
    closes: "18:00",
  });
  assert.deepEqual(specs[2], {
    "@type": "OpeningHoursSpecification",
    validFrom: "2026-12-27",
    validThrough: "2026-12-27",
    opens: "08:00",
    closes: "12:00",
  });
  assert.equal(specs[3].validFrom, "2026-12-25");
  assert.equal(specs[3].opens, "00:00");
  assert.equal(specs[4].validFrom, "2027-01-01");
  assert.equal(specs[4].closes, "00:00");
});

test("valores hostiles y fotos en base64 se escapan o descartan en HTML, Open Graph y JSON-LD", () => {
  const hostil = {
    nombre: '</script><script>alert("xss")</script><b>Café</b>',
    giro: '"><img src=x onerror=alert(1)>',
    ciudad: "CDMX\u202E\u0000\nMal",
    frase: "Rico & bueno 'siempre' <svg onload=alert(1)>",
    whatsapp: "javascript:alert(1)",
    horario: "Lunes a viernes de 9:00 a 18:00 <script>x()</script>",
    horarioFestivos: "25 de diciembre cerrado </script>",
    direccion: 'Calle "Principal" <iframe src=x>',
    ligaMaps: "javascript:alert(1)",
    ligaResenas: "javascript:alert(2)",
    urlPagina: "data:text/html,<script>alert(4)</script>",
    imagenOg: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
    paleta: "__proto__",
    productos: [
      {
        nombre: 'Taco "><script>alert(6)</script>',
        precio: "25",
        nota: "Con salsa </script>",
        foto: "javascript:alert(7)",
      },
      {
        nombre: "Agua fresca",
        precio: "30",
        foto: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      },
      {
        nombre: "Café de olla",
        precio: "35",
        foto: "../etc/passwd.png",
      },
    ],
  };

  const html = generarPaginaNegocio(hostil);
  assert.ok(!html.includes("<script>alert"), "No debe inyectar etiquetas script crudas");
  assert.ok(!html.includes("<img src=x"), "No debe inyectar img con onerror");
  assert.ok(!html.includes("<svg onload"), "No debe inyectar svg con onload");
  assert.ok(!html.includes("<iframe"), "No debe inyectar iframe");
  assert.ok(!html.includes("javascript:"), "Debe descartar cualquier URL javascript:");
  assert.ok(!html.includes("data:text/html"), "Debe descartar data:text/html");
  assert.ok(!html.includes("data:image/png"), "Debe descartar fotos base64 PNG");
  assert.ok(!html.includes("data:image/jpeg"), "Debe descartar fotos base64 JPEG");
  assert.ok(!html.includes('property="og:image"'), "No debe emitir og:image con data: base64");
  assert.ok(!html.includes("../etc/passwd"), "Debe rechazar rutas relativas con ..");
  assert.ok(!html.includes("\u202E"), "Debe limpiar caracteres bidi invisibles");

  const ld = extraerJsonLd(html);
  assert.equal(ld["@type"], "LocalBusiness");
  assert.ok(ld.name.includes("Café"));
  assert.equal(ld.sameAs, undefined);
  assert.equal(ld.url, undefined);
  assert.equal(ld.image, undefined);
});

test("og:image solo se emite con una liga absoluta https:// de foto", () => {
  const relativa = generarPaginaNegocio({ nombre: "Café Sol", imagenOg: "fotos/portada.jpg" });
  assert.ok(!relativa.includes('property="og:image"'));

  const absoluta = generarPaginaNegocio({ nombre: "Café Sol", imagenOg: "https://ejemplo.mx/img/portada.jpg" });
  assert.ok(absoluta.includes('<meta property="og:image" content="https://ejemplo.mx/img/portada.jpg">'));
  const ld = extraerJsonLd(absoluta);
  assert.equal(ld.image, "https://ejemplo.mx/img/portada.jpg");
});

test("campos vacíos producen una página mínima limpia, sin secciones vacías ni JSON-LD roto", () => {
  const html = generarPaginaNegocio({});
  assert.ok(html.includes("<h1>Mi negocio</h1>"));
  assert.ok(!html.includes("Lo más vendido"));
  assert.ok(!html.includes("Dónde estamos"));
  assert.ok(!html.includes("Horario de días festivos"));
  assert.ok(!html.includes("Califícanos en Google"));
  assert.ok(!html.includes("Página de ejemplo"));
  assert.ok(html.includes("Página hecha con "));
  const ld = extraerJsonLd(html);
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "LocalBusiness");
  assert.equal(ld.name, "Mi negocio");
  assert.equal(ld.hasOfferCatalog, undefined);
});

test("productos con foto https o ruta local limpia sí renderizan imagen con alt escapado", () => {
  const html = generarPaginaNegocio({
    nombre: "Cafetería Sol",
    productos: [
      { nombre: "Latte frío", precio: "65", foto: "https://ejemplo.mx/img/latte.webp" },
      { nombre: "Croissant", precio: "45", foto: "fotos/croissant.jpg" },
    ],
  });
  assert.ok(html.includes('src="https://ejemplo.mx/img/latte.webp"'));
  assert.ok(html.includes('src="fotos/croissant.jpg"'));
  const ld = extraerJsonLd(html);
  assert.equal(ld.hasOfferCatalog.itemListElement[0].itemOffered.image, "https://ejemplo.mx/img/latte.webp");
  assert.equal(ld.hasOfferCatalog.itemListElement[1].itemOffered.image, undefined);
});

test("leerLigaAppTickets toma solo nombre y liga de reseñas, e ignora cobro y factura", () => {
  const liga = "https://anotado.ai/tickets/app/?n=Panader%C3%ADa%20San%20Jos%C3%A9&r=https%3A%2F%2Fg.page%2Fr%2FABC%2Freview&p=Centro%2C%20Puebla&f=1&k=999000001234567898&t=Panader%C3%ADa%20San%20Jos%C3%A9&c=https%3A%2F%2Fbuy.stripe.com%2Fprueba";
  const res = leerLigaAppTickets(liga);
  assert.equal(res.ok, true);
  assert.equal(res.datos.nombre, "Panadería San José");
  assert.equal(res.datos.ligaResenas, "https://g.page/r/ABC/review");
  assert.equal(res.datos.clabe, undefined);
  assert.equal(res.datos.titular, undefined);
  assert.equal(res.datos.ligaCobro, undefined);
  assert.equal(res.datos.factura, undefined);
  assert.equal(res.datos.direccion, undefined);
  assert.deepEqual(res.campos, ["nombre", "liga de reseñas"]);
});

test("leerLigaAppTickets rechaza ligas vacías, inválidas o sin nombre ni reseñas", () => {
  assert.equal(leerLigaAppTickets("").ok, false);
  assert.equal(leerLigaAppTickets("no es url").ok, false);
  assert.equal(leerLigaAppTickets("javascript:alert(1)").ok, false);
  assert.equal(leerLigaAppTickets("https://anotado.ai/tickets/app/").ok, false);
  assert.equal(leerLigaAppTickets("?k=999000001234567898&f=1").ok, false);
  const hostil = leerLigaAppTickets("?n=Tacos%20El%20Sol&r=javascript:alert(1)&k=12345&c=http://mal.mx");
  assert.equal(hostil.ok, true);
  assert.equal(hostil.datos.nombre, "Tacos El Sol");
  assert.equal(hostil.datos.ligaResenas, undefined);
});

test("normalizarWhatsApp maneja formatos mexicanos y rechaza incompletos", () => {
  assert.equal(normalizarWhatsApp("222 000 0000"), "522220000000");
  assert.equal(normalizarWhatsApp("+52 55-1234-5678"), "525512345678");
  assert.equal(normalizarWhatsApp("521 222 123 4567"), "522221234567");
  assert.equal(normalizarWhatsApp("044 55 1234 5678"), "525512345678");
  assert.equal(normalizarWhatsApp("0052 33 1234 5678"), "523312345678");
  assert.equal(normalizarWhatsApp("12345"), "");
  assert.equal(normalizarWhatsApp(""), "");
});

test("utilidades de URLs, fotos, precios, festivos y nombre de archivo .zip", () => {
  assert.equal(limpiarUrlSegura("https://g.page/r/test/review"), "https://g.page/r/test/review");
  assert.equal(limpiarUrlSegura("http://g.page/r/test"), "");
  assert.equal(limpiarUrlSegura("https://user:pass@ejemplo.mx"), "");
  assert.equal(limpiarUrlFoto("img/pastel.webp"), "img/pastel.webp");
  assert.equal(limpiarUrlFoto("img/mal.svg"), "");
  assert.equal(limpiarUrlFoto("data:image/png;base64,AAAA"), "");
  assert.equal(leerPrecioCentavos("$1,250.50"), 125050);
  assert.equal(leerPrecioCentavos("12"), 1200);
  assert.ok(Number.isNaN(leerPrecioCentavos("12..5")));
  assert.ok(Number.isNaN(leerPrecioCentavos("-10")));
  assert.equal(formatoPrecioCatalogo(1200), "$12");
  assert.equal(formatoPrecioCatalogo(1250), "$12.50");
  assert.equal(nombreArchivoZip("Panadería San José"), "panaderia-san-jose.zip");
  assert.equal(nombreArchivoZip("   "), "mi-negocio.zip");
  assert.equal(nombreArchivoPagina("Panadería San José"), "panaderia-san-jose.html");

  const reg = parsearHorarioRegular("Lunes a sábado de 7:00 a 21:00, domingo de 8:00 a 14:00");
  const normF = normalizarFestivos([
    { fecha: "2026-12-24", abre: "", cierra: "18:00", cerrado: false },
    { fecha: "2026-02-31", cerrado: true }, // fecha inválida
  ], reg);
  assert.equal(normF.length, 1);
  assert.equal(normF[0].abre, "07:00");
  assert.equal(normF[0].cierra, "18:00");
});

test("construirJsonLd acepta datos sin normalizar y genera esquema limpio sin availability", () => {
  const ld = construirJsonLd({
    nombre: "Ferretería López",
    giro: "Ferretería",
    ciudad: "Querétaro",
    productos: [{ nombre: "Martillo", precio: "185" }],
  });
  assert.equal(ld["@type"], "LocalBusiness");
  assert.equal(ld.name, "Ferretería López");
  assert.equal(ld.hasOfferCatalog.itemListElement[0].price, "185.00");
  assert.equal("availability" in ld.hasOfferCatalog.itemListElement[0], false);
});

// --- Regresiones ---

test("regresión: parsearHorarioRegular cubre los 4 casos, pm, cerrado y rechaza parciales", () => {
  // 1. Dos turnos el mismo día
  const dosTurnos = analizarHorarioRegular("Lunes a sábado de 9:00 a 14:00 y de 16:00 a 19:00");
  assert.equal(dosTurnos.ok, true);
  assert.equal(dosTurnos.specs.length, 2);
  assert.deepEqual(dosTurnos.specs[0], {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    opens: "09:00",
    closes: "14:00",
  });
  assert.deepEqual(dosTurnos.specs[1], {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    opens: "16:00",
    closes: "19:00",
  });
  assert.ok(dosTurnos.resumenGoogle.includes("9:00 a 14:00 y de 16:00 a 19:00"));

  // 2. Lista con coma y «y» («lunes, miércoles y viernes»)
  const listaDias = analizarHorarioRegular("Lunes, miércoles y viernes de 9:00 a 19:00");
  assert.equal(listaDias.ok, true);
  assert.equal(listaDias.specs.length, 1);
  assert.deepEqual(listaDias.specs[0].dayOfWeek, ["Monday", "Wednesday", "Friday"]);
  assert.equal(listaDias.specs[0].opens, "09:00");
  assert.equal(listaDias.specs[0].closes, "19:00");

  // 3. Domingo después de punto y días abreviados
  const conPunto = analizarHorarioRegular("Lun a sáb 9:00 a 19:00. Dom 10:00 a 14:00");
  assert.equal(conPunto.ok, true);
  assert.equal(conPunto.specs.length, 2);
  assert.deepEqual(conPunto.specs[0].dayOfWeek, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  assert.equal(conPunto.specs[1].dayOfWeek, "Sunday");
  assert.equal(conPunto.specs[1].opens, "10:00");
  assert.equal(conPunto.specs[1].closes, "14:00");

  // 4. Todos los días las 24 horas
  const todo24 = analizarHorarioRegular("Todos los días las 24 horas");
  assert.equal(todo24.ok, true);
  assert.equal(todo24.specs.length, 1);
  assert.deepEqual(todo24.specs[0], {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    opens: "00:00",
    closes: "23:59",
  });

  // Extras de casos_codigo.mjs: am/pm y domingo cerrado
  const conPm = analizarHorarioRegular("Lunes a viernes de 9 a 7 pm");
  assert.equal(conPm.ok, true);
  assert.equal(conPm.specs[0].opens, "09:00");
  assert.equal(conPm.specs[0].closes, "19:00");

  const conCerrado = analizarHorarioRegular("Lunes a sábado de 9:00 a 19:00; domingo cerrado");
  assert.equal(conCerrado.ok, true);
  assert.equal(conCerrado.specs.length, 1);
  assert.deepEqual(conCerrado.cerrados, ["Sunday"]);
  assert.ok(conCerrado.resumenGoogle.includes("domingo cerrado"));

  // Horario con parte no interpretable: no acepta lectura parcial
  const parcial = analizarHorarioRegular("Lunes a sábado de 9:00 a 19:00, domingo por cita");
  assert.equal(parcial.ok, false);
  assert.deepEqual(parsearHorarioRegular("Lunes a sábado de 9:00 a 19:00, domingo por cita"), []);
});

test("regresión: festivos sin inventar 08:00, sin préstamo, año en conjunto, varias franjas y conflicto", () => {
  // Caso 1: 1 de enero después de diciembre en fragmentos separados es 2027-01-01
  const caso1 = parsearHorarioFestivos(
    "24 de diciembre hasta las 18:00; 25 de diciembre cerrado; 1 de enero cerrado",
    { anioBase: 2026, horarioRegular: "Lunes a sábado de 9:00 a 19:00, domingo de 10:00 a 14:00" },
  );
  assert.equal(caso1.length, 3);
  assert.equal(caso1[0].validFrom, "2026-12-24");
  assert.equal(caso1[0].opens, "09:00");
  assert.equal(caso1[0].closes, "18:00");
  assert.equal(caso1[1].validFrom, "2026-12-25");
  assert.equal(caso1[2].validFrom, "2027-01-01");
  assert.equal(caso1[2].validThrough, "2027-01-01");

  // Caso 2: «24 de diciembre hasta las 18:00» sin horario regular NO inventa 08:00
  const caso2Texto = parsearHorarioFestivos("24 de diciembre hasta las 18:00", { anioBase: 2026, horarioRegular: "" });
  assert.deepEqual(caso2Texto, []);
  const caso2Struct = normalizarDatosPagina({ festivos: [{ fecha: "2026-12-24", cierra: "18:00" }] }).festivos;
  assert.deepEqual(caso2Struct, []);

  // Caso 3: «27 de diciembre hasta las 12:00» con domingo cerrado NO presta 09:00 del lunes
  const caso3 = parsearHorarioFestivos("27 de diciembre hasta las 12:00", {
    anioBase: 2026,
    horarioRegular: "Lunes a sábado de 9:00 a 19:00; domingo cerrado",
  });
  assert.deepEqual(caso3, []);

  // Extra de casos_codigo.mjs: día con 2 turnos no infiere apertura ambigua en «hasta»
  const dosTurnosHasta = parsearHorarioFestivos("24 de diciembre hasta las 18:00", {
    anioBase: 2026,
    horarioRegular: "Lunes a sábado de 9:00 a 14:00 y de 16:00 a 19:00",
  });
  assert.deepEqual(dosTurnosHasta, []);

  // Caso 4: Varias franjas en la misma fecha, deduplicando exactas y bloqueando conflicto cerrado+abierto
  const caso4 = normalizarFestivos([
    { fecha: "2026-12-24", abre: "09:00", cierra: "14:00" },
    { fecha: "2026-12-24", abre: "16:00", cierra: "19:00" },
    { fecha: "2026-12-24", abre: "09:00", cierra: "14:00" }, // duplicado exacto
  ]);
  assert.equal(caso4.length, 2);
  assert.equal(caso4[0].abre, "09:00");
  assert.equal(caso4[0].cierra, "14:00");
  assert.equal(caso4[1].abre, "16:00");
  assert.equal(caso4[1].cierra, "19:00");

  // Fecha cerrada y abierta a la vez se omite en normalizarFestivos y pide corrección en validarParaPublicar
  const conflicto = normalizarFestivos([
    { fecha: "2026-12-24", abre: "09:00", cierra: "14:00", cerrado: false },
    { fecha: "2026-12-24", cerrado: true },
  ]);
  assert.deepEqual(conflicto, []);
});

test("regresión: validarParaPublicar bloquea ejemplo, campos vacíos, WhatsApp/precio/horario inválidos y festivos incompletos", () => {
  // 1. Vacío total
  const vacio = validarParaPublicar({});
  assert.equal(vacio.ok, false);
  assert.equal(vacio.errores[0].campo, "f-nombre");
  assert.ok(vacio.errores.some((e) => e.campo === "f-ciudad"));
  assert.ok(vacio.errores.some((e) => e.campo === "f-whatsapp" && e.mensaje === "Escribe los 10 dígitos de tu WhatsApp. Tu página necesita este número para recibir pedidos."));
  assert.ok(vacio.errores.some((e) => e.campo === "f-horario"));

  // 2. Solo cambió el nombre sobre el ejemplo
  const soloNombre = validarParaPublicar({
    ...EJEMPLO,
    nombre: 'Estética Doña Ñora "Mérida"',
  }, {
    camposEjemplo: ["giro", "ciudad", "frase", "whatsapp", "horario", "p1", "p2", "p3", "direccion", "resenas"],
  });
  assert.equal(soloNombre.ok, false);
  assert.ok(soloNombre.mensajeEjemplo.startsWith("Todavía quedan datos del ejemplo:"));
  assert.ok(soloNombre.mensajeEjemplo.includes("WhatsApp"));
  assert.ok(soloNombre.mensajeEjemplo.includes("productos"));
  assert.ok(soloNombre.mensajeEjemplo.endsWith("Cámbialos o bórralos antes de descargar."));

  // 3. WhatsApp incompleto y precio con texto ($180 MXN)
  const invalidos = validarParaPublicar({
    nombre: "Estética Doña Ñora",
    ciudad: "Mérida, Yuc.",
    whatsapp: "99912345",
    horario: "Lunes a sábado de 9:00 a 19:00",
    productos: [{ indice: 1, nombre: "Corte", precio: "$180 MXN" }],
  });
  assert.equal(invalidos.ok, false);
  assert.equal(invalidos.errores[0].campo, "f-whatsapp");
  assert.equal(invalidos.errores[0].mensaje, "Escribe los 10 dígitos de tu WhatsApp. Tu página necesita este número para recibir pedidos.");
  assert.ok(invalidos.errores.some((e) => e.campo === "f-p1-precio" && e.mensaje === "Escribe el precio en pesos, por ejemplo 180 o 180.50."));

  // 4. Horario no interpretable
  const horMalo = validarParaPublicar({
    nombre: "Estética Doña Ñora",
    ciudad: "Mérida, Yuc.",
    whatsapp: "999 123 4567",
    horario: "Lunes a sábado de 9:00 a 19:00, domingo por cita",
  });
  assert.equal(horMalo.ok, false);
  assert.equal(horMalo.errores[0].campo, "f-horario");
  assert.equal(horMalo.errores[0].mensaje, "No pude leer todo tu horario. Escribe cada turno con sus días, por ejemplo: Lunes a sábado de 9:00 a 14:00 y de 16:00 a 19:00");

  // 5. Festivo abierto sin hora de apertura y conflicto abierto/cerrado
  const festSinAbre = validarParaPublicar({
    nombre: "Estética Doña Ñora",
    ciudad: "Mérida, Yuc.",
    whatsapp: "999 123 4567",
    horario: "Lunes a sábado de 9:00 a 19:00",
    festivos: [{ indice: 1, fecha: "2026-12-24", abre: "", cierra: "18:00", cerrado: false }],
  });
  assert.equal(festSinAbre.ok, false);
  assert.equal(festSinAbre.errores[0].campo, "f-fest-1-abre");
  assert.equal(festSinAbre.errores[0].mensaje, "¿A qué hora abres ese día?");

  const festConflicto = validarParaPublicar({
    nombre: "Estética Doña Ñora",
    ciudad: "Mérida, Yuc.",
    whatsapp: "999 123 4567",
    horario: "Lunes a sábado de 9:00 a 19:00",
    festivos: [
      { indice: 1, fecha: "2026-12-24", abre: "09:00", cierra: "14:00", cerrado: false },
      { indice: 2, fecha: "2026-12-24", abre: "", cierra: "", cerrado: true },
    ],
  });
  assert.equal(festConflicto.ok, false);
  assert.equal(festConflicto.errores[0].tipo, "conflicto");

  // 6. Caso completo válido (con dos turnos en horario y dos franjas el mismo festivo)
  const valido = validarParaPublicar({
    nombre: 'Estética Doña Ñora "Mérida"',
    giro: "Estética y uñas",
    ciudad: "Mérida, Yuc.",
    whatsapp: "999 123 4567",
    horario: "Lunes a sábado de 9:00 a 14:00 y de 16:00 a 19:00",
    festivos: [
      { indice: 1, fecha: "2026-12-24", abre: "09:00", cierra: "14:00", cerrado: false },
      { indice: 2, fecha: "2026-12-24", abre: "16:00", cierra: "18:00", cerrado: false },
      { indice: 3, fecha: "2026-12-25", cerrado: true },
      { indice: 4, fecha: "2027-01-01", cerrado: true },
    ],
    productos: [
      { indice: 1, nombre: "Corte y peinado", precio: "180.50" },
      { indice: 2, nombre: "Manicure", precio: "280" },
    ],
  });
  assert.equal(valido.ok, true);
  assert.deepEqual(valido.errores, []);
});

test("regresión: CSS generado aplica overflow-wrap:anywhere y min-width:0 a texto largo sin espacios", () => {
  const ataque = "</script><script>window.__audit=2</script><img src=x onerror=window.__audit=3>";
  const html = generarPaginaNegocio({
    nombre: ataque,
    frase: ataque,
    ciudad: ataque,
    horario: ataque,
    direccion: ataque,
    whatsapp: "9990000000",
    productos: [{ nombre: ataque, precio: "180.50", nota: ataque }],
  });
  assert.ok(html.includes(".hero h1{") && html.includes("overflow-wrap:anywhere;min-width:0"));
  assert.ok(html.includes(".meta{") && html.includes(".meta span{overflow-wrap:anywhere;min-width:0}"));
  assert.ok(html.includes(".pie>*{overflow-wrap:anywhere;min-width:0}"));
  assert.equal((html.match(/<script\b/g) || []).length, 1);
  assert.ok(!html.includes("<script>window"));
});

test("regresión: descripción sin doble punto en ciudades con abreviatura (Pue., Jal., Gto.) y pie sin «Sin cookies ni rastreo»", () => {
  for (const [ciudad, esperado] of [
    ["Cholula, Pue.", "Tamales y atole en Cholula, Pue. Tamales calientitos cada mañana."],
    ["Guadalajara, Jal.", "Tamales y atole en Guadalajara, Jal. Tamales calientitos cada mañana."],
    ["León, Gto.", "Tamales y atole en León, Gto. Tamales calientitos cada mañana."],
  ]) {
    const html = generarPaginaNegocio({
      nombre: "Tamales Doña Chela",
      giro: "Tamales y atole",
      ciudad,
      frase: "Tamales calientitos cada mañana.",
      whatsapp: "222 123 4567",
      horario: "Lunes a sábado de 7:00 a 13:00",
    });
    assert.ok(!html.includes(".."), `No debe haber doble punto para ${ciudad}`);
    assert.ok(html.includes(`<meta name="description" content="${esperado}">`));
    assert.ok(html.includes(`<meta property="og:description" content="${esperado}">`));
    const ld = extraerJsonLd(html);
    assert.equal(ld.description, esperado);
    assert.ok(!html.includes("Sin cookies ni rastreo"));
  }
});
