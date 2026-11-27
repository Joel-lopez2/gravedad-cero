-- Gravedad Cero: progreso de los pilotos en Supabase.
-- Pegar entero en Supabase > SQL Editor > New query > Run.
--
-- La tabla está cerrada (RLS sin políticas): nadie puede leerla ni escribirla directamente con la clave pública.
-- El juego solo usa estas tres funciones, que piden el código secreto del piloto (GC-XXXX-XXXX-XXXX-XXXX).
-- En la tabla se guarda la huella sha256 del código, nunca el código.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.pilotos (
  id text primary key,                      -- huella del código del piloto
  data jsonb not null,                      -- { xp, lastDay, stats: { matches, wins, kills, ... } }
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.pilotos enable row level security;

-- huella del código: mayúsculas, sin guiones ni espacios y sin el "GC" del principio (igual que en el juego)
create or replace function public.piloto_huella(code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest('gravedad-cero:' || regexp_replace(upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')), '^GC', ''), 'sha256'), 'hex')
$$;

-- crea un piloto nuevo y devuelve su código (solo se ve esta vez; el juego lo guarda en el navegador)
create or replace function public.piloto_nuevo() returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; b bytea; i int;
  d jsonb := '{"xp":0,"lastDay":null,"stats":{"matches":0,"wins":0,"kills":0,"deaths":0,"assists":0,"best":0,"heads":0,"minutes":0}}';
begin
  loop
    b := gen_random_bytes(16); c := '';
    for i in 0..15 loop c := c || substr(alfabeto, (get_byte(b, i) & 31) + 1, 1); end loop;
    exit when not exists (select 1 from pilotos where id = piloto_huella(c));
  end loop;
  insert into pilotos (id, data) values (piloto_huella(c), d);
  return json_build_object('code', 'GC-' || substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4) || '-' || substr(c, 13, 4), 'profile', d);
end $$;

-- abre un piloto con su código (null si no existe)
create or replace function public.piloto_abrir(code text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select data from pilotos where id = piloto_huella(code)
$$;

-- guarda el progreso. Límites contra trampas fáciles: la experiencia nunca baja ni sube más de 6000 de golpe
-- (una partida da bastante menos) y los datos ocupan poco.
create or replace function public.piloto_guardar(code text, nuevo jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare viejo jsonb; xv numeric; xn numeric;
begin
  if nuevo is null or length(nuevo::text) > 4000 then return false; end if;
  select data into viejo from pilotos where id = piloto_huella(code);
  if viejo is null then return false; end if;
  xv := coalesce((viejo->>'xp')::numeric, 0); xn := coalesce((nuevo->>'xp')::numeric, -1);
  if xn < xv or xn > xv + 6000 then return false; end if;
  update pilotos set data = nuevo, actualizado = now() where id = piloto_huella(code);
  return true;
end $$;

revoke all on function public.piloto_nuevo(), public.piloto_abrir(text), public.piloto_guardar(text, jsonb), public.piloto_huella(text) from public;
grant execute on function public.piloto_nuevo(), public.piloto_abrir(text), public.piloto_guardar(text, jsonb) to anon, authenticated;
