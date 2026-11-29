-- CRISS' STORE · Ampliación 23: el cliente solo ve lo que falta por pagar, avisos de pago, tamaño de la mascota y fotos del menú
-- Ejecútalo UNA sola vez en Supabase → SQL Editor, DESPUÉS de supabase_v22.sql.

-- =====================================================================
-- 1 · EL CLIENTE SOLO VE LO QUE TODAVÍA NO HA PAGADO
-- =====================================================================
create or replace function public.mis_pedidos(p_cliente text)
returns table (id bigint, factura text, producto text, cantidad int, monto numeric, pagado numeric,
               fecha timestamptz, vence date, modalidad text, pagada boolean, historico boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.factura, c.producto_nombre, c.cantidad, c.monto, c.pagado, c.fecha, c.vence, c.modalidad, c.pagada, c.historico
  from public.compras c
  where c.cliente_id = p_cliente and not c.pagada
  order by c.vence, c.id;
$$;

-- =====================================================================
-- 2 · AJUSTES PÚBLICOS: avisos de pago y tamaño de la mascota
-- =====================================================================
create or replace function public.config_tienda()
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object(
    'mascota_pos',       (select a.valor from public.ajustes a where a.clave = 'mascota_pos'),
    'mascota_mover',     coalesce((select a.valor from public.ajustes a where a.clave = 'mascota_mover'), 'si'),
    'mascota_tamano',    coalesce((select a.valor from public.ajustes a where a.clave = 'mascota_tamano'), 'grande'),
    'aviso_pago_activo', coalesce((select a.valor from public.ajustes a where a.clave = 'aviso_pago_activo'), 'si'),
    'aviso_pago_dias',   coalesce((select a.valor from public.ajustes a where a.clave = 'aviso_pago_dias'), '3'));
$$;

-- =====================================================================
-- 3 · FOTOS EN EL MENÚ (secciones y portada)
-- =====================================================================
alter table public.grupos add column if not exists imagen_url text;

-- Devuelve la foto de cada sección: "g:<nombre del grupo>", "c:<categoría>" y "portada"
create or replace function public.secciones_fotos()
returns table (clave text, imagen_url text)
language sql stable security definer set search_path = public as $$
  select 'g:' || g.nombre, g.imagen_url from public.grupos g where g.activo and g.imagen_url is not null
  union all
  select replace(a.clave, 'foto_cat_', 'c:'), a.valor from public.ajustes a where a.clave like 'foto_cat_%' and nullif(a.valor, '') is not null
  union all
  select 'portada', a.valor from public.ajustes a where a.clave = 'menu_portada' and nullif(a.valor, '') is not null;
$$;

grant execute on function public.mis_pedidos(text)    to anon, authenticated;
grant execute on function public.config_tienda()      to anon, authenticated;
grant execute on function public.secciones_fotos()    to anon, authenticated;
