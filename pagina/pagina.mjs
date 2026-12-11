// Pieza sin dependencias que arma la página de un negocio como un solo archivo HTML.
// Corre en Node y en el navegador. Limpia y escapa todo lo que escribe el usuario,
// arma JSON-LD LocalBusiness (con horario especial y productos) y etiquetas Open Graph.

const CONTROLES = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g;
const INVISIBLES = /[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

export const LIMITES = {
  nombre: 60,
  giro: 50,
  ciudad: 60,
  frase: 160,
  horario: 180,
  horarioFestivos: 200,
  direccion: 180,
  url: 500,
  productoNombre: 70,
  productoNota: 120,
  productosMax: 8,
  festivosMax: 12,
};

export const PALETAS = {
  panaderia: {
    etiqueta: "Panadería cálida",
    heroFondo: "#6B2710",
    heroTinta: "#FFFFFF",
    heroSub: "#F6E6DA",
    acento: "#8C3312",
    acentoOscuro: "#6B2710",
    tinta: "#221814",
    sec: "#524139",
    superficie: "#F5F2EE",
    borde: "#E5DDD5",
    festivoFondo: "#FDF4EC",
    festivoBorde: "#E4C3A8",
    tema: "#6B2710",
    tituloSerif: true,
  },
  azul: {
    etiqueta: "Azul sobrio",
    heroFondo: "#0A4A8C",
    heroTinta: "#FFFFFF",
    heroSub: "#DCEBFA",
    acento: "#0A5FB4",
    acentoOscuro: "#074584",
    tinta: "#1A2332",
    sec: "#435166",
    superficie: "#F3F6F9",
    borde: "#D8E0EA",
    festivoFondo: "#EDF4FB",
    festivoBorde: "#BDD6F2",
    tema: "#0A4A8C",
    tituloSerif: false,
  },
  verde: {
    etiqueta: "Verde mercado",
    heroFondo: "#144D2D",
    heroTinta: "#FFFFFF",
    heroSub: "#DDF2E5",
    acento: "#1A6B3C",
    acentoOscuro: "#124D2B",
    tinta: "#17241C",
    sec: "#3D5245",
    superficie: "#F2F6F3",
    borde: "#D5E2D9",
    festivoFondo: "#ECF6EF",
    festivoBorde: "#B8D9C3",
    tema: "#144D2D",
    tituloSerif: false,
  },
  grafito: {
    etiqueta: "Grafito y barro",
    heroFondo: "#1F242D",
    heroTinta: "#FFFFFF",
    heroSub: "#DDE2EA",
    acento: "#A13815",
    acentoOscuro: "#7E2A0E",
    tinta: "#1B1F26",
    sec: "#4B5360",
    superficie: "#F4F5F7",
    borde: "#DDE0E6",
    festivoFondo: "#FBF2EE",
    festivoBorde: "#E5C3B6",
    tema: "#1F242D",
    tituloSerif: true,
  },
};

function sinSurrogadosSueltos(texto) {
  let limpio = "";
  for (const ch of texto) {
    const c = ch.charCodeAt(0);
    if (ch.length === 1 && c >= 0xd800 && c <= 0xdfff) continue;
    limpio += ch;
  }
  return limpio;
}

function grafemas(texto) {
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const out = [];
    for (const s of new Intl.Segmenter("es", { granularity: "grapheme" }).segment(texto)) out.push(s.segment);
    return out;
  }
  return Array.from(texto);
}

/** Texto limpio de un renglón, sin controles ni caracteres invisibles, recortado a `limite` letras. */
export function limpiarTexto(valor, limite) {
  let t = sinSurrogadosSueltos(String(valor == null ? "" : valor));
  t = t.replace(CONTROLES, " ").replace(INVISIBLES, "").replace(/\s+/g, " ").trim();
  if (limite) {
    const g = grafemas(t);
    if (g.length > limite) t = g.slice(0, limite).join("").trim();
  }
  return t;
}

