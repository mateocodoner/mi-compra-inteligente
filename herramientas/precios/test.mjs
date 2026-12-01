import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizar, comprobar, emparejar, cambios, sugerirMapa } from './lib.mjs';
import { actualizar, abrirAlmacen } from './actualizar.mjs';

const existe = f => access(f).then(() => true, () => false);
async function raizPrueba() { const d = await mkdtemp(join(tmpdir(), 'mcp-')); await cp(new URL('../../index.html', import.meta.url), join(d, 'index.html')); return d; }
const memoria = () => { const docs = []; return { docs, nombre: 'memoria', guardar: async d => docs.push(d), cerrar: async () => {} }; };
const SUPER = { id: 'mercadona', nombre: 'Mercadona', web: 'tienda.mercadona.es', zona: '46001', activo: false, apify: { tarea: 'mi-tarea' }, mapa: 'mapas/mercadona.json', ficticio: 'datos-ficticios/apify-mercadona.json' };

test('normaliza las formas habituales de Apify', () => {
  assert.equal(normalizar({ sku: 'A', name: 'X', offers: { price: 1.5 } }).precio, 1.5);
  assert.equal(normalizar({ productId: 'B', title: 'Y', price: '2,35 €' }).precio, 2.35);
  assert.equal(normalizar({ id: 'C', display_name: 'Z', price_instructions: { unit_price: '1.234,50' } }).precio, 1234.5);
  assert.equal(normalizar({ name: 'sin referencia', price: 1 }), null);
  assert.equal(normalizar({ sku: 'D', name: 'sin precio' }), null);
});

test('descarta precios sin sentido', () => {
  assert.equal(comprobar(0, 1).ok, false);
  assert.equal(comprobar(999, null).ok, false);
  assert.equal(comprobar(10, 2).ok, false);            // x5
  assert.equal(comprobar(1.5, 1).ok, false);           // +50 %: revisar a mano
  assert.equal(comprobar(1.1, 1).ok, true);
});

test('empareja con factor y detecta bajadas', () => {
  const r = emparejar([{ ref: 'r1', precio: 1 }, { ref: 'r2', precio: 2, disponible: false }], { productos: { a: { ref: 'r1', factor: 2 }, b: { ref: 'r2' }, c: { ref: 'r9' } } }, { a: 2.1 });
  assert.deepEqual(r.precios, { a: 2 }); assert.deepEqual(r.sinDato.sort(), ['b', 'c']);
  assert.equal(cambios({ a: 2 }, { a: 2.5 }).bajadas[0].pct, -20);
});

test('sugiere emparejamientos por nombre', () => {
  const s = sugerirMapa([{ id: 'pechuga', nombre: 'Pechuga de pollo fileteada', formato: 'Bandeja 1 kg' }], [{ ref: 'z', nombre: 'Leche entera' }, { ref: 'p', nombre: 'Filetes pechuga de pollo bandeja 1 kg' }]);
  assert.equal(s.pechuga.ref, 'p');
});

test('modo prueba: datos ficticios, publicados SOLO en precios/prueba/', async () => {
  const raiz = await raizPrueba(), alm = memoria();
  const { resumen } = await actualizar({ env: {}, raiz, conf: { supermercados: [SUPER] }, almacen: alm });
  const out = JSON.parse(await readFile(join(raiz, 'precios/prueba/mercadona.json'), 'utf8'));
  assert.equal(out.ficticio, true);
  assert.equal(await existe(join(raiz, 'precios/mercadona.json')), false, 'nunca se publica como real');
  assert.ok(Object.keys(out.precios).length > 200);
  assert.ok(out.revisar.some(x => /alto|imposible/.test(x.motivo)) && out.revisar.some(x => /cero/.test(x.motivo)), 'filtra el precio absurdo y el precio a cero');
  assert.ok(out.sinDato.length >= 9);
  assert.ok(out.cambios.bajadas.length > 0);
  assert.equal(alm.docs.length, 1); assert.equal(alm.docs[0].modo, 'ficticio');
  console.log(resumen);
});

