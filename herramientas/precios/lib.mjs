// Piezas de la tubería de precios: leer lo que devuelve Apify, emparejarlo con los
// productos de la app y descartar precios que no tienen sentido.

// --- 1. Normalizar un resultado de Apify ---------------------------------------
// Los scrapers de tiendas de Apify no devuelven todos lo mismo. Aceptamos las
// formas más habituales y nos quedamos con: referencia, nombre, precio y fecha.
const num = v => {
  if (v == null) return NaN;
  if (typeof v === 'number') return v;
  return Number(String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
};
export function normalizar(item) {
  if (!item || typeof item !== 'object') return null;
  const precio = num(item.offers?.price ?? item.price ?? item.currentPrice ?? item.price_instructions?.unit_price ?? item.priceInfo?.price);
  const ref = String(item.sku ?? item.productId ?? item.id ?? item.url ?? '').trim();
  if (!ref || !Number.isFinite(precio)) return null;
  return {
    ref,
    nombre: String(item.name ?? item.title ?? item.display_name ?? '').trim().slice(0, 200),
    precio: Math.round(precio * 100) / 100,
    moneda: item.offers?.priceCurrency ?? item.currency ?? 'EUR',
    disponible: item.available ?? item.offers?.availability !== 'OutOfStock',
    url: typeof item.url === 'string' ? item.url : null,
    fecha: item.scrapedAt ?? item.timestamp ?? null,
    ficticio: !!item._ficticio,
  };
}

// --- 2. Comprobar que un precio es creíble ----------------------------------------
// Devuelve { ok, motivo }. Un precio que cambia mucho no se publica: se marca para
// revisar a mano y la app sigue con el anterior.
export const LIMITES = { min: 0.05, max: 200, cambioRevisar: 0.30, cambioImposible: 3 };
export function comprobar(nuevo, anterior) {
  if (!Number.isFinite(nuevo) || nuevo < LIMITES.min) return { ok: false, motivo: 'precio vacío o a cero' };
  if (nuevo > LIMITES.max) return { ok: false, motivo: 'precio demasiado alto' };
  if (Number.isFinite(anterior) && anterior > 0) {
    const r = nuevo / anterior;
    if (r > LIMITES.cambioImposible || r < 1 / LIMITES.cambioImposible) return { ok: false, motivo: `cambio imposible (${anterior} → ${nuevo})` };
    if (Math.abs(r - 1) > LIMITES.cambioRevisar) return { ok: false, motivo: `cambio grande, revisar (${anterior} → ${nuevo})` };
  }
  return { ok: true };
}

// --- 3. Emparejar con los productos de la app ------------------------------------
// mapa.productos = { idApp: { ref, factor } }. 'factor' pasa del envase del súper al de la app.
export function emparejar(items, mapa, anteriores = {}) {
  const porRef = new Map();
  for (const it of items) porRef.set(it.ref, it);            // si se repite, gana el último
  const precios = {}, descartados = [], sinDato = [];
  for (const [pid, m] of Object.entries(mapa.productos || {})) {
    const it = m?.ref && porRef.get(m.ref);
    if (!it || it.disponible === false) { sinDato.push(pid); continue; }
    const valor = Math.round(it.precio * (Number(m.factor) || 1) * 100) / 100;
    const ant = anteriores[pid];
    const c = comprobar(valor, ant);
    if (!c.ok) { descartados.push({ pid, ref: m.ref, precio: valor, anterior: ant ?? null, motivo: c.motivo }); continue; }
    precios[pid] = valor;
  }
  return { precios, descartados, sinDato };
}

// --- 4. Qué ha cambiado (para avisar de bajadas más adelante) ---------------------
export function cambios(precios, anteriores) {
  const bajadas = [], subidas = [];
  for (const [pid, p] of Object.entries(precios)) {
    const a = anteriores[pid];
    if (!Number.isFinite(a) || Math.abs(p - a) < 0.01) continue;
    const x = { pid, antes: a, ahora: p, pct: Math.round((p / a - 1) * 1000) / 10 };
    (p < a ? bajadas : subidas).push(x);
  }
  bajadas.sort((x, y) => x.pct - y.pct); subidas.sort((x, y) => y.pct - x.pct);
  return { bajadas, subidas };
}

// --- 5. Sugerir emparejamientos para un súper nuevo -------------------------------
// Compara nombres y propone la referencia más parecida. Siempre hay que revisarlo a mano.
const palabras = s => new Set(String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['con', 'sin', 'para', 'los', 'las', 'del'].includes(w)));
export function parecido(a, b) {
  const A = palabras(a), B = palabras(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.max(A.size, B.size);
}
export function sugerirMapa(productosApp, items) {
  const out = {};
  for (const p of productosApp) {
    let mejor = null, nota = 0;
    for (const it of items) { const s = parecido(`${p.nombre} ${p.formato || ''}`, it.nombre); if (s > nota) { nota = s; mejor = it; } }
    out[p.id] = mejor && nota >= 0.34 ? { ref: mejor.ref, factor: 1, sugerido: mejor.nombre, confianza: Math.round(nota * 100) / 100 } : null;
  }
  return out;
}
