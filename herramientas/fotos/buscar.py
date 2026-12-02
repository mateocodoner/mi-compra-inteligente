#!/usr/bin/env python3
"""Busca en Wikimedia Commons fotografías con licencia comercial para las recetas pendientes.

Genera fotos-recetas/_candidatas/candidatas.json y hojas de contacto (hoja-XX.jpg) para revisarlas a ojo.
Solo CC0, dominio público, CC BY y CC BY-SA. Se descartan NC, ND, dibujos, logotipos, mapas y SVG.
"""
import io, json, os, re, time, html, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

AQUI = Path(__file__).resolve().parent
ENTRADA = os.environ.get('ENTRADA', 'pendientes.json')
SALIDA = AQUI.parent.parent / 'fotos-recetas' / os.environ.get('CARPETA', '_candidatas')
UA = 'MiCompraInteligente/1.0 (https://mateocodoner.github.io/mi-compra-inteligente/; busqueda de fotos con licencia abierta)'
API = 'https://commons.wikimedia.org/w/api.php'
OK_LIC = re.compile(r'^(CC0|Public domain|PD[- ].*|CC BY(-SA)? \d\.\d( [a-z]+)?)$', re.I)
MAL_TITULO = re.compile(r'map|flag|logo|icon|drawing|illustration|painting|diagram|poster|stamp|coat of arms|menu|sign|restaurant|market|chef|people|woman|man |street|building|farm|field|plant|tree|flower|\.svg|\.png|\.gif|\.pdf|\.tif', re.I)
N_CAND = 4

def llamar(params, intentos=3):
    url = API + '?' + urllib.parse.urlencode(params)
    for i in range(intentos):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=40) as r:
                return json.load(r)
        except Exception:
            time.sleep(2 * (i + 1))
    return {}

def texto(v):
    return html.unescape(re.sub(r'<[^>]+>', '', v or '')).strip()

def buscar(consulta):
    d = llamar({'action': 'query', 'format': 'json', 'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': 12,
                'gsrsearch': consulta + ' filetype:bitmap', 'prop': 'imageinfo',
                'iiprop': 'url|extmetadata|mime|size', 'iiurlwidth': 900})
    res = []
    for p in sorted((d.get('query', {}).get('pages', {})).values(), key=lambda x: x.get('index', 99)):
        ii = (p.get('imageinfo') or [{}])[0]
        m = ii.get('extmetadata', {})
        lic = texto(m.get('LicenseShortName', {}).get('value'))
        if ii.get('mime') != 'image/jpeg' or ii.get('width', 0) < 800: continue
        if not OK_LIC.match(lic) or m.get('NonFree', {}).get('value') in ('true', 'True'): continue
        if MAL_TITULO.search(p['title']): continue
        res.append({'titulo': p['title'], 'miniatura': ii.get('thumburl'), 'url_original': ii.get('url'),
                    'pagina': ii.get('descriptionurl'), 'licencia': lic, 'url_licencia': texto(m.get('LicenseUrl', {}).get('value')),
                    'autor': texto(m.get('Artist', {}).get('value')) or texto(m.get('Credit', {}).get('value')) or 'desconocido',
                    'descripcion': texto(m.get('ImageDescription', {}).get('value'))[:160],
                    'ancho': ii.get('width'), 'alto': ii.get('height')})
    return res

def descargar(url):
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=40) as r:
                return r.read()
        except Exception:
            time.sleep(2 * (i + 1))

def main():
    pend = json.loads((AQUI / ENTRADA).read_text())
    SALIDA.mkdir(parents=True, exist_ok=True)
    todo = {}
    for n, r in enumerate(pend, 1):
        palabras = [w for w in re.findall(r'[a-zà-ÿ]+', r['nombre'].lower()) if len(w) > 2]
        vistos, cands = set(), []
        qs = [r['nombre'] + ' dish', r['nombre'], (r['nativo'] or '') + ' food']
        if os.environ.get('IDIOMA') == 'es':
            corto = ' '.join(re.findall(r'[A-Za-zÀ-ÿ]+', r['nombre'])[:3])
            qs = [r['nombre'], r['nombre'] + ' plato', corto + ' comida', corto]
        for q in qs:
            if not q.strip() or len(cands) >= N_CAND * 2: continue
            for c in buscar(q):
                if c['titulo'] in vistos: continue
                vistos.add(c['titulo'])
                t = c['titulo'].lower() + ' ' + c['descripcion'].lower()
                c['coincide'] = sum(w in t for w in palabras)
                cands.append(c)
            time.sleep(0.3)
        cands.sort(key=lambda c: -c['coincide'])
        todo[r['slug']] = {'nombre': r['nombre'], 'candidatas': cands[:N_CAND]}
        if n % 20 == 0: print(n, 'de', len(pend), flush=True)
    (SALIDA / 'candidatas.json').write_text(json.dumps(todo, ensure_ascii=False, indent=1))
    # hojas de contacto: una fila por receta
    try: fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
    except Exception: fuente = ImageFont.load_default()
    W, H, L, FILAS = 250, 175, 26, 8
    slugs = list(todo)
    for k in range(0, len(slugs), FILAS):
        bloque = slugs[k:k + FILAS]
        hoja = Image.new('RGB', (N_CAND * W, len(bloque) * (H + L)), 'white'); d = ImageDraw.Draw(hoja)
        for fila, s in enumerate(bloque):
            y = fila * (H + L)
            d.text((4, y + 3), f"{k + fila + 1}. {todo[s]['nombre']}  [{s}]", fill='black', font=fuente)
            for col, c in enumerate(todo[s]['candidatas']):
                b = descargar(c['miniatura']) if c['miniatura'] else None
                if not b: continue
                try:
                    im = Image.open(io.BytesIO(b)).convert('RGB'); im.thumbnail((W - 6, H - 4))
                    hoja.paste(im, (col * W + 3, y + L)); d.rectangle((col * W + 3, y + L, col * W + 30, y + L + 20), fill='black')
                    d.text((col * W + 9, y + L + 2), str(col + 1), fill='white', font=fuente)
                except Exception: pass
        hoja.save(SALIDA / f'hoja-{k // FILAS + 1:02d}.jpg', quality=80)
    sin = [s for s in todo if not todo[s]['candidatas']]
    print('Sin candidatas:', len(sin), sin)

if __name__ == '__main__':
    main()
