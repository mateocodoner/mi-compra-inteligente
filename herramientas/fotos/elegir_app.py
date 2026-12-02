#!/usr/bin/env python3
"""Descarga las fotos de Commons elegidas para los platos de la app (elegidas-app.json) y las pasa a WebP 30-80 KB.
Salida: platos-reales/<id>.webp + platos-reales/creditos.json"""
import io, json, re, sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
import descargar as D
RAIZ = D.RAIZ; OUT = RAIZ / 'platos-reales'; OUT.mkdir(exist_ok=True)
sel = json.loads((D.AQUI / 'elegidas-app.json').read_text())
cand = json.loads((RAIZ / 'fotos-recetas' / '_candidatas-app' / 'candidatas.json').read_text())
limpia = lambda t: re.sub(r'<[^>]+>', '', t or '').strip()
import time
prev = OUT / 'creditos.json'
cred, ok = (json.loads(prev.read_text()) if prev.exists() else {}), 0
for slug, n in sel.items():
    if slug in cred and (OUT / f'{slug}.webp').exists(): continue
    c = cand[slug]['candidatas'][n - 1]
    time.sleep(2)
    try:
        lic = limpia(c['licencia'])
        if not D.OK_LIC.match(lic): raise ValueError('licencia no admitida: ' + lic)
        try: crudo = D.bajar(c['url_original'])
        except Exception: crudo = D.bajar(c['miniatura'])
        img = Image.open(io.BytesIO(crudo)); img.load()
        if img.format not in ('JPEG', 'MPO') or img.width < D.ANCHO_MIN: raise ValueError(f'formato/tamaño {img.format} {img.width}')
        b, q, w = D.a_webp(img)
        (OUT / f'{slug}.webp').write_bytes(b)
        cred[slug] = {'receta': cand[slug]['nombre'], 'archivo': f'{slug}.webp', 'kb': round(len(b)/1024, 1), 'autor': limpia(c['autor']) or 'desconocido',
            'licencia': lic, 'url_licencia': c.get('url_licencia') or D.url_licencia(lic), 'fuente': c['pagina'], 'origen': 'Wikimedia Commons', 'verificacion': 'correcta'}
        ok += 1
    except Exception as ex:
        print('FALLO', slug, ex)
(OUT / 'creditos.json').write_text(json.dumps(cred, ensure_ascii=False, indent=1))
print('ok', ok, 'de', len(sel))
