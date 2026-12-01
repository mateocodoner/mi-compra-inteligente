#!/usr/bin/env python3
"""Descarga las fotografías de recetas, las pasa a WebP (30-80 KB) y guarda autor y licencia.

Uso:  python3 descargar.py            (todas las del archivo recetas.json)
Salida: fotos-recetas/<slug>.webp · fotos-recetas/creditos.json · fotos-recetas/informe.json

Solo se aceptan licencias que permiten uso comercial con atribución. Lo demás queda como «revisar»
y NO se guarda la imagen. Nunca se usan dibujos, iconos ni ilustraciones: solo JPEG fotográficos.
"""
import io, json, re, sys, time, hashlib, urllib.request, urllib.error
from pathlib import Path
from PIL import Image

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
SALIDA = RAIZ / 'fotos-recetas'
MIN_KB, MAX_KB, ANCHO_MAX, ANCHO_MIN = 30, 80, 900, 500
UA = 'MiCompraInteligente/1.0 (https://mateocodoner.github.io/mi-compra-inteligente/; fotos de recetas con licencia abierta)'

OK_LIC = re.compile(r'^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?|KOGL Type 1)$', re.I)
URLS_LIC = {
  'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'Public domain': 'https://creativecommons.org/publicdomain/mark/1.0/',
}
def url_licencia(l):
    m = re.match(r'^CC BY(-SA)? (\d\.\d)', l)
    if m: return f"https://creativecommons.org/licenses/{'by-sa' if m.group(1) else 'by'}/{m.group(2)}/"
    return URLS_LIC.get(l, '')

def bajar(url, intentos=3):
    for i in range(intentos):
        try:
            rq = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(rq, timeout=40) as r:
                return r.read()
        except Exception as e:
            err = str(e)
            time.sleep(2 * (i + 1))
    raise RuntimeError(err)

def a_webp(img):
    """Devuelve (bytes, calidad, ancho) con peso entre MIN_KB y MAX_KB si la imagen lo permite."""
    img = img.convert('RGB')
    w = min(ANCHO_MAX, img.width)
    while True:
        h = round(img.height * w / img.width)
        base = img.resize((w, h), Image.LANCZOS) if w != img.width else img
        lo, hi, mejor = 30, 90, None
        while lo <= hi:                       # búsqueda binaria de la mejor calidad que cabe en MAX_KB
            q = (lo + hi) // 2
            b = io.BytesIO(); base.save(b, 'WEBP', quality=q, method=6); kb = b.tell() / 1024
            if kb <= MAX_KB: mejor = (b.getvalue(), q, w); lo = q + 1
            else: hi = q - 1
        if mejor or w < 400: return mejor or (b.getvalue(), 30, w)
        w = int(w * 0.9)

def main():
    datos = json.loads((AQUI / 'recetas.json').read_text())['recetas']
    SALIDA.mkdir(exist_ok=True)
    creditos, informe, hashes = {}, [], {}
    for n, r in enumerate(datos, 1):
        e = {'slug': r['slug'], 'nombre': r['nombre']}
        if not r['url']: e['estado'] = 'sin_foto_origen'; informe.append(e); continue
        lic = (r['licencia'] or '').strip()
        if not OK_LIC.match(lic):
            e.update(estado='revisar_licencia', licencia=lic or '(vacía)', autor=r['autor'], url=r['url']); informe.append(e); continue
        try:
            crudo = bajar(r['url'])
            img = Image.open(io.BytesIO(crudo)); img.load()
            if img.format != 'JPEG': raise ValueError('no es una fotografía JPEG (%s)' % img.format)
            if img.width < ANCHO_MIN: raise ValueError('imagen demasiado pequeña (%dpx)' % img.width)
            h = hashlib.sha1(img.tobytes()[:200000]).hexdigest()
            if h in hashes: raise ValueError('repetida de ' + hashes[h])
            hashes[h] = r['slug']
            datos_webp, q, w = a_webp(img)
            (SALIDA / f"{r['slug']}.webp").write_bytes(datos_webp)
            kb = round(len(datos_webp) / 1024, 1)
            creditos[r['slug']] = {'receta': r['nombre'], 'archivo': f"{r['slug']}.webp", 'autor': r['autor'] or 'desconocido',
                'licencia': lic, 'url_licencia': url_licencia(lic), 'fuente': r['url'], 'origen': 'UniTools World Recipes (CC BY-SA 4.0)'}
            e.update(estado='ok', kb=kb, ancho=w, calidad=q, original=f'{img.width}x{img.height}', fuera_de_rango=not (MIN_KB <= kb <= MAX_KB))
        except Exception as ex:
            e.update(estado='error', error=str(ex)[:200], url=r['url'])
        informe.append(e)
        if n % 25 == 0: print(n, 'de', len(datos), flush=True)
    (SALIDA / 'creditos.json').write_text(json.dumps(creditos, ensure_ascii=False, indent=1))
    (SALIDA / 'informe.json').write_text(json.dumps(informe, ensure_ascii=False, indent=1))
    c = {}
    for e in informe: c[e['estado']] = c.get(e['estado'], 0) + 1
    print('Resumen:', c)

if __name__ == '__main__':
    main()
