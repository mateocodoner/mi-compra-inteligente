-- =====================================================================
--  Mi Compra Inteligente · USUARIOS Y OPINIONES (CRM básico)
--  Pégalo entero en Supabase → SQL Editor → New query → Run.
--  Se puede ejecutar varias veces sin perder datos.
--
--  Qué guarda:
--   · usuarios: un número al azar por móvil (sin nombre ni email), cuándo
--     empezó, cuándo volvió, cuántas veces abrió la app, hizo la lista o
--     terminó una compra. Solo si la persona acepta ayudar a mejorar la app.
--   · opiniones: nota de 1 a 5, comentario y, si la persona quiere, su email.
--
--   · entradas: cuántas veces se abre la app cada día y cuántos móviles la
--     abren por primera vez. Se cuenta a todo el mundo, sin pedir nada y sin
--     guardar ningún identificador: solo números.
--   · temas: lo que la persona marca en su opinión (menú, lista, recetas…).
--
--  Seguridad:
--   · Con la clave pública NO se pueden leer ni tocar las tablas.
--   · La app solo puede llamar a 4 funciones: apuntar un uso, contar una
--     entrada, dejar una opinión y ver el resumen (solo números, sin emails ni comentarios).
--   · Los comentarios y emails solo los ves tú, en Supabase → Table Editor.
-- =====================================================================

create table if not exists public.usuarios (
  id           uuid primary key,
  creado_en    timestamptz not null default now(),
  ultima_vez   timestamptz not null default now(),
  dias_activo  int not null default 1,
  aperturas    int not null default 0,
  listas       int not null default 0,
  compras      int not null default 0,
  supermercado text check (char_length(supermercado) <= 30),
  personas     int check (personas between 1 and 20),
  version_app  text check (char_length(version_app) <= 30)
);

