# Mi Compra Inteligente

App para organizar el menú de la semana y la lista de la compra en Mercadona, dentro de tu presupuesto y sin tirar comida.

**Abrir la app:** https://mateocodoner.github.io/mi-compra-inteligente/

## Qué hace

- **Bienvenida:** la primera vez hace unas preguntas paso a paso, con dibujos y fotos: cuántos sois y cuánto queréis gastar, súper, días, cómo os gusta comer, alergias y con qué cocináis.
- **Menú semanal** de comidas y cenas con más de 270 recetas, de platos muy económicos a caprichos (solomillo, pulpo, burrata…), para acercarse al presupuesto sin pasarse. Nunca se repite un plato en la semana; comida y cena del mismo día no repiten estilo (dos arroces, dos pastas…) ni proteína (pescado y pescado), y un menú nuevo evita los platos del anterior.
- **Recetas:** buscador y categorías (pasta, sopas y cremas, arroces, legumbres…). Eliges un plato y el día, y se pone en el menú.
- **Lista de la compra** sumada, en el formato que menos sobra y ordenada por pasillos.
- **Modo súper:** lista grande y sencilla para usar con el carro; lo que coges se tacha y baja al final. La pantalla no se apaga.
- **Ahorro a la vista:** cuánto ahorras frente a una compra habitual (envases justos en frescos, lo que ya tenías y la cena con sobras), siempre en la cabecera.
- **Gasto:** cambios para ahorrar (sin repetir plato) y caprichos premium.
- **Día de aprovechamiento:** un plato hecho con lo que sobra para no tirar comida.
- **Ya tengo en casa** (dentro de la Lista): lo que tienes no se vuelve a comprar.
- **Compra por días:** toda la semana (de lunes a domingo), 2, 3 o 4 días desde hoy, o los días sueltos que elijas; menú, lista y presupuesto solo para esos días.
- **Añadir otras cosas:** más de 230 productos (fruta, lácteos, desayuno, bebidas, congelados, limpieza, higiene…) para sumarlos a la lista aunque no salgan en ninguna receta.

## Instalarla en el móvil

- **Android (Chrome):** en Ajustes ⚙️ toca «Instalar la app», o en el menú ⋮ elige «Instalar aplicación».
- **iPhone (Safari):** botón Compartir ⬆️ → «Añadir a pantalla de inicio».

Una vez instalada funciona **sin internet** (por ejemplo, dentro del súper). Cada persona guarda sus datos en su propio móvil.

**Se actualiza sola:** no hace falta reinstalarla ni volver a escanear el QR. Cuando hay una versión nueva, la app la descarga y enseña «Hay una versión nueva · Toca para actualizar». Si sales de la app sin tocarlo, al volver ya entra en la nueva.

### Al publicar un cambio

Sube **dos números** en el mismo commit, o los móviles no se enterarán del cambio:

1. `VERSION` en `sw.js` (por ejemplo `mci-v24-2026-12-02`).
2. `VERSION_APP` en `index.html` (por ejemplo `'24 · 2 dic'`).

## Estilo

Papel crema, verde bosque, terracota y mostaza. Titulares en Young Serif y texto en Onest. Ilustraciones propias en SVG (la mesa del inicio y la cesta del presupuesto).

## Archivos

- `index.html` — la app completa.
- `manifest.webmanifest` e `icons/` — nombre, colores e iconos de la app instalada.
- `sw.js` — funcionamiento sin conexión.
- `platos/` — ilustraciones de los platos (WebP); algunos platos muy parecidos comparten dibujo. Si alguna no carga, la app pinta un dibujo sencillo.

## Aviso

Los precios y formatos son de demostración y no están verificados. App independiente, no afiliada a Mercadona ni respaldada por ella.
