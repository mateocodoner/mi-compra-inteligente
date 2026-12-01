-- =====================================================================
--  Mi Compra Inteligente · HISTORIAL DE PRECIOS
--  Pégalo en Supabase → SQL Editor → New query → Run. Se puede repetir sin perder datos.
--
--  Solo escribe la tarea automática de GitHub, con la clave secreta guardada en
--  GitHub Secrets. La app NO lee estas tablas: lee el archivo precios/<súper>.json.
--  Con la clave pública no se pueden leer ni tocar.
-- =====================================================================
create table if not exists public.precios_historial (
  id          bigserial primary key,
  supermercado text not null,
  fecha       timestamptz not null default now(),
  modo        text not null check (modo in ('real','ficticio')),
  precios     jsonb not null,
  descartados jsonb not null default '[]',
  sin_dato    jsonb not null default '[]'
);
create index if not exists precios_historial_super_fecha on public.precios_historial (supermercado, fecha desc);

create table if not exists public.precios_actuales (
  id          text primary key,                 -- "<súper>:<producto>"
  supermercado text not null,
  producto    text not null,
  precio      numeric(8,2) not null check (precio > 0),
  fecha       timestamptz not null,
  ficticio    boolean not null
);

alter table public.precios_historial enable row level security;
alter table public.precios_actuales  enable row level security;
revoke all on public.precios_historial, public.precios_actuales from anon, authenticated, public;

-- La tarea automática (clave secreta = rol service_role) sí puede escribir
grant select, insert, update, delete on public.precios_historial, public.precios_actuales to service_role;
grant usage, select on sequence public.precios_historial_id_seq to service_role;