create table if not exists public.opiniones (
  id           bigserial primary key,
  usuario      uuid references public.usuarios(id) on delete set null,
  creada_en    timestamptz not null default now(),
  nota         int not null check (nota between 1 and 5),
  comentario   text check (char_length(comentario) <= 1500),
  email        text check (email is null or (char_length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  acepta_contacto boolean not null default false
);

-- Entradas: un contador por día, sin identificar a nadie
create table if not exists public.entradas (
  dia      date primary key,
  entradas int not null default 0,
  nuevos   int not null default 0
);
alter table public.opiniones add column if not exists temas text[];

alter table public.entradas  enable row level security;
alter table public.usuarios  enable row level security;
alter table public.opiniones enable row level security;
revoke all on public.usuarios, public.opiniones, public.entradas from anon, authenticated, public;
revoke all on sequence public.opiniones_id_seq from anon, authenticated, public;

-- Apuntar un uso: 'abre' (una vez al día), 'lista' o 'compra'
create or replace function public.apuntar_uso(p_id uuid, p_evento text, p_super text, p_personas int, p_version text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_id is null or p_evento not in ('abre','lista','compra') then raise exception 'uso no válido'; end if;
  insert into public.usuarios(id, supermercado, personas, version_app)
  values (p_id, left(p_super,30), case when p_personas between 1 and 20 then p_personas end, left(p_version,30))
  on conflict (id) do nothing;
  update public.usuarios set
    dias_activo  = dias_activo + case when ultima_vez::date < now()::date then 1 else 0 end,
    ultima_vez   = now(),
    aperturas    = aperturas + (p_evento = 'abre')::int,
    listas       = listas    + (p_evento = 'lista')::int,
    compras      = compras   + (p_evento = 'compra')::int,
    supermercado = coalesce(left(p_super,30), supermercado),
    personas     = coalesce(case when p_personas between 1 and 20 then p_personas end, personas),
    version_app  = coalesce(left(p_version,30), version_app)
  where id = p_id;
end $$;

-- Contar una entrada: «ha entrado alguien» (y si es la primera vez en ese móvil)
create or replace function public.contar_entrada(p_nuevo boolean)
returns void language sql security definer set search_path = public as $$
  insert into public.entradas(dia, entradas, nuevos)
  values ((now() at time zone 'Europe/Madrid')::date, 1, case when coalesce(p_nuevo,false) then 1 else 0 end)
  on conflict (dia) do update set
    entradas = public.entradas.entradas + 1,
    nuevos   = public.entradas.nuevos + case when coalesce(p_nuevo,false) then 1 else 0 end;
$$;

-- Dejar una opinión (como mucho 3 al día por móvil, para evitar abusos)
drop function if exists public.dejar_opinion(uuid,int,text,text,boolean);
create or replace function public.dejar_opinion(p_id uuid, p_nota int, p_comentario text, p_email text, p_acepta boolean, p_temas text[] default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_nota is null or p_nota not between 1 and 5 then raise exception 'nota no válida'; end if;
  if (select count(*) from public.opiniones where usuario = p_id and creada_en > now() - interval '1 day') >= 3 then
    raise exception 'demasiadas opiniones hoy';
  end if;
  insert into public.usuarios(id) values (p_id) on conflict (id) do nothing;
  insert into public.opiniones(usuario, nota, comentario, email, acepta_contacto, temas)
  values (p_id, p_nota, nullif(left(trim(p_comentario),1500),''),
          case when coalesce(p_acepta,false) then nullif(lower(trim(p_email)),'') end,
          coalesce(p_acepta,false) and nullif(trim(p_email),'') is not null,
          (select array_agg(t) from (select distinct t from unnest(p_temas) t where t in ('menu','lista','recetas','despensa','ahorro','diseno','otro') limit 7) x));
end $$;

-- Resumen para el panel: solo números, nada personal
create or replace function public.resumen()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'moviles',             (select coalesce(sum(nuevos),0) from public.entradas),
    'entradas_total',      (select coalesce(sum(entradas),0) from public.entradas),
    'entradas_hoy',        (select coalesce(sum(entradas),0) from public.entradas where dia = (now() at time zone 'Europe/Madrid')::date),
    'entradas_7_dias',     (select coalesce(sum(entradas),0) from public.entradas where dia > (now() at time zone 'Europe/Madrid')::date - 7),
    'temas',               (select coalesce(jsonb_object_agg(t, n), '{}'::jsonb) from (select t, count(*) n from public.opiniones, unnest(temas) t group by t) x),
    'usuarios',            (select count(*) from public.usuarios),
    'activos_7_dias',      (select count(*) from public.usuarios where ultima_vez > now() - interval '7 days'),
    'vuelven',             (select count(*) from public.usuarios where dias_activo >= 2),
    'hicieron_lista',      (select count(*) from public.usuarios where listas > 0),
    'terminaron_compra',   (select count(*) from public.usuarios where compras > 0),
    'opiniones',           (select count(*) from public.opiniones),
    'personas_opinan',     (select count(distinct usuario) from public.opiniones),
    'nota_media',          (select round(avg(nota)::numeric, 2) from public.opiniones),
    'notas',               (select coalesce(jsonb_object_agg(nota, n), '{}'::jsonb) from (select nota, count(*) n from public.opiniones group by nota) x),
    'con_contacto',        (select count(*) from public.opiniones where acepta_contacto),
    'por_dia',             (select coalesce(jsonb_agg(jsonb_build_object('dia', d, 'nuevos', n) order by d), '[]'::jsonb)
                            from (select creado_en::date d, count(*) n from public.usuarios group by 1 order by 1 desc limit 30) x),
    'supermercados',       (select coalesce(jsonb_object_agg(coalesce(supermercado,'?'), n), '{}'::jsonb) from (select supermercado, count(*) n from public.usuarios group by 1) x)
  );
$$;

revoke all on function public.apuntar_uso(uuid,text,text,int,text), public.dejar_opinion(uuid,int,text,text,boolean,text[]), public.contar_entrada(boolean), public.resumen() from public;
grant execute on function public.apuntar_uso(uuid,text,text,int,text), public.dejar_opinion(uuid,int,text,text,boolean,text[]), public.contar_entrada(boolean), public.resumen() to anon, authenticated;

-- =====================================================================
--  NOTIFICACIONES («Uy, ¿qué habrá nuevo?»)
--  Guarda la dirección de aviso de cada móvil que dice que sí.
--  Solo se puede leer con la clave secreta, que vive en GitHub Secrets.
-- =====================================================================
create table if not exists public.suscripciones (
  endpoint   text primary key check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  usuario    uuid,
  creada_en  timestamptz not null default now()
);
alter table public.suscripciones enable row level security;
revoke all on public.suscripciones from anon, authenticated, public;

create or replace function public.guardar_suscripcion(p_endpoint text, p_p256dh text, p_auth text, p_id uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.suscripciones(endpoint, p256dh, auth, usuario) values (p_endpoint, p_p256dh, p_auth, p_id)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, usuario = excluded.usuario;
$$;
create or replace function public.borrar_suscripcion(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.suscripciones where endpoint = p_endpoint;
$$;
revoke all on function public.guardar_suscripcion(text,text,text,uuid), public.borrar_suscripcion(text) from public;
grant execute on function public.guardar_suscripcion(text,text,text,uuid), public.borrar_suscripcion(text) to anon, authenticated;
