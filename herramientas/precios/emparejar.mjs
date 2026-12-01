// Ayuda para añadir un supermercado nuevo: lee un resultado de Apify (archivo JSON
// descargado) y propone qué referencia corresponde a cada producto de la app.
// Uso:  node emparejar.mjs <archivo-apify.json> <id-super>
// Genera mapas/<id-super>.sugerido.json para revisarlo a mano. Lo que no esté claro se deja en null.
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizar, sugerirMapa } from './lib.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const [archivo, id] = process.argv.slice(2);
if (!archivo || !/^[a-z0-9-]{2,30}$/.test(id || '')) { console.error('Uso: node emparejar.mjs <archivo-apify.json> <id-super>'); process.exit(1); }

const html = await readFile(join(AQUI, '..', '..', 'index.html'), 'utf8');
const productos = [...html.matchAll(/\{id:'([a-z0-9]+)',\s*nombre:['"]([^'"]+)['"][^}\n]*?formato:['"]([^'"]*)['"]/g)].map(m => ({ id: m[1], nombre: m[2], formato: m[3] }));
const items = JSON.parse(await readFile(archivo, 'utf8')).map(normalizar).filter(Boolean);
const sug = sugerirMapa(productos, items);
const ok = Object.values(sug).filter(Boolean).length;
await writeFile(join(AQUI, 'mapas', `${id}.sugerido.json`), JSON.stringify({ _ayuda: 'Revisa cada línea: ref, factor (envase del súper → envase de la app). Cuando esté bien, renómbralo a ' + id + '.json', productos: sug }, null, 1));
console.log(`${productos.length} productos de la app · ${items.length} del súper · ${ok} sugerencias → mapas/${id}.sugerido.json`);