/** Escapa texto para HTML y atributos. */
export function escaparHtml(valor) {
  return String(valor == null ? "" : valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Serializa JSON-LD de forma segura para ir dentro de <script type="application/ld+json">. */
export function serializarJsonLd(objeto) {
  return JSON.stringify(objeto, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Codifica texto para parámetros de URL (wa.me, Google Maps). */
export function codificarUrl(texto) {
  return encodeURIComponent(String(texto)).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

/** Valida una liga externa segura: solo https://, con dominio, sin espacios, comillas ni usuario. */
export function limpiarUrlSegura(valor, limite = LIMITES.url) {
  const t = String(valor == null ? "" : valor).trim();
  if (!t || t.length > limite) return "";
  if (/[\s<>"'`\\]/.test(t)) return "";
  let u;
  try {
    u = new URL(t);
  } catch {
    return "";
  }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return "";
  return u.href;
}

/** Valida la ruta de una foto opcional: https:// o ruta relativa limpia a jpg/jpeg/png/webp/avif (nunca base64/data:). */
export function limpiarUrlFoto(valor) {
  const t = String(valor == null ? "" : valor).trim();
  if (!t || t.length > LIMITES.url) return "";
  if (/^data:/i.test(t) || /[\s<>"'`\\]/.test(t)) return "";
  if (/^https:\/\//i.test(t)) return limpiarUrlSegura(t);
  if (/^(?:\.?\/)?[a-zA-Z0-9][a-zA-Z0-9._/-]*\.(?:jpe?g|png|webp|avif)$/i.test(t) && !t.includes("..")) {
    return t;
  }
  return "";
}

/** Lada del país: 1 a 3 dígitos, 52 por defecto (México). */
export function limpiarLada(valor) {
  const d = String(valor == null ? "" : valor).replace(/\D/g, "");
  return d.length >= 1 && d.length <= 3 ? d : "52";
}

/** Normaliza un teléfono/WhatsApp a dígitos con lada (ej. 522220000000) o vacío si no es válido. */
export function normalizarWhatsApp(valor, lada = "52") {
  const l = limpiarLada(lada);
  let d = String(valor == null ? "" : valor).replace(/\D/g, "");
  if (l === "52") {
    if (d.length === 15 && d.startsWith("00521")) d = d.slice(5);
    else if (d.length === 14 && d.startsWith("0052")) d = d.slice(4);
    else if (d.length === 13 && (d.startsWith("521") || d.startsWith("044") || d.startsWith("045"))) d = d.slice(3);
    else if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
    return d.length === 10 ? "52" + d : "";
  }
  if (d.startsWith("00" + l)) d = d.slice(2 + l.length);
  else if (d.startsWith(l) && d.length - l.length >= 8) d = d.slice(l.length);
  return d.length >= 7 && d.length <= 12 ? l + d : "";
}

/** Formatea un número con lada para lectura humana (ej. 522220000000 -> 222 000 0000). */
export function formatoTelefonoLegible(numeroConLada, lada = "52") {
  const d = String(numeroConLada == null ? "" : numeroConLada).replace(/\D/g, "");
  const l = limpiarLada(lada);
  if (l === "52" && d.length === 12 && d.startsWith("52")) {
    const loc = d.slice(2);
    if (loc.startsWith("55") || loc.startsWith("33") || loc.startsWith("81")) {
      return `${loc.slice(0, 2)} ${loc.slice(2, 6)} ${loc.slice(6)}`;
    }
    return `${loc.slice(0, 3)} ${loc.slice(3, 6)} ${loc.slice(6)}`;
  }
  return d ? `+${d}` : "";
}

/** Lee un precio escrito por el usuario («12», «$280.00», «1,250.50») a centavos o NaN. */
export function leerPrecioCentavos(valor) {
  let t = String(valor == null ? "" : valor).replace(/[\s$]/g, "");
  if (!t) return NaN;
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, "");
  else if (/^\d*,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  if (!/^\d*\.?\d*$/.test(t) || t === "." || t.length > 10) return NaN;
  const [entero, dec = ""] = t.split(".");
  const c = Number(entero || "0") * 100 + Math.round(Number((dec + "000").slice(0, 3)) / 10);
  return c > 0 ? c : NaN;
}

/** Formatea centavos como precio de catálogo: 1200 -> «$12», 1250 -> «$12.50», 120000 -> «$1,200». */
export function formatoPrecioCatalogo(centavos) {
  const c = Math.round(Math.abs(Number(centavos) || 0));
  const entero = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const resto = c % 100;
  return resto === 0 ? `$${entero}` : `$${entero}.${String(resto).padStart(2, "0")}`;
}

/** Convierte un nombre de negocio en una base segura para archivos (ej. panaderia-san-jose). */
export function slugNegocio(nombre) {
  const base = limpiarTexto(nombre, 60)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "mi-negocio";
}

/** Nombre de archivo .zip seguro para descarga (ej. panaderia-san-jose.zip). */
export function nombreArchivoZip(nombre) {
  return slugNegocio(nombre) + ".zip";
}

/** Nombre de archivo .html seguro (ej. panaderia-san-jose.html). */
export function nombreArchivoPagina(nombre) {
  return slugNegocio(nombre) + ".html";
}

/**
 * Extrae únicamente nombre (`n`) y liga de reseñas (`r`) (más lada `l` si viene) de una liga
 * de la app de tickets (`https://anotado.ai/tickets/app/?…` o `?n=…`).
 * Ignora cobro (CLABE, titular, liga de cobro) y factura, que viven en el ticket por WhatsApp.
 */
export function leerLigaAppTickets(texto) {
  const bruto = String(texto == null ? "" : texto).trim();
  if (!bruto) {
    return { ok: false, datos: {}, campos: [], aviso: "Pega la liga de tu app de tickets para llenar los datos." };
  }
  let q;
  try {
    if (bruto.startsWith("?")) {
      q = new URLSearchParams(bruto);
    } else {
      const u = new URL(bruto);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        return { ok: false, datos: {}, campos: [], aviso: "Esa liga no parece de tu app de tickets." };
      }
      q = u.searchParams;
    }
  } catch {
    return { ok: false, datos: {}, campos: [], aviso: "Revisa que hayas pegado la liga completa de tu app." };
  }

  const datos = {};
  const campos = [];
  const nombre = limpiarTexto(q.get("n"), LIMITES.nombre);
  if (nombre) { datos.nombre = nombre; campos.push("nombre"); }
  const ligaResenas = limpiarUrlSegura(q.get("r"));
  if (ligaResenas) { datos.ligaResenas = ligaResenas; campos.push("liga de reseñas"); }
  const lada = q.get("l") ? limpiarLada(q.get("l")) : "";
  if (lada) datos.lada = lada;

  if (!campos.length) {
    return { ok: false, datos: {}, campos: [], aviso: "Esa liga no trae el nombre ni la liga de reseñas de tu negocio." };
  }
  const listaTexto = campos.length === 2 ? `${campos[0]} y ${campos[1]}` : campos[0];
  return {
    ok: true,
    datos,
    campos,
    aviso: `Listo: se llenaron ${listaTexto} desde tu app.`,
  };
}

// --- Conversión de horarios escritos en español de México y renglones de días festivos ---

const DIAS_ORDEN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DIAS_UTC = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DIAS_ES_LABEL = {
  Monday: "lunes",
  Tuesday: "martes",
  Wednesday: "miércoles",
  Thursday: "jueves",
  Friday: "viernes",
  Saturday: "sábado",
  Sunday: "domingo",
};
const MAPA_DIAS = {
  lunes: 0, lun: 0,
  martes: 1, mar: 1,
  miercoles: 2, mier: 2, mie: 2,
  jueves: 3, jue: 3,
  viernes: 4, vie: 4,
  sabados: 5, sabado: 5, sab: 5,
  domingos: 6, domingo: 6, dom: 6,
};
const MAPA_MESES = {
  enero: 1, ene: 1,
  febrero: 2, feb: 2,
  marzo: 3, mar: 3,
  abril: 4, abr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6,
  julio: 7, jul: 7,
  agosto: 8, ago: 8,
  septiembre: 9, sep: 9, sept: 9,
  octubre: 10, oct: 10,
  noviembre: 11, nov: 11,
  diciembre: 12, dic: 12,
};
const MESES_NOMBRE = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function normalizarSinAcentos(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function formatoHora24(h, m = "00", ampm = "", permitir24 = false) {
  let hora = Number(h);
  const min = Number(m || 0);
  if (Number.isNaN(hora) || Number.isNaN(min) || min < 0 || min > 59) return "";
  const suf = ampm.toLowerCase();
  if (suf === "pm") {
    if (hora < 1 || hora > 12) return "";
    if (hora < 12) hora += 12;
  } else if (suf === "am") {
    if (hora < 1 || hora > 12) return "";
    if (hora === 12) hora = 0;
  } else if (permitir24 && hora === 24 && min === 0) {
    return "23:59";
  }
  if (hora < 0 || hora > 23) return "";
  return `${String(hora).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Normaliza una hora tipo «7:00», «07:00» o «6:30 pm» a formato 24 h «HH:MM». */
export function normalizarHora(valor) {
  const t = String(valor == null ? "" : valor).trim();
  if (!t) return "";
  const m = t.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (!m) return "";
  return formatoHora24(m[1], m[2], m[3] || "");
}

/** Valida una fecha ISO «YYYY-MM-DD» verificando que exista en el calendario. */
export function validarFechaIso(valor) {
  const t = String(valor == null ? "" : valor).trim();
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (anio < 2020 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return "";
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return "";
  return t;
}

/** Convierte «2026-12-24» en «24 de diciembre» y «2027-01-01» en «1 de enero». */
export function formatearFechaCortaEs(iso) {
  const valida = validarFechaIso(iso);
  if (!valida) return "";
  const [, , mes, dia] = valida.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return `${Number(dia)} de ${MESES_NOMBRE[Number(mes)]}`;
}

/** Formatea «07:00» como «7:00» y «18:00» como «18:00» para lectura humana. */
export function formatearHoraLegible(hhmm) {
  const h = normalizarHora(hhmm);
  if (!h) return "";
  const [horas, minutos] = h.split(":");
  return `${Number(horas)}:${minutos}`;
}

/** Devuelve el día de la semana de schema.org (ej. "Thursday") para una fecha ISO «YYYY-MM-DD». */
function diaSemanaDeIso(iso) {
  const valida = validarFechaIso(iso);
  if (!valida) return "";
  const [anio, mes, dia] = valida.split("-").map(Number);
  return DIAS_UTC[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()];
}

/**
 * Busca la hora de apertura habitual inequívoca correspondiente al día de la semana de `iso`.
 * Nunca presta la apertura de otro día ni inventa un respaldo como "08:00".
 */
export function aperturaParaFecha(iso, horariosRegulares = []) {
  const dia = diaSemanaDeIso(iso);
  if (!dia || !Array.isArray(horariosRegulares)) return "";
  const coincidencias = [];
  for (const spec of horariosRegulares) {
    if (!spec || !spec.opens) continue;
    const d = spec.dayOfWeek;
    if (d === dia || (Array.isArray(d) && d.includes(dia))) {
      coincidencias.push(spec.opens);
    }
  }
  return coincidencias.length === 1 ? coincidencias[0] : "";
}

function expandirRangoDias(iniClave, finClave) {
  const ini = MAPA_DIAS[iniClave];
  const fin = MAPA_DIAS[finClave];
  if (ini === undefined || fin === undefined) return [];
  const out = [];
  let i = ini;
  for (let pasos = 0; pasos < 7; pasos++) {
    out.push(DIAS_ORDEN[i]);
    if (i === fin) break;
    i = (i + 1) % 7;
  }
  return out;
}

const PATRON_DIA = "(?:lunes|lun|martes|mar|miercoles|mier|mie|jueves|jue|viernes|vie|sabados|sabado|sab|domingos|domingo|dom)";
const RE_ALL_24_7 = /^(?:abiertos?\s+)?24\s*\/\s*7\b/;
const RE_DIA_TODOS = /^(?:(?:de\s+)?todos\s+los\s+dias|toda\s+la\s+semana|diariamente|diario)\b/;
const RE_DIA_RANGO = new RegExp(`^(?:de\\s+)?(${PATRON_DIA})\\s*(?:a|-|al|hasta(?:\\s+el)?)\\s*(${PATRON_DIA})\\b`);
const RE_DIA_UNO = new RegExp(`^(?:(?:los|el)\\s+)?(${PATRON_DIA})\\b`);
const RE_HORA_24 = /^(?:(?:abiertos?\s+)?(?:las\s+)?24\s*(?:horas|hrs|hs|h)\b)/;
const RE_HORA_RANGO = /^(?:(?:de|desde)\s+(?:las\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*(?:horas|hrs|hs|h)\b)?\s*(?:a|-|hasta(?:\s+las)?)\s*(?:las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*(?:horas|hrs|hs|h)\b)?/;
const RE_CERRADO = /^(?:cerrad[oa]s?|no\s+abrimos|no\s+se\s+abre|descansamos|descanso)\b/;
const RE_CONECTOR = /^(?:y|e|de|del|las|los|la|el|abiertos?|abrimos|horario|corrido)\b/;

function prepararTextoHorario(texto) {
  return normalizarSinAcentos(texto)
    .replace(/\ba\s*\.\s*m\s*\./g, " am ")
    .replace(/\bp\s*\.\s*m\s*\./g, " pm ")
    .replace(/\b(hrs|hs|h)\./g, "$1 ")
    .replace(/\b(lun|mar|mier|mie|jue|vie|sab|dom)\./g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizarSegmentoHorario(seg) {
  const tokens = [];
  let pos = 0;
  while (pos < seg.length) {
    const resto = seg.slice(pos);
    let m;
    if ((m = resto.match(/^\s+/))) {
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(/^[,:/&]+/))) {
      tokens.push({ tipo: "SEP", raw: m[0] });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_ALL_24_7))) {
      tokens.push({ tipo: "ALL_24_7" });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_DIA_TODOS))) {
      tokens.push({ tipo: "DAYS", dias: [...DIAS_ORDEN] });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_DIA_RANGO))) {
      tokens.push({ tipo: "DAYS", dias: expandirRangoDias(m[1], m[2]) });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_DIA_UNO))) {
      tokens.push({ tipo: "DAYS", dias: [DIAS_ORDEN[MAPA_DIAS[m[1]]]] });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_HORA_24))) {
      tokens.push({ tipo: "TIME", opens: "00:00", closes: "23:59", es24h: true, h1: 0, suf1: "", suf2: "" });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_HORA_RANGO))) {
      const suf1 = (m[3] || "").toLowerCase();
      const suf2 = (m[6] || "").toLowerCase();
      const opens = formatoHora24(m[1], m[2], suf1, false);
      const closes = formatoHora24(m[4], m[5], suf2, true);
      if (!opens || !closes || opens === closes) {
        tokens.push({ tipo: "UNKNOWN", raw: m[0] });
      } else {
        tokens.push({ tipo: "TIME", opens, closes, es24h: false, h1: Number(m[1]), m1: m[2] || "00", suf1, suf2 });
      }
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_CERRADO))) {
      tokens.push({ tipo: "CLOSED" });
      pos += m[0].length;
      continue;
    }
    if ((m = resto.match(RE_CONECTOR))) {
      tokens.push({ tipo: "FILLER", raw: m[0] });
      pos += m[0].length;
      continue;
    }
    m = resto.match(/^[^\s,;.|:/&]+/);
    const raw = m ? m[0] : resto.slice(0, 1);
    tokens.push({ tipo: "UNKNOWN", raw });
    pos += raw.length;
  }
  return tokens;
}

function formatearListaDiasEs(dias) {
  const ordenados = DIAS_ORDEN.filter((d) => dias.includes(d));
  if (ordenados.length === 7) return "todos los días";
  if (ordenados.length === 1) return DIAS_ES_LABEL[ordenados[0]];
  if (ordenados.length === 2) return `${DIAS_ES_LABEL[ordenados[0]]} y ${DIAS_ES_LABEL[ordenados[1]]}`;
  const indices = ordenados.map((d) => DIAS_ORDEN.indexOf(d));
  let consecutivo = true;
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] !== indices[i - 1] + 1) { consecutivo = false; break; }
  }
  if (consecutivo) {
    return `${DIAS_ES_LABEL[ordenados[0]]} a ${DIAS_ES_LABEL[ordenados[ordenados.length - 1]]}`;
  }
  const nombres = ordenados.map((d) => DIAS_ES_LABEL[d]);
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/** Arma una lectura legible en español de lo que Google verá en el JSON-LD del horario. */
export function formatearLecturaHorarioGoogle(analisis) {
  if (!analisis || !analisis.ok) return "";
  const porDia = new Map();
  for (const spec of analisis.specs || []) {
    const dias = Array.isArray(spec.dayOfWeek) ? spec.dayOfWeek : [spec.dayOfWeek];
    for (const d of dias) {
      if (!porDia.has(d)) porDia.set(d, []);
      porDia.get(d).push({ opens: spec.opens, closes: spec.closes });
    }
  }
  for (const d of analisis.cerrados || []) {
    if (!porDia.has(d)) porDia.set(d, "CERRADO");
  }

  const grupos = [];
  const indiceFirma = new Map();
  for (const d of DIAS_ORDEN) {
    if (!porDia.has(d)) continue;
    const val = porDia.get(d);
    const firma = val === "CERRADO"
      ? "CERRADO"
      : val.map((t) => `${t.opens}-${t.closes}`).join("|");
    if (!indiceFirma.has(firma)) {
      indiceFirma.set(firma, grupos.length);
      grupos.push({ dias: [d], val });
    } else {
      grupos[indiceFirma.get(firma)].dias.push(d);
    }
  }
  if (!grupos.length) return "";
  const frases = grupos.map((g) => {
    const diasTxt = formatearListaDiasEs(g.dias);
    if (g.val === "CERRADO") return `${diasTxt} cerrado`;
    if (g.val.length === 1 && g.val[0].opens === "00:00" && g.val[0].closes === "23:59") {
      return `${diasTxt} las 24 horas`;
    }
    const turnos = g.val
      .map((t) => `${formatearHoraLegible(t.opens)} a ${formatearHoraLegible(t.closes)}`)
      .join(" y de ");
    return `${diasTxt} de ${turnos}`;
  });
  const unido = frases.join("; ");
  return unido.charAt(0).toUpperCase() + unido.slice(1);
}

/**
 * Analiza completamente un horario habitual en español de México.
 * Consume todos los días y todos los turnos; si alguna parte no se entiende, devuelve ok: false.
 */
export function analizarHorarioRegular(texto) {
  const limpio = limpiarTexto(texto, LIMITES.horario);
  if (!limpio) {
    return { ok: false, specs: [], cerrados: [], noLeido: [], resumenGoogle: "" };
  }
  const norm = prepararTextoHorario(limpio);
  const segmentos = norm.split(/[;.\n|]+/).map((s) => s.trim()).filter(Boolean);
  const clausulas = [];
  const noLeido = [];

  for (const seg of segmentos) {
    const tokens = tokenizarSegmentoHorario(seg);
    if (tokens.some((t) => t.tipo === "UNKNOWN")) {
      noLeido.push(seg);
      continue;
    }
    const segClausulas = [];
    let actual = { dias: [], tiempos: [], cerrado: false };
    let errorSeg = false;

    const volcar = () => {
      if (actual.dias.length || actual.tiempos.length || actual.cerrado) {
        segClausulas.push(actual);
        actual = { dias: [], tiempos: [], cerrado: false };
      }
    };

    for (const tok of tokens) {
      if (tok.tipo === "SEP" || tok.tipo === "FILLER") continue;
      if (tok.tipo === "ALL_24_7") {
        volcar();
        segClausulas.push({
          dias: [...DIAS_ORDEN],
          tiempos: [{ opens: "00:00", closes: "23:59", es24h: true }],
          cerrado: false,
        });
        continue;
      }
      if (tok.tipo === "DAYS") {
        if (actual.tiempos.length > 0 || (actual.cerrado && actual.dias.length > 0)) {
          volcar();
        }
        actual.dias.push(...tok.dias);
        continue;
      }
      if (tok.tipo === "TIME") {
        if (actual.cerrado) {
          errorSeg = true;
          break;
        }
        // Si es segundo turno con «pm» al cierre (ej. «de 9 a 2 pm y de 4 a 8 pm»), ajusta apertura vespertina inequívoca
        let opens = tok.opens;
        if (!tok.es24h && !tok.suf1 && tok.suf2 === "pm" && tok.h1 < 12 && actual.tiempos.length > 0) {
          const prevCierre = Number(actual.tiempos[actual.tiempos.length - 1].closes.slice(0, 2));
          const cierreActual = Number(tok.closes.slice(0, 2));
          if (prevCierre >= 12 && tok.h1 + 12 >= prevCierre && tok.h1 + 12 < cierreActual) {
            opens = formatoHora24(tok.h1 + 12, tok.m1, "", false);
          }
        }
        actual.tiempos.push({ opens, closes: tok.closes, es24h: Boolean(tok.es24h) });
        continue;
      }
      if (tok.tipo === "CLOSED") {
        if (actual.tiempos.length > 0) {
          volcar();
        }
        actual.cerrado = true;
      }
    }
    volcar();

    if (errorSeg || !segClausulas.length) {
      noLeido.push(seg);
      continue;
    }

    let validoSeg = true;
    for (const cl of segClausulas) {
      if (!cl.dias.length) {
        if (segmentos.length === 1 && segClausulas.length === 1 && !cl.cerrado && cl.tiempos.length === 1 && cl.tiempos[0].es24h) {
          cl.dias = [...DIAS_ORDEN];
        } else {
          validoSeg = false;
          break;
        }
      }
      if (!cl.cerrado && !cl.tiempos.length) {
        validoSeg = false;
        break;
      }
      if (cl.cerrado && cl.tiempos.length) {
        validoSeg = false;
        break;
      }
    }
    if (!validoSeg) {
      noLeido.push(seg);
    } else {
      clausulas.push(...segClausulas);
    }
  }

  const specs = [];
  const vistasSpec = new Set();
  const abiertosSet = new Set();
  const cerradosSet = new Set();

  for (const cl of clausulas) {
    const diasUnicos = DIAS_ORDEN.filter((d) => cl.dias.includes(d));
    if (cl.cerrado) {
      for (const d of diasUnicos) cerradosSet.add(d);
      continue;
    }
    for (const d of diasUnicos) abiertosSet.add(d);
    for (const t of cl.tiempos) {
      const clave = `${diasUnicos.join(",")}|${t.opens}|${t.closes}`;
      if (vistasSpec.has(clave)) continue;
      vistasSpec.add(clave);
      specs.push({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: diasUnicos.length === 1 ? diasUnicos[0] : diasUnicos,
        opens: t.opens,
        closes: t.closes,
      });
    }
  }

  // Contradicción: el mismo día abierto y cerrado a la vez
  for (const d of cerradosSet) {
    if (abiertosSet.has(d)) {
      noLeido.push(`${DIAS_ES_LABEL[d]} abierto y cerrado a la vez`);
    }
  }

  const cerrados = DIAS_ORDEN.filter((d) => cerradosSet.has(d));
  const ok = noLeido.length === 0 && specs.length > 0;
  const resultado = { ok, specs, cerrados, noLeido, resumenGoogle: "" };
  resultado.resumenGoogle = ok ? formatearLecturaHorarioGoogle(resultado) : "";
  return resultado;
}

/** Convierte un horario habitual en español a entradas OpeningHoursSpecification de schema.org. */
export function parsearHorarioRegular(texto) {
  const analisis = analizarHorarioRegular(texto);
  return analisis.ok ? analisis.specs : [];
}

function extraerTodosRangosHoras(texto) {
  const re = /(?:(?:de|desde)\s+(?:las\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*(?:horas|hrs|hs|h)\b)?\s*(?:a|-|hasta(?:\s+las)?)\s*(?:las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*(?:horas|hrs|hs|h)\b)?/gi;
  const rangos = [];
  let m;
  while ((m = re.exec(texto)) !== null) {
    const opens = formatoHora24(m[1], m[2], m[3] || "", false);
    const closes = formatoHora24(m[4], m[5], m[6] || "", true);
    if (opens && closes && opens !== closes) {
      rangos.push({ opens, closes });
    }
  }
  return rangos;
}

/**
 * Convierte un horario de días festivos en texto libre a specialOpeningHoursSpecification.
 * Resuelve el año sobre el conjunto completo (enero que sigue a diciembre pasa al año siguiente),
 * nunca inventa "08:00" ni presta la apertura de otro día, admite varias franjas por fecha
 * y omite fechas con conflicto abierto/cerrado.
 */
export function parsearHorarioFestivos(
  texto,
  { anioBase = 2026, horariosRegulares = [], horarioRegular = "" } = {},
) {
  const limpio = limpiarTexto(texto, LIMITES.horarioFestivos);
  if (!limpio) return [];
  const regulares = Array.isArray(horariosRegulares) && horariosRegulares.length
    ? horariosRegulares
    : (horarioRegular ? parsearHorarioRegular(horarioRegular) : []);
  const textoNorm = normalizarSinAcentos(limpio);
  const partes = limpio.split(/[;.\n]+/).map((p) => p.trim()).filter(Boolean);
  const mesRe = "(enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|sept|sep|octubre|oct|noviembre|nov|diciembre|dic)";

  const entradas = [];
  let hayDiciembreConjunto = /\b(?:diciembre|dic)\b/.test(textoNorm);

  for (const parte of partes) {
    const s = normalizarSinAcentos(parte)
      .replace(/\ba\s*\.\s*m\s*\./g, " am ")
      .replace(/\bp\s*\.\s*m\s*\./g, " pm ");
    const cerrado = /\bcerrad[oa]s?\b/.test(s);
    const rangos = cerrado ? [] : extraerTodosRangosHoras(s);
    const hasta = !cerrado && !rangos.length
      ? s.match(/hasta\s+(?:las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
      : null;
    const cierreHasta = hasta ? formatoHora24(hasta[1], hasta[2], hasta[3] || "", true) : "";
    if (!cerrado && !rangos.length && !cierreHasta) continue;

    // Extrae fechas tipo «24 y 31 de diciembre», «1 de enero de 2027» o «25 de diciembre y 1 de enero»
    const fechas = [];
    const patronFechas = new RegExp(`(\\d{1,2}(?:\\s*(?:,|y)\\s*\\d{1,2})*)\\s+de\\s+${mesRe}(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`, "g");
    let m;
    while ((m = patronFechas.exec(s)) !== null) {
      const mes = MAPA_MESES[m[2]];
      const anioExplicito = m[3] ? Number(m[3]) : null;
      if (mes === 12) hayDiciembreConjunto = true;
      const diasNums = m[1].match(/\d{1,2}/g) || [];
      for (const dStr of diasNums) {
        const dia = Number(dStr);
        if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) {
          fechas.push({ mes, dia, anioExplicito });
        }
      }
    }
    if (fechas.length) {
      entradas.push({ fechas, cerrado, rangos, cierreHasta });
    }
  }

  const crudos = [];
  const estadoPorFecha = new Map();
  for (const ent of entradas) {
    for (const { mes, dia, anioExplicito } of ent.fechas) {
      const anio = anioExplicito || (mes === 1 && hayDiciembreConjunto ? anioBase + 1 : anioBase);
      const iso = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (!validarFechaIso(iso)) continue;
      if (!estadoPorFecha.has(iso)) estadoPorFecha.set(iso, { abierto: false, cerrado: false });
      const est = estadoPorFecha.get(iso);
      if (ent.cerrado) {
        est.cerrado = true;
        crudos.push({ iso, opens: "00:00", closes: "00:00", cerrado: true });
      } else if (ent.rangos.length) {
        est.abierto = true;
        for (const r of ent.rangos) {
          crudos.push({ iso, opens: r.opens, closes: r.closes, cerrado: false });
        }
      } else {
        const opens = aperturaParaFecha(iso, regulares);
        if (!opens || opens === ent.cierreHasta) continue;
        est.abierto = true;
        crudos.push({ iso, opens, closes: ent.cierreHasta, cerrado: false });
      }
    }
  }

  const vistos = new Set();
  const specs = [];
  for (const c of crudos) {
    const est = estadoPorFecha.get(c.iso);
    if (est && est.abierto && est.cerrado) continue;
    const clave = `${c.iso}|${c.opens}|${c.closes}|${c.cerrado ? "C" : "A"}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    specs.push({
      "@type": "OpeningHoursSpecification",
      validFrom: c.iso,
      validThrough: c.iso,
      opens: c.opens,
      closes: c.closes,
    });
  }
  return specs;
}

/**
 * Normaliza renglones estructurados de días festivos ({ fecha, abre, cierra, cerrado }).
 * Admite varias franjas por fecha, deduplica por fecha y horas completas, nunca inventa "08:00"
 * ni presta apertura de otro día, y omite fechas con conflicto abierto/cerrado.
 */
export function normalizarFestivos(lista, horariosRegulares = []) {
  if (!Array.isArray(lista)) return [];
  const prelim = [];
  const estadoPorFecha = new Map();
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const fecha = validarFechaIso(item.fecha);
    if (!fecha) continue;
    const cerrado = Boolean(item.cerrado);
    if (!estadoPorFecha.has(fecha)) estadoPorFecha.set(fecha, { abierto: false, cerrado: false });
    const est = estadoPorFecha.get(fecha);
    if (cerrado) {
      est.cerrado = true;
      prelim.push({
        fecha,
        fechaTexto: formatearFechaCortaEs(fecha),
        abre: "",
        cierra: "",
        cerrado: true,
        horarioTexto: "Cerrado",
      });
      continue;
    }
    const cierra = normalizarHora(item.cierra);
    const abre = normalizarHora(item.abre) || (cierra ? aperturaParaFecha(fecha, horariosRegulares) : "");
    if (!abre || !cierra || abre === cierra) continue;
    est.abierto = true;
    prelim.push({
      fecha,
      fechaTexto: formatearFechaCortaEs(fecha),
      abre,
      cierra,
      cerrado: false,
      horarioTexto: `${formatearHoraLegible(abre)} a ${formatearHoraLegible(cierra)}`,
    });
  }

  const salida = [];
  const vistas = new Set();
  for (const f of prelim) {
    if (salida.length >= LIMITES.festivosMax) break;
    const est = estadoPorFecha.get(f.fecha);
    if (est && est.abierto && est.cerrado) continue;
    const clave = `${f.fecha}|${f.abre}|${f.cierra}|${f.cerrado ? "C" : "A"}`;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    salida.push(f);
  }
  return salida;
}

/** Convierte renglones de días festivos en una línea legible de resumen en español. */
export function formatearFestivosTexto(festivos) {
  if (!Array.isArray(festivos) || !festivos.length) return "";
  const agrupados = [];
  const idxFecha = new Map();
  for (const f of festivos) {
    const fechaTexto = f.fechaTexto || formatearFechaCortaEs(f.fecha);
    const hora = f.cerrado ? "cerrado" : `${formatearHoraLegible(f.abre)} a ${formatearHoraLegible(f.cierra)}`;
    if (!idxFecha.has(f.fecha)) {
      idxFecha.set(f.fecha, agrupados.length);
      agrupados.push({ fechaTexto, horas: [hora] });
    } else {
      agrupados[idxFecha.get(f.fecha)].horas.push(hora);
    }
  }
  return agrupados.map((g) => `${g.fechaTexto}: ${g.horas.join(" y ")}`).join("; ");
}

function unirListaEs(items) {
  if (!items.length) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} y ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * Valida los datos antes de descargar o publicar la página del negocio.
 * Bloquea cualquier campo del ejemplo, obligatorios faltantes, WhatsApp o precios inválidos,
 * horarios que no se pudieron interpretar completos y festivos incompletos o en conflicto.
 */
export function validarParaPublicar(entrada = {}, { camposEjemplo = [] } = {}) {
  const e = entrada && typeof entrada === "object" ? entrada : {};
  const ejemploSet = new Set(camposEjemplo);
  const waNorm = normalizarWhatsApp(e.whatsapp, e.lada);
  if (waNorm === "522220000000") ejemploSet.add("whatsapp");
  const dirLimpia = limpiarTexto(e.direccion, LIMITES.direccion);
  if (dirLimpia && /\(direcci[oó]n de ejemplo\)/i.test(dirLimpia)) ejemploSet.add("direccion");

  const errores = [];
  const ejemplosRestantes = [];
  const marcarEjemplo = (etiqueta) => {
    if (!ejemplosRestantes.includes(etiqueta)) ejemplosRestantes.push(etiqueta);
  };

  // 1. Nombre (obligatorio)
  const nombre = limpiarTexto(e.nombre, LIMITES.nombre);
  if (!nombre) {
    errores.push({ campo: "f-nombre", tipo: "faltante", mensaje: "Escribe el nombre de tu negocio." });
  } else if (ejemploSet.has("nombre")) {
    marcarEjemplo("nombre");
    errores.push({ campo: "f-nombre", tipo: "ejemplo", mensaje: "Este nombre es del ejemplo. Cámbialo por el de tu negocio." });
  }

  // 2. Giro (opcional, pero no puede quedar del ejemplo)
  const giro = limpiarTexto(e.giro, LIMITES.giro);
  if (giro && ejemploSet.has("giro")) {
    marcarEjemplo("giro");
    errores.push({ campo: "f-giro", tipo: "ejemplo", mensaje: "Este giro es del ejemplo. Cámbialo o bórralo." });
  }

  // 3. Ciudad (obligatoria)
  const ciudad = limpiarTexto(e.ciudad, LIMITES.ciudad);
  if (!ciudad) {
    errores.push({ campo: "f-ciudad", tipo: "faltante", mensaje: "Escribe tu ciudad." });
  } else if (ejemploSet.has("ciudad")) {
    marcarEjemplo("ciudad");
    errores.push({ campo: "f-ciudad", tipo: "ejemplo", mensaje: "Esta ciudad es del ejemplo. Cámbiala por la tuya." });
  }

  // 4. Frase (opcional, pero no puede quedar del ejemplo)
  const frase = limpiarTexto(e.frase, LIMITES.frase);
  if (frase && ejemploSet.has("frase")) {
    marcarEjemplo("frase");
    errores.push({ campo: "f-frase", tipo: "ejemplo", mensaje: "Esta frase es del ejemplo. Cámbiala o bórrala." });
  }

  // 5. WhatsApp (obligatorio, 10 dígitos en México)
  if (!waNorm) {
    errores.push({
      campo: "f-whatsapp",
      tipo: "invalido",
      mensaje: "Escribe los 10 dígitos de tu WhatsApp. Tu página necesita este número para recibir pedidos.",
    });
  } else if (ejemploSet.has("whatsapp")) {
    marcarEjemplo("WhatsApp");
    errores.push({
      campo: "f-whatsapp",
      tipo: "ejemplo",
      mensaje: "Este WhatsApp es del ejemplo (222 000 0000). Cámbialo por el número de tu negocio.",
    });
  }

  // 6. Horario semanal (obligatorio e interpretable completo)
  const horario = limpiarTexto(e.horario, LIMITES.horario);
  if (!horario) {
    errores.push({ campo: "f-horario", tipo: "faltante", mensaje: "Escribe el horario de tu negocio." });
  } else if (ejemploSet.has("horario")) {
    marcarEjemplo("horario");
    errores.push({ campo: "f-horario", tipo: "ejemplo", mensaje: "Este horario es del ejemplo. Cámbialo por el de tu negocio." });
  } else {
    const analisisHorario = analizarHorarioRegular(horario);
    if (!analisisHorario.ok) {
      errores.push({
        campo: "f-horario",
        tipo: "invalido",
        mensaje: "No pude leer todo tu horario. Escribe cada turno con sus días, por ejemplo: Lunes a sábado de 9:00 a 14:00 y de 16:00 a 19:00",
      });
    }
  }

  // 7. Días festivos (sin inventar apertura, sin conflictos abierto/cerrado)
  const listaFest = Array.isArray(e.festivos) ? e.festivos : [];
  const abiertasPorFecha = new Map();
  const cerradasPorFecha = new Map();
  for (let idx = 0; idx < listaFest.length; idx++) {
    const f = listaFest[idx];
    if (!f || typeof f !== "object") continue;
    const n = f.indice || idx + 1;
    const fechaRaw = String(f.fecha || "").trim();
    const abreRaw = String(f.abre || "").trim();
    const cierraRaw = String(f.cierra || "").trim();
    const cerrado = Boolean(f.cerrado);
    const hayAlgo = Boolean(abreRaw || cierraRaw || cerrado);
    if (!fechaRaw && hayAlgo) {
      errores.push({
        campo: `f-fest-${n}-fecha`,
        grupoCampo: `f-fest-${n}`,
        tipo: "invalido",
        mensaje: "Elige una fecha para este día festivo o borra sus horas.",
      });
      continue;
    }
    if (!fechaRaw) continue;
    if (!validarFechaIso(fechaRaw)) {
      errores.push({
        campo: `f-fest-${n}-fecha`,
        grupoCampo: `f-fest-${n}`,
        tipo: "invalido",
        mensaje: "Elige una fecha válida para este día festivo.",
      });
      continue;
    }
    if (cerrado) {
      if (!cerradasPorFecha.has(fechaRaw)) cerradasPorFecha.set(fechaRaw, []);
      cerradasPorFecha.get(fechaRaw).push(n);
      continue;
    }
    if (!abreRaw && cierraRaw) {
      errores.push({
        campo: `f-fest-${n}-abre`,
        grupoCampo: `f-fest-${n}`,
        tipo: "faltante",
        mensaje: "¿A qué hora abres ese día?",
      });
      continue;
    }
    if (abreRaw && !cierraRaw) {
      errores.push({
        campo: `f-fest-${n}-cierra`,
        grupoCampo: `f-fest-${n}`,
        tipo: "faltante",
        mensaje: "¿A qué hora cierras ese día?",
      });
      continue;
    }
    if (abreRaw && cierraRaw) {
      const abreNorm = normalizarHora(abreRaw);
      const cierraNorm = normalizarHora(cierraRaw);
      if (!abreNorm) {
        errores.push({
          campo: `f-fest-${n}-abre`,
          grupoCampo: `f-fest-${n}`,
          tipo: "invalido",
          mensaje: "¿A qué hora abres ese día?",
        });
        continue;
      }
      if (!cierraNorm) {
        errores.push({
          campo: `f-fest-${n}-cierra`,
          grupoCampo: `f-fest-${n}`,
          tipo: "invalido",
          mensaje: "¿A qué hora cierras ese día?",
        });
        continue;
      }
      if (abreNorm === cierraNorm) {
        errores.push({
          campo: `f-fest-${n}-cierra`,
          grupoCampo: `f-fest-${n}`,
          tipo: "invalido",
          mensaje: "La hora de apertura y cierre no pueden ser iguales.",
        });
        continue;
      }
      if (!abiertasPorFecha.has(fechaRaw)) abiertasPorFecha.set(fechaRaw, []);
      abiertasPorFecha.get(fechaRaw).push(n);
    }
  }
  for (const [fecha, filasCerradas] of cerradasPorFecha.entries()) {
    if (abiertasPorFecha.has(fecha)) {
      const n = Math.max(filasCerradas[0], abiertasPorFecha.get(fecha)[0]);
      errores.push({
        campo: `f-fest-${n}-fecha`,
        grupoCampo: `f-fest-${n}`,
        tipo: "conflicto",
        mensaje: `El ${formatearFechaCortaEs(fecha)} está marcado como cerrado y abierto a la vez. Corrige uno de los dos renglones.`,
      });
    }
  }

  // 8. Productos (cada producto capturado necesita precio válido; ninguno puede quedar del ejemplo)
  const listaProds = Array.isArray(e.productos) ? e.productos : [];
  for (let idx = 0; idx < listaProds.length; idx++) {
    const p = listaProds[idx];
    if (!p || typeof p !== "object") continue;
    const n = p.indice || idx + 1;
    const pNombre = limpiarTexto(p.nombre, LIMITES.productoNombre);
    const pPrecio = String(p.precio == null ? "" : p.precio).trim();
    const pNota = limpiarTexto(p.nota, LIMITES.productoNota);
    if (!pNombre && (pPrecio || pNota)) {
      errores.push({
        campo: `f-p${n}-nombre`,
        tipo: "faltante",
        mensaje: "Escribe el nombre del producto o borra su precio y nota.",
      });
      continue;
    }
    if (!pNombre) continue;
    if (ejemploSet.has(`p${n}`)) {
      marcarEjemplo("productos");
      errores.push({
        campo: `f-p${n}-nombre`,
        tipo: "ejemplo",
        mensaje: "Este producto es del ejemplo. Cámbialo o bórralo.",
      });
    }
    if (Number.isNaN(leerPrecioCentavos(pPrecio))) {
      errores.push({
        campo: `f-p${n}-precio`,
        tipo: "invalido",
        mensaje: "Escribe el precio en pesos, por ejemplo 180 o 180.50.",
      });
    }
  }

  // 9. Dirección (opcional, pero no puede quedar del ejemplo)
  if (dirLimpia && ejemploSet.has("direccion")) {
    marcarEjemplo("dirección");
    errores.push({
      campo: "f-direccion",
      tipo: "ejemplo",
      mensaje: "Esta dirección es del ejemplo. Cámbiala o bórrala.",
    });
  }

  // 10. Liga de reseñas (opcional, pero si viene debe ser https:// válida y no del ejemplo)
  const resenasRaw = String(e.ligaResenas == null ? "" : e.ligaResenas).trim();
  if (resenasRaw) {
    if (ejemploSet.has("resenas")) {
      marcarEjemplo("liga de reseñas");
      errores.push({
        campo: "f-resenas",
        tipo: "ejemplo",
        mensaje: "Esta liga de reseñas es del ejemplo. Cámbiala o bórrala.",
      });
    } else if (!limpiarUrlSegura(resenasRaw)) {
      errores.push({
        campo: "f-resenas",
        tipo: "invalido",
        mensaje: "Escribe una liga válida que empiece con https:// o déjala vacía.",
      });
    }
  }

  const mensajeEjemplo = ejemplosRestantes.length
    ? `Todavía quedan datos del ejemplo: ${unirListaEs(ejemplosRestantes)}. Cámbialos o bórralos antes de descargar.`
    : "";
  const otrosMensajes = [];
  for (const err of errores) {
    if (err.tipo !== "ejemplo" && !otrosMensajes.includes(err.mensaje)) {
      otrosMensajes.push(err.mensaje);
    }
  }
  const partesResumen = [];
  if (mensajeEjemplo) partesResumen.push(mensajeEjemplo);
  if (otrosMensajes.length) partesResumen.push(...otrosMensajes);

  return {
    ok: errores.length === 0,
    errores,
    ejemplosRestantes,
    mensajeEjemplo,
    resumen: partesResumen.join(" "),
  };
}

/** Normaliza y limpia todos los datos de entrada para generar la página del negocio. */
export function normalizarDatosPagina(entrada = {}) {
  const e = entrada && typeof entrada === "object" ? entrada : {};
  const nombre = limpiarTexto(e.nombre, LIMITES.nombre) || "Mi negocio";
  const giro = limpiarTexto(e.giro, LIMITES.giro);
  const ciudad = limpiarTexto(e.ciudad, LIMITES.ciudad);
  const frase = limpiarTexto(e.frase, LIMITES.frase);
  const lada = limpiarLada(e.lada);
  const whatsapp = normalizarWhatsApp(e.whatsapp, lada);
  const telefonoLegible = formatoTelefonoLegible(whatsapp, lada);
  const horario = limpiarTexto(e.horario, LIMITES.horario);
  const horariosRegulares = parsearHorarioRegular(horario);
  const festivos = normalizarFestivos(e.festivos, horariosRegulares);
  const horarioFestivos = festivos.length
    ? formatearFestivosTexto(festivos)
    : limpiarTexto(e.horarioFestivos, LIMITES.horarioFestivos);
  const direccion = limpiarTexto(e.direccion, LIMITES.direccion);
  const ligaMapsDirecta = limpiarUrlSegura(e.ligaMaps);
  const ligaMaps = ligaMapsDirecta || (direccion
    ? `https://www.google.com/maps/search/?api=1&query=${codificarUrl(ciudad && !direccion.toLowerCase().includes(ciudad.split(",")[0].toLowerCase()) ? `${direccion}, ${ciudad}` : direccion)}`
    : "");
  const ligaResenas = limpiarUrlSegura(e.ligaResenas);
  const paletaClave = Object.prototype.hasOwnProperty.call(PALETAS, e.paleta) ? e.paleta : "panaderia";
  const urlPagina = limpiarUrlSegura(e.urlPagina);
  const imagenOg = limpiarUrlSegura(e.imagenOg);
  const esEjemplo = Boolean(e.esEjemplo);
  const mostrarCredito = e.mostrarCredito !== false;
  const urlAnotado = limpiarUrlSegura(e.urlAnotado) || (e.urlAnotado === "/pagina/" ? "/pagina/" : "https://anotado.ai/pagina/");

  const listaBruta = Array.isArray(e.productos) ? e.productos : [];
  const productos = [];
  for (const item of listaBruta) {
    if (productos.length >= LIMITES.productosMax) break;
    if (!item || typeof item !== "object") continue;
    const pNombre = limpiarTexto(item.nombre, LIMITES.productoNombre);
    if (!pNombre) continue;
    const centavos = leerPrecioCentavos(item.precio);
    const precioValido = !Number.isNaN(centavos);
    const nota = limpiarTexto(item.nota, LIMITES.productoNota);
    const foto = limpiarUrlFoto(item.foto);
    productos.push({
      nombre: pNombre,
      centavos: precioValido ? centavos : null,
      precioTexto: precioValido ? formatoPrecioCatalogo(centavos) : "",
      precioDecimal: precioValido ? (centavos / 100).toFixed(2) : "",
      nota,
      foto,
    });
  }

  return {
    nombre,
    giro,
    ciudad,
    frase,
    lada,
    whatsapp,
    telefonoLegible,
    horario,
    horariosRegulares,
    festivos,
    horarioFestivos,
    direccion,
    ligaMaps,
    ligaResenas,
    paletaClave,
    urlPagina,
    imagenOg,
    esEjemplo,
    mostrarCredito,
    urlAnotado,
    productos,
    anioBase: Number(e.anioBase) || 2026,
  };
}

function construirDescripcionNegocio(d) {
  const partes = [];
  if (d.giro) partes.push(d.giro);
  if (d.ciudad) partes.push(`en ${d.ciudad.replace(/\.+$/, "")}`);
  let descripcion = partes.join(" ");
  if (d.frase) descripcion = descripcion ? `${descripcion.replace(/\.+$/, "")}. ${d.frase}` : d.frase;
  return descripcion;
}

/** Arma el objeto JSON-LD LocalBusiness de schema.org con horarios, festivos y catálogo de productos. */
export function construirJsonLd(datosNorm) {
  const d = datosNorm && datosNorm.paletaClave ? datosNorm : normalizarDatosPagina(datosNorm);
  const descripcion = construirDescripcionNegocio(d);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: d.nombre,
  };
  if (descripcion) jsonLd.description = descripcion;
  if (d.urlPagina) jsonLd.url = d.urlPagina;
  if (d.imagenOg) jsonLd.image = d.imagenOg;
  if (d.whatsapp) jsonLd.telephone = `+${d.whatsapp}`;

  if (d.direccion || d.ciudad) {
    const postal = { "@type": "PostalAddress", addressCountry: "MX" };
    if (d.direccion) postal.streetAddress = d.direccion;
    if (d.ciudad) postal.addressLocality = d.ciudad;
    jsonLd.address = postal;
  }

  const horarios = d.horariosRegulares && d.horariosRegulares.length
    ? d.horariosRegulares
    : parsearHorarioRegular(d.horario);
  if (horarios.length) {
    jsonLd.openingHoursSpecification = horarios;
  }

  let festivosSpec = [];
  if (d.festivos && d.festivos.length) {
    festivosSpec = d.festivos.map((f) => ({
      "@type": "OpeningHoursSpecification",
      validFrom: f.fecha,
      validThrough: f.fecha,
      opens: f.cerrado ? "00:00" : f.abre,
      closes: f.cerrado ? "00:00" : f.cierra,
    }));
  } else if (d.horarioFestivos) {
    festivosSpec = parsearHorarioFestivos(d.horarioFestivos, {
      anioBase: d.anioBase,
      horariosRegulares: horarios,
    });
  }
  if (festivosSpec.length) {
    jsonLd.specialOpeningHoursSpecification = festivosSpec;
  }

  if (d.productos.length) {
    jsonLd.hasOfferCatalog = {
      "@type": "OfferCatalog",
      name: "Lo más vendido",
      itemListElement: d.productos.map((p) => {
        const producto = { "@type": "Product", name: p.nombre };
        if (p.nota) producto.description = p.nota;
        if (p.foto && p.foto.startsWith("https://")) producto.image = p.foto;
        const oferta = {
          "@type": "Offer",
          itemOffered: producto,
        };
        if (p.precioDecimal) {
          oferta.price = p.precioDecimal;
          oferta.priceCurrency = "MXN";
        }
        return oferta;
      }),
    };
  }

  if (d.ligaResenas) {
    jsonLd.sameAs = [d.ligaResenas];
  }
  if (d.ligaMaps) {
    jsonLd.hasMap = d.ligaMaps;
  }

  return jsonLd;
}

function ligaWa(numero, mensaje) {
  const num = String(numero || "").replace(/\D/g, "");
  return `https://wa.me/${num}?text=${codificarUrl(mensaje)}`;
}

function cssPagina(p, esEjemplo) {
  const fontTitulo = p.tituloSerif
    ? `Georgia,"Iowan Old Style","Palatino Linotype",serif`
    : `system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`;
  const cssEjemplo = esEjemplo
    ? `.ejemplo-franja{background:#1A2332;color:#fff;font-size:14px;line-height:1.4;padding:10px 16px;text-align:center}\n.ejemplo-franja a{color:#9AD0FF;font-weight:700;text-underline-offset:3px}\n`
    : "";
  return `:root{--hero:${p.heroFondo};--hero-t:${p.heroTinta};--hero-s:${p.heroSub};--ac:${p.acento};--ac-o:${p.acentoOscuro};--t:${p.tinta};--sec:${p.sec};--sup:${p.superficie};--b:${p.borde};--fest-f:${p.festivoFondo};--fest-b:${p.festivoBorde};--wa:#156E39;--wa-o:#0F542B;color-scheme:light}
*{box-sizing:border-box}
html,body{margin:0;background:#fff;color:var(--t);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{font-size:17px;line-height:1.5}
img{display:block;max-width:100%}
h1,h2,h3,p,ul{margin:0}
a{color:inherit;touch-action:manipulation}
:focus-visible{outline:3px solid var(--ac);outline-offset:3px}
${cssEjemplo}.col{width:min(100% - 32px,980px);margin-inline:auto}
.hero{background:var(--hero);color:var(--hero-t);padding:34px 0 38px}
.meta{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:14.5px;font-weight:600;color:var(--hero-s);margin-bottom:10px;overflow-wrap:anywhere;min-width:0}
.meta span{overflow-wrap:anywhere;min-width:0}
.meta span+span::before{content:"·";margin-right:12px;opacity:.7}
h1,.hero h1{font-family:${fontTitulo};font-size:clamp(32px,7.5vw,50px);line-height:1.08;letter-spacing:-.02em;font-weight:700;text-wrap:balance;overflow-wrap:anywhere;min-width:0}
.frase{margin-top:12px;max-width:44ch;font-size:19px;line-height:1.42;color:var(--hero-s);text-wrap:pretty;overflow-wrap:anywhere;min-width:0}
.hero-acciones{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:12px 22px;border:0;border-radius:12px;font:700 16.5px/1.2 inherit;text-decoration:none;cursor:pointer;touch-action:manipulation;transition:background-color .15s ease}
.btn-hero-prim{background:#fff;color:var(--hero);min-width:210px}
.btn-hero-prim:hover{background:var(--sup)}
.btn-hero-sec{background:transparent;color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.65)}
.btn-hero-sec:hover{background:rgba(255,255,255,.12)}
.btn-sec{background:#fff;color:var(--ac);box-shadow:inset 0 0 0 1.5px var(--ac)}
.btn-sec:hover{background:var(--sup)}
.cuerpo{padding:32px 0 42px;display:grid;gap:28px}
.columna-izq,.columna-der{display:grid;gap:28px;align-content:start;min-width:0}
.columna-izq>section,.columna-der>section{min-width:0}
h2{font-family:${fontTitulo};font-size:24px;line-height:1.18;letter-spacing:-.015em;font-weight:700;margin-bottom:14px}
.catalogo{list-style:none;padding:0;display:grid;gap:12px;min-width:0}
.prod{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 14px;align-items:start;padding:16px 18px;border-radius:14px;background:var(--sup);border:1px solid var(--b);min-width:0}
.prod.con-foto{grid-template-columns:76px minmax(0,1fr) auto}
.prod-foto{width:76px;height:76px;border-radius:10px;object-fit:cover;background:#e5e5e5}
.prod-info{min-width:0;overflow-wrap:anywhere}
.prod-nombre{font-size:18px;font-weight:700;line-height:1.25;overflow-wrap:anywhere;min-width:0}
.prod-nota{margin-top:4px;font-size:15px;line-height:1.42;color:var(--sec);overflow-wrap:anywhere;min-width:0}
.prod-lado{display:flex;flex-direction:column;align-items:flex-end;gap:8px}
.prod-precio{font-size:21px;font-weight:700;color:var(--ac);font-variant-numeric:tabular-nums;white-space:nowrap}
.prod-pedir{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:10px;background:#fff;border:1px solid var(--b);color:var(--t);font-size:14.5px;font-weight:700;text-decoration:none;white-space:nowrap}
.prod-pedir:hover{border-color:var(--ac);color:var(--ac)}
.caja{padding:18px;border-radius:14px;background:var(--sup);border:1px solid var(--b);min-width:0}
.horario-texto{font-size:16.5px;line-height:1.5;color:var(--t);overflow-wrap:anywhere;min-width:0}
.festivos{margin-top:14px;padding:14px 16px;border-radius:12px;background:var(--fest-f);border:1px solid var(--fest-b);min-width:0}
.festivos-titulo{font-size:14px;font-weight:700;color:var(--ac);margin-bottom:8px}
.festivos-texto{font-size:15.5px;line-height:1.45;color:var(--t);overflow-wrap:anywhere;min-width:0}
.festivos-lista{list-style:none;padding:0;display:grid;gap:6px;font-size:15px;line-height:1.4}
.festivos-lista li{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding-top:6px;border-top:1px solid var(--fest-b)}
.festivos-lista li:first-child{padding-top:0;border-top:0}
.festivo-fecha{font-weight:700;color:var(--t)}
.festivo-hora{color:var(--t);font-variant-numeric:tabular-nums;text-align:right}
.festivo-cerrado{color:var(--ac);font-weight:700}
.direccion-texto{font-size:16.5px;line-height:1.5;color:var(--t);margin-bottom:14px;overflow-wrap:anywhere;min-width:0}
.pie{padding:22px 0 max(28px,env(safe-area-inset-bottom));border-top:1px solid var(--b);font-size:14.5px;color:var(--sec);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 20px;overflow-wrap:anywhere;min-width:0}
.pie>*{overflow-wrap:anywhere;min-width:0}
.pie strong{color:var(--t)}
.pie-liga{display:inline-flex;align-items:center;min-height:44px;color:var(--ac);font-weight:600;text-underline-offset:3px}
.pie-credito{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
@media (max-width:479px){
  .hero-acciones{display:grid;grid-template-columns:1fr}
  .hero-acciones .btn{width:100%}
  .prod{grid-template-columns:minmax(0,1fr)}
  .prod.con-foto{grid-template-columns:68px minmax(0,1fr)}
  .prod-foto{width:68px;height:68px}
  .prod-lado{grid-column:1/-1;flex-direction:row;align-items:center;justify-content:space-between;padding-top:4px;border-top:1px solid var(--b)}
}
@media (min-width:860px){
  .hero{padding:48px 0 52px}
  .cuerpo{padding:44px 0 56px}
  .cuerpo-dos{grid-template-columns:minmax(0,1.25fr) minmax(0,.85fr);gap:36px;align-items:start}
}
@media (prefers-reduced-motion:reduce){.btn{transition:none}}`;
}

/**
 * Genera el archivo HTML completo de la página de un negocio.
 * Un solo archivo, sin cookies ni rastreo, con CSS interno, JSON-LD LocalBusiness y Open Graph.
 */
export function generarPaginaNegocio(entrada = {}) {
  const d = normalizarDatosPagina(entrada);
  const paleta = PALETAS[d.paletaClave];
  const jsonLd = construirJsonLd(d);

  const tituloPagina = d.ciudad ? `${d.nombre} · ${d.ciudad}` : d.nombre;
  const descripcion = construirDescripcionNegocio(d) || `${d.nombre}: productos, horario y pedidos por WhatsApp.`;

  const mensajePedidoGeneral = `Hola ${d.nombre}, vi su página y me gustaría hacer un pedido.`;
  const waGeneral = d.whatsapp ? ligaWa(d.whatsapp, mensajePedidoGeneral) : "";

  const franjaEjemplo = d.esEjemplo
    ? `<div class="ejemplo-franja">Página de ejemplo hecha con <a href="${escaparHtml(d.urlAnotado)}">Anotado: IA para Negocios</a>. Los datos de contacto son ficticios.</div>\n`
    : "";

  const metaItems = [];
  if (d.giro) metaItems.push(`<span>${escaparHtml(d.giro)}</span>`);
  if (d.ciudad) metaItems.push(`<span>${escaparHtml(d.ciudad)}</span>`);

  const heroBotones = [];
  if (waGeneral) {
    heroBotones.push(`<a class="btn btn-hero-prim" href="${escaparHtml(waGeneral)}" target="_blank" rel="noopener noreferrer">Pide por WhatsApp</a>`);
  }
  if (d.ligaMaps) {
    heroBotones.push(`<a class="btn btn-hero-sec" href="${escaparHtml(d.ligaMaps)}" target="_blank" rel="noopener noreferrer">Cómo llegar</a>`);
  }

  let bloqueProductos = "";
  if (d.productos.length) {
    const itemsHtml = d.productos.map((p) => {
      const msgProd = `Hola ${d.nombre}, quiero pedir: ${p.nombre}${p.precioTexto ? ` (${p.precioTexto})` : ""}.`;
      const fotoHtml = p.foto
        ? `<img class="prod-foto" src="${escaparHtml(p.foto)}" alt="${escaparHtml(p.nombre)}" loading="lazy" width="76" height="76">`
        : "";
      const notaHtml = p.nota ? `<p class="prod-nota">${escaparHtml(p.nota)}</p>` : "";
      const precioHtml = p.precioTexto ? `<span class="prod-precio">${escaparHtml(p.precioTexto)}</span>` : "";
      const pedirHtml = d.whatsapp
        ? `<a class="prod-pedir" href="${escaparHtml(ligaWa(d.whatsapp, msgProd))}" target="_blank" rel="noopener noreferrer" aria-label="Pedir ${escaparHtml(p.nombre)} por WhatsApp">Pedir</a>`
        : "";
      return `<li class="prod${p.foto ? " con-foto" : ""}">${fotoHtml}<div class="prod-info"><h3 class="prod-nombre">${escaparHtml(p.nombre)}</h3>${notaHtml}</div><div class="prod-lado">${precioHtml}${pedirHtml}</div></li>`;
    }).join("\n");
    bloqueProductos = `<section aria-labelledby="sec-productos"><h2 id="sec-productos">Lo más vendido</h2><ul class="catalogo">\n${itemsHtml}\n</ul></section>`;
  }

  let bloqueHorario = "";
  if (d.horario || d.festivos.length || d.horarioFestivos) {
    const regularHtml = d.horario
      ? `<p class="horario-texto">${escaparHtml(d.horario)}</p>`
      : "";
    let festivosHtml = "";
    if (d.festivos.length) {
      const agrupados = [];
      const idxFecha = new Map();
      for (const f of d.festivos) {
        if (!idxFecha.has(f.fecha)) {
          idxFecha.set(f.fecha, agrupados.length);
          agrupados.push({ fechaTexto: f.fechaTexto, cerrado: f.cerrado, horas: [f.horarioTexto] });
        } else {
          agrupados[idxFecha.get(f.fecha)].horas.push(f.horarioTexto);
        }
      }
      const filas = agrupados.map((g) => {
        const claseHora = g.cerrado ? "festivo-hora festivo-cerrado" : "festivo-hora";
        return `<li><span class="festivo-fecha">${escaparHtml(g.fechaTexto)}</span><span class="${claseHora}">${escaparHtml(g.horas.join(" y "))}</span></li>`;
      }).join("\n");
      festivosHtml = `<div class="festivos"><p class="festivos-titulo">Horario de días festivos</p><ul class="festivos-lista">\n${filas}\n</ul></div>`;
    } else if (d.horarioFestivos) {
      festivosHtml = `<div class="festivos"><p class="festivos-titulo">Horario de días festivos</p><p class="festivos-texto">${escaparHtml(d.horarioFestivos)}</p></div>`;
    }
    bloqueHorario = `<section aria-labelledby="sec-horario"><h2 id="sec-horario">Horario</h2><div class="caja">${regularHtml}${festivosHtml}</div></section>`;
  }

  let bloqueDireccion = "";
  if (d.direccion || d.ligaMaps) {
    const textoDir = d.direccion
      ? `<p class="direccion-texto">${escaparHtml(d.direccion)}</p>`
      : "";
    const btnMaps = d.ligaMaps
      ? `<a class="btn btn-sec" href="${escaparHtml(d.ligaMaps)}" target="_blank" rel="noopener noreferrer">Cómo llegar en Google Maps</a>`
      : "";
    bloqueDireccion = `<section aria-labelledby="sec-ubicacion"><h2 id="sec-ubicacion">Dónde estamos</h2><div class="caja">${textoDir}${btnMaps}</div></section>`;
  }

  const piePartes = [
    `<span><strong>${escaparHtml(d.nombre)}</strong>${d.ciudad ? ` · ${escaparHtml(d.ciudad)}` : ""}</span>`,
  ];
  if (d.telefonoLegible) {
    piePartes.push(`<span>WhatsApp: ${escaparHtml(d.telefonoLegible)}${d.esEjemplo ? " (de ejemplo)" : ""}</span>`);
  }
  if (d.ligaResenas) {
    piePartes.push(`<a class="pie-liga" href="${escaparHtml(d.ligaResenas)}" target="_blank" rel="noopener noreferrer">Califícanos en Google</a>`);
  }
  if (!d.esEjemplo && d.mostrarCredito) {
    piePartes.push(`<span class="pie-credito">Página hecha con <a class="pie-liga" href="https://anotado.ai/pagina/">Anotado: IA para Negocios</a></span>`);
  }

  const ogUrl = d.urlPagina ? `<link rel="canonical" href="${escaparHtml(d.urlPagina)}">\n<meta property="og:url" content="${escaparHtml(d.urlPagina)}">\n` : "";
  const ogImg = d.imagenOg
    ? `<meta property="og:image" content="${escaparHtml(d.imagenOg)}">\n<meta name="twitter:card" content="summary_large_image">\n`
    : `<meta name="twitter:card" content="summary">\n`;
  const inicial = (d.nombre.match(/[A-Za-z0-9]/) || ["N"])[0].toUpperCase();
  const faviconSvg = `data:image/svg+xml,${codificarUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${paleta.heroFondo}"/><text x="32" y="44" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" font-weight="700" fill="#fff">${inicial}</text></svg>`)}`;

  const izq = [bloqueProductos].filter(Boolean).join("\n    ");
  const der = [bloqueHorario, bloqueDireccion].filter(Boolean).join("\n    ");
  const cuerpoClase = izq && der ? "col cuerpo cuerpo-dos" : "col cuerpo";
  const cuerpoHtml = [
    izq ? `<div class="columna-izq">\n    ${izq}\n  </div>` : "",
    der ? `<div class="columna-der">\n    ${der}\n  </div>` : "",
  ].filter(Boolean).join("\n  ");

  return `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${paleta.tema}">
<title>${escaparHtml(tituloPagina)}</title>
<meta name="description" content="${escaparHtml(descripcion)}">
${ogUrl}<meta property="og:type" content="website">
<meta property="og:locale" content="es_MX">
<meta property="og:title" content="${escaparHtml(tituloPagina)}">
<meta property="og:description" content="${escaparHtml(descripcion)}">
${ogImg}<link rel="icon" href="${faviconSvg}">
<script type="application/ld+json">
${serializarJsonLd(jsonLd)}
</script>
<style>
${cssPagina(paleta, d.esEjemplo)}
</style>
</head>
<body>
${franjaEjemplo}<header class="hero">
  <div class="col">
    ${metaItems.length ? `<p class="meta">${metaItems.join("")}</p>` : ""}
    <h1>${escaparHtml(d.nombre)}</h1>
    ${d.frase ? `<p class="frase">${escaparHtml(d.frase)}</p>` : ""}
    ${heroBotones.length ? `<div class="hero-acciones">${heroBotones.join("")}</div>` : ""}
  </div>
</header>
<main class="${cuerpoClase}">
  ${cuerpoHtml}
</main>
<footer class="col pie">
  ${piePartes.join("\n  ")}
</footer>
</body>
</html>`;
}
