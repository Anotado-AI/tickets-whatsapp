#!/usr/bin/env node
// Arma un solo archivo HTML listo para publicar a partir de un JSON de datos del negocio.
//
//   node armar.mjs plantilla.json index.html
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generarPaginaNegocio } from "./pagina.mjs";

const entrada = process.argv[2] || "plantilla.json";
const salida = process.argv[3] || "index.html";

const datos = JSON.parse(await readFile(path.resolve(entrada), "utf8"));
const html = generarPaginaNegocio(datos);
await writeFile(path.resolve(salida), html, "utf8");
console.log(`Listo: ${salida} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
