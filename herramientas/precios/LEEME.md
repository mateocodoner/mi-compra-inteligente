# Precios: Apify → Supabase → Mi Compra Inteligente

Estado actual: **solo datos ficticios.** Los precios reales están apagados hasta verificar los derechos de reutilización.

## Cómo funciona

1. **Apify** extrae los productos y precios de cada supermercado (de momento se usa `datos-ficticios/`, con el mismo formato).
2. **GitHub Actions** (`.github/workflows/precios.yml`) se ejecuta cada 6 horas:
   - lee el último resultado de Apify,
   - lo empareja con los productos de la app (`mapas/<súper>.json`),
   - descarta precios absurdos (a cero, de más de 200 €, o que cambian más de un 30 %: esos se revisan a mano),
   - guarda el historial en **Supabase** (tablas `precios_historial` y `precios_actuales`; se crean con `supabase/precios.sql`),
   - publica `precios/<súper>.json`, que es lo único que lee la app.
3. **La app** lee ese archivo si `PRECIOS_REMOTOS.activo` es `true`. Si no, usa sus precios orientativos.

Las claves nunca van en la app ni en este repositorio: van en **GitHub Secrets**.

## Interruptores (los tres tienen que estar encendidos para publicar precios reales)

| Dónde | Qué | Valor ahora |
| --- | --- | --- |
| GitHub → Settings → Secrets and variables → Actions → **Variables** | `PRECIOS_REALES` | vacío (apagado) |
| `supermercados.json` | `"activo"` de cada súper | `false` |
| `index.html` de la app | `PRECIOS_REMOTOS.activo` | `false` |

Con datos ficticios, el resultado se publica en `precios/prueba/` y solo lo lee la versión de prueba.

## Secretos que hay que crear (cuando toque)

- `APIFY_TOKEN`: Apify → Settings → API & Integrations → Personal API token.
- Variable `SUPABASE_URL`: `https://ugofryfbjcapifmwgcms.supabase.co`
- Secreto `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → **secret key** (`sb_secret_…`). Solo en GitHub Secrets: nunca en la app, en el chat ni en este repositorio.
- Antes, ejecutar `supabase/precios.sql` en Supabase → SQL Editor.

## Añadir un supermercado nuevo

1. Crea en Apify una tarea para ese súper y descarga un resultado en JSON.
2. `node emparejar.mjs resultado.json <id-super>` → genera `mapas/<id-super>.sugerido.json`.
3. Revisa cada línea (referencia y `factor` = cuántos envases del súper hacen un envase de la app) y guárdalo como `mapas/<id-super>.json`.
4. Añade el súper en `supermercados.json` con `"activo": false` y su `apify.tarea`.
5. Cuando estén verificados los derechos de uso, `"activo": true`.

## Probar en local

```
npm test               # 11 pruebas (no hace falta instalar nada)
npm run actualizar     # modo prueba: escribe precios/prueba/mercadona.json
```