test('PRECIOS_REALES=si pero el súper apagado: sigue en prueba', async () => {
  const raiz = await raizPrueba();
  await actualizar({ env: { PRECIOS_REALES: 'si', APIFY_TOKEN: 'x' }, raiz, conf: { supermercados: [SUPER] }, almacen: memoria() });
  assert.equal(await existe(join(raiz, 'precios/mercadona.json')), false);
});

test('súper activo sin interruptor general: sigue en prueba', async () => {
  const raiz = await raizPrueba();
  await actualizar({ env: {}, raiz, conf: { supermercados: [{ ...SUPER, activo: true }] }, almacen: memoria() });
  assert.equal(await existe(join(raiz, 'precios/mercadona.json')), false);
});

test('modo real exige la clave de Apify', async () => {
  await assert.rejects(actualizar({ env: { PRECIOS_REALES: 'si' }, raiz: await raizPrueba(), conf: { supermercados: [{ ...SUPER, activo: true }] }, almacen: memoria() }), /APIFY_TOKEN/);
});

test('modo real (Apify simulado): publica con aviso y sin mezclar datos ficticios', async () => {
  const raiz = await raizPrueba(); const viejo = globalThis.fetch; let llamada;
  globalThis.fetch = async (url, o) => { llamada = { url, auth: o.headers.Authorization }; return { ok: true, json: async () => [{ sku: 'FICT-00001', name: 'Pechuga', offers: { price: 6.3 } }, { sku: 'FICT-00004', name: 'falso', price: 1, _ficticio: true }] }; };
  try { await actualizar({ env: { PRECIOS_REALES: 'si', APIFY_TOKEN: 'secreto' }, raiz, conf: { supermercados: [{ ...SUPER, activo: true }] }, almacen: memoria() }); }
  finally { globalThis.fetch = viejo; }
  assert.match(llamada.url, /actor-tasks\/mi-tarea\/runs\/last\/dataset\/items/); assert.equal(llamada.auth, 'Bearer secreto');
  const out = JSON.parse(await readFile(join(raiz, 'precios/mercadona.json'), 'utf8'));
  assert.equal(out.ficticio, false); assert.match(out.aviso, /informativos.*Pueden cambiar.*independiente/);
  assert.deepEqual(Object.keys(out.precios), ['pechuga']);
});

test('si no cambia ningún precio, no reescribe el archivo', async () => {
  const raiz = await raizPrueba(), conf = { supermercados: [SUPER] };
  await actualizar({ env: {}, raiz, conf, almacen: memoria(), ahora: new Date('2026-11-26T10:00:00Z') });
  await actualizar({ env: {}, raiz, conf, almacen: memoria(), ahora: new Date('2026-11-26T16:00:00Z') });
  const out = JSON.parse(await readFile(join(raiz, 'precios/prueba/mercadona.json'), 'utf8'));
  assert.equal(out.actualizado, '2026-11-26T10:00:00.000Z');
});

test('historial en Supabase: usa la clave secreta y hace upsert de los precios actuales', async () => {
  const llamadas = [];
  const f = async (url, o) => { llamadas.push({ url, h: o.headers, b: JSON.parse(o.body) }); return { ok: true, text: async () => '' }; };
  const a = abrirAlmacen(' https://x.supabase.co/ ', ' sb_secret_abc\n', f);
  await a.guardar({ super: 'mercadona', fecha: new Date('2026-11-26T10:00:00Z'), modo: 'ficticio', ficticio: true, precios: { pechuga: 6.2 }, descartados: [], sinDato: ['x'] });
  assert.equal(llamadas[0].url, 'https://x.supabase.co/rest/v1/precios_historial');
  assert.equal(llamadas[0].h.apikey, 'sb_secret_abc'); assert.equal(llamadas[0].h.Authorization, undefined);
  assert.deepEqual(llamadas[0].b.sin_dato, ['x']);
  assert.match(llamadas[1].url, /precios_actuales\?on_conflict=id$/); assert.match(llamadas[1].h.Prefer, /merge-duplicates/);
  assert.deepEqual(llamadas[1].b, [{ id: 'mercadona:pechuga', supermercado: 'mercadona', producto: 'pechuga', precio: 6.2, fecha: '2026-11-26T10:00:00.000Z', ficticio: true }]);
  assert.throws(() => abrirAlmacen('https://x.supabase.co', 'sb_publishable_abc'), /pública/);
});
