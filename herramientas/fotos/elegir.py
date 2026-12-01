#!/usr/bin/env python3
"""Descarga las candidatas de Wikimedia Commons elegidas tras revisión visual (elegidas.json),
las convierte a WebP (30-80 KB) y añade autor/licencia/fuente a creditos.json e informe.json."""
import io, json, re, sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
import descargar as D

RAIZ = D.RAIZ; S = D.SALIDA
elegidas = json.loads((D.AQUI / 'elegidas.json').read_text())
cand = json.loads((S / '_candidatas' / 'candidatas.json').read_text())
cred = json.loads((S / 'creditos.json').read_text())
inf = json.loads((S / 'informe.json').read_text())
idx = {e['slug']: e for e in inf}
limpia = lambda t: re.sub(r'<[^>]+>', '', t or '').strip()
ok = fallos = 0
for slug, n in elegidas.items():
    c = cand[slug]['candidatas'][n - 1]
    try:
        lic = limpia(c['licencia'])
        if not D.OK_LIC.match(lic): raise ValueError('licencia no admitida: ' + lic)
        try: crudo = D.bajar(c['url_original'])
        except Exception: crudo = D.bajar(c['miniatura'])
        img = Image.open(io.BytesIO(crudo)); img.load()
        if img.format != 'JPEG' or img.width < D.ANCHO_MIN: raise ValueError('formato/tamaño no válido')
        b, q, w = D.a_webp(img)
        (S / f'{slug}.webp').write_bytes(b); kb = round(len(b) / 1024, 1)
        cred[slug] = {'receta': cand[slug]['nombre'], 'archivo': f'{slug}.webp', 'autor': limpia(c['autor']) or 'desconocido',
            'licencia': lic, 'url_licencia': c.get('url_licencia') or D.url_licencia(lic), 'fuente': c['pagina'],
            'origen': 'Wikimedia Commons', 'verificacion': 'correcta'}
        e = idx.setdefault(slug, {'slug': slug, 'nombre': cand[slug]['nombre']})
        e.clear(); e.update(slug=slug, nombre=cand[slug]['nombre'], estado='ok', kb=kb, ancho=w, calidad=q,
            original=f'{img.width}x{img.height}', origen='commons', verificacion='correcta', fuera_de_rango=not (D.MIN_KB <= kb <= D.MAX_KB))
        ok += 1
    except Exception as ex:
        fallos += 1; print('FALLO', slug, ex)
        # si falla, conservar lo que hubiera
(S / 'creditos.json').write_text(json.dumps(cred, ensure_ascii=False, indent=1))
(S / 'informe.json').write_text(json.dumps(list(idx.values()) if len(idx) > len(inf) else inf, ensure_ascii=False, indent=1))
print('elegidas ok', ok, 'fallos', fallos, '· total fotos', len(list(S.glob('*.webp'))))
