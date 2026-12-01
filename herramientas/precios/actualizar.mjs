// Actualiza los precios: Apify (o datos ficticios) → limpieza → Supabase (historial) → archivo para la app.
//
// Interruptores (variables de entorno; en GitHub: Settings → Secrets and variables → Actions):
//   PRECIOS_REALES = "si"   → permite usar datos reales de Apify y publicarlos para la app.
//                              Cualquier otro valor (por defecto) = modo prueba con datos ficticios.
//   APIFY_TOKEN             → secreto. Solo hace falta con PRECIOS_REALES=si.
//   SUPABASE_URL            → variable: https://<proyecto>.supabase.co
//   SUPABASE_SECRET_KEY     → secreto (sb_secret_…). Si no está, no se guarda historial (todo lo demás funciona).
//
// Además, cada supermercado tiene su propio "activo" en supermercados.json. Para publicar
// precios reales de un súper hacen falta LAS DOS cosas: PRECIOS_REALES=si y activo:true.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizar, emparejar, cambios } from './lib.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');                         // carpeta de la app (GitHub Pages)
const leerJSON = async (f, porDefecto) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return porDefecto; } };

// --- Origen de los datos ---------------------------------------------------------
async function datosApify(s, token) {
  // Último conjunto de datos de la tarea (o actor) configurada en Apify
  const base = 'https://api.apify.com/v2';
  const quien = s.apify?.tarea ? `actor-tasks/${encodeURIComponent(s.apify.tarea)}` : s.apify?.actor ? `acts/${encodeURIComponent(s.apify.actor)}` : null;
  if (!quien) throw new Error(`${s.id}: falta "apify.tarea" o "apify.actor" en supermercados.json`);
  const r = await fetch(`${base}/${quien}/runs/last/dataset/items?status=SUCCEEDED&clean=true&format=json`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`${s.id}: Apify respondió ${r.status}`);
  return r.json();
}

// --- Dónde se guarda el historial: Supabase -------------------------------------
// Se escribe con la clave SECRETA (solo en GitHub Secrets). Sin ella, no se guarda historial.
export function abrirAlmacen(url, clave, f = (...a) => fetch(...a)) {
  url = (url || '').trim(); clave = (clave || '').replace(/\s+/g, '');   // limpia espacios o saltos de línea al pegar
  if (!url || !clave) return { guardar: async () => {}, cerrar: async () => {}, nombre: 'sin base de datos' };
  if (/^sb_publishable_/.test(clave)) throw new Error('SUPABASE_SECRET_KEY no puede ser la clave pública');
  const base = url.replace(/\/$/, '') + '/rest/v1/';
  const h = extra => ({ apikey: clave, 'Content-Type': 'application/json', ...(/^sb_secret_/.test(clave) ? {} : { Authorization: 'Bearer ' + clave }), ...extra });
  const enviar = async (tabla, cuerpo, prefer) => {
    const r = await f(base + tabla, { method: 'POST', headers: h({ Prefer: prefer }), body: JSON.stringify(cuerpo) });
    if (!r.ok) throw new Error(`Supabase ${tabla}: ${r.status} ${await r.text().catch(() => '')}`.slice(0, 300));
  };
  return {
    nombre: 'Supabase',
    async guardar(doc) {
      const fecha = doc.fecha.toISOString();
      await enviar('precios_historial', { supermercado: doc.super, fecha, modo: doc.modo, precios: doc.precios, descartados: doc.descartados, sin_dato: doc.sinDato }, 'return=minimal');
      const filas = Object.entries(doc.precios).map(([pid, precio]) => ({ id: `${doc.super}:${pid}`, supermercado: doc.super, producto: pid, precio, fecha, ficticio: doc.ficticio }));
      if (filas.length) await enviar('precios_actuales?on_conflict=id', filas, 'resolution=merge-duplicates,return=minimal');
    },
    cerrar: async () => {},
  };
}

export async function actualizar({ env = process.env, raiz = RAIZ, ahora = new Date(), conf = null, almacen = null } = {}) {
  const reales = env.PRECIOS_REALES === 'si';
  conf = conf || await leerJSON(join(AQUI, 'supermercados.json'), { supermercados: [] });
  almacen = almacen || abrirAlmacen(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  const resumen = [];
  try {
    for (const s of conf.supermercados) {
      const real = reales && s.activo === true;
      if (real && !env.APIFY_TOKEN) throw new Error('Falta el secreto APIFY_TOKEN');
      const crudo = real ? await datosApify(s, env.APIFY_TOKEN) : await leerJSON(join(AQUI, s.ficticio), []);
      const items = crudo.map(normalizar).filter(Boolean).filter(x => real ? !x.ficticio : x.ficticio);
      const mapa = await leerJSON(join(AQUI, s.mapa), { productos: {} });
      // Los datos ficticios se publican aparte, en precios/prueba/, para no mezclarlos nunca con los reales
      const destino = join(raiz, 'precios', real ? '' : 'prueba', `${s.id}.json`);
      const previo = await leerJSON(destino, { precios: {} });
      const anteriores = Object.keys(previo.precios || {}).length ? previo.precios : await preciosApp(raiz);
      const { precios, descartados, sinDato } = emparejar(items, mapa, anteriores);
      // Lo descartado conserva su precio anterior: la app nunca se queda sin precio
      const finales = { ...Object.fromEntries(Object.entries(previo.precios || {}).filter(([pid]) => pid in mapa.productos)), ...precios };
      const salida = {
        super: s.id, nombre: s.nombre, zona: s.zona, fuente: real ? s.web : 'datos ficticios de prueba',
        ficticio: !real, actualizado: ahora.toISOString(),
        aviso: real ? `Precios informativos de ${s.web}. Pueden cambiar. App independiente de ${s.nombre}.` : 'Precios FICTICIOS de prueba.',
        precios: finales, cambios: cambios(precios, anteriores),
        revisar: descartados, sinDato,
      };
      // Si no ha cambiado ningún precio, no se toca el archivo (evita publicar cada 6 h sin motivo)
      const igual = JSON.stringify(previo.precios || {}) === JSON.stringify(finales) && previo.ficticio === salida.ficticio;
      if (!igual) { await mkdir(dirname(destino), { recursive: true }); await writeFile(destino, JSON.stringify(salida, null, 1) + '\n'); }
      await almacen.guardar({ super: s.id, fecha: ahora, modo: real ? 'real' : 'ficticio', ficticio: !real, precios, descartados, sinDato });
      resumen.push({ super: s.id, modo: real ? 'REAL' : 'ficticio', leidos: items.length, publicados: Object.keys(precios).length, revisar: descartados.length, sinDato: sinDato.length, bajadas: salida.cambios.bajadas.length, archivo: destino.replace(raiz + '/', '') });
    }
  } finally { await almacen.cerrar(); }
  return { resumen, almacen: almacen.nombre, reales };
}

// Precios de partida = los orientativos que lleva la app, para poder comparar la primera vez
async function preciosApp(raiz) {
  const html = await readFile(join(raiz, 'index.html'), 'utf8').catch(() => '');
  const out = {};
  for (const m of html.matchAll(/\{id:'([a-z0-9]+)'[^}\n]*?precio:\s*([\d.]+)/g)) out[m[1]] = Number(m[2]);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  actualizar().then(r => {
    console.log(`Modo: ${r.reales ? 'PRECIOS REALES permitidos' : 'prueba (datos ficticios)'} · Historial: ${r.almacen}`);
    console.table(r.resumen);
  }).catch(e => { console.error('ERROR:', e.message); process.exit(1); });
}
