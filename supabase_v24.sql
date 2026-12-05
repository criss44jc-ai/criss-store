-- CRISS' STORE · Ampliación 24: combos con precio especial y detalle de lo que debe el cliente
-- Ejecútalo UNA sola vez en Supabase → SQL Editor, DESPUÉS de supabase_v23.sql.

-- =====================================================================
-- 1 · COMBOS
-- =====================================================================
create table if not exists public.combos (
  id           bigint generated always as identity primary key,
  nombre       text not null check (length(trim(nombre)) > 0),
  descripcion  text,
  imagen_url   text,
  precio       numeric(10,2) not null check (precio >= 0),          -- precio del combo completo
  sucursal_id  bigint references public.sucursales(id) on delete set null,   -- null = todos los locales
  inicia       date,
  termina      date,
  orden        int not null default 0,
  activo       boolean not null default true,
  creado       timestamptz not null default now()
);
create table if not exists public.combo_items (
  id          bigint generated always as identity primary key,
  combo_id    bigint not null references public.combos(id) on delete cascade,
  producto_id bigint not null references public.productos(id),
  cantidad    int not null check (cantidad between 1 and 50),
  unique (combo_id, producto_id)
);
alter table public.combos      enable row level security;
alter table public.combo_items enable row level security;
create policy "admin combos"      on public.combos      for all to authenticated using (true) with check (true);
create policy "admin combo items" on public.combo_items for all to authenticated using (true) with check (true);

-- Cada pedido de un combo queda como una fila por producto, marcada con el combo al que pertenece
alter table public.compras add column if not exists combo_id     bigint references public.combos(id) on delete set null;
alter table public.compras add column if not exists combo_nombre text;
alter table public.compras add column if not exists combo_ref    uuid;

-- Los combos que puede ver la tienda de un local, con su precio, lo que ahorra y cuántos quedan
create or replace function public.combos_tienda(p_sucursal bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v bigint; v_madre bigint; v_hoy date := (now() at time zone 'America/Panama')::date; r jsonb;
begin
  select l.id into v from public.local_tienda(p_sucursal) l;
  select s.id into v_madre from public.sucursales s where s.es_madre limit 1;
  select coalesce(jsonb_agg(t.j order by t.orden, t.id desc), '[]'::jsonb) into r
  from (
    select c.id, c.orden,
      jsonb_build_object(
        'id', c.id, 'nombre', c.nombre, 'descripcion', c.descripcion, 'imagen_url', c.imagen_url, 'precio', c.precio,
        'normal', (select coalesce(sum(coalesce(p.precio, 0) * ci.cantidad), 0)
                     from public.combo_items ci join public.productos p on p.id = ci.producto_id where ci.combo_id = c.id),
        'items', (select coalesce(jsonb_agg(jsonb_build_object('nombre', p.nombre, 'cantidad', ci.cantidad) order by ci.id), '[]'::jsonb)
                    from public.combo_items ci join public.productos p on p.id = ci.producto_id where ci.combo_id = c.id),
        'max', (select coalesce(min((case when v = v_madre then p.stock
                                          else coalesce((select ss.cantidad from public.stock_sucursal ss where ss.sucursal_id = v and ss.producto_id = p.id), 0) end) / ci.cantidad), 0)::int
                  from public.combo_items ci join public.productos p on p.id = ci.producto_id where ci.combo_id = c.id)
      ) as j
    from public.combos c
    where c.activo and (c.inicia is null or c.inicia <= v_hoy) and (c.termina is null or c.termina >= v_hoy)
      and (c.sucursal_id is null or c.sucursal_id = v)
      and exists (select 1 from public.combo_items x where x.combo_id = c.id)
      and not exists (select 1 from public.combo_items ci join public.productos p on p.id = ci.producto_id
                       where ci.combo_id = c.id and not p.activo)
      and not exists (select 1 from public.combo_items ci join public.producto_oculto o on o.producto_id = ci.producto_id and o.sucursal_id = v
                       where ci.combo_id = c.id)
  ) t;
  return r;
end $$;

-- Pedir un combo: usa registrar_compra por cada producto (descuenta el inventario del local, valida existencias y fechas)
-- y reparte el precio del combo entre los productos para que las ganancias salgan bien.
create or replace function public.registrar_combo(p_cliente text, p_combo bigint, p_cantidad int default 1,
                                                  p_modalidad text default 'inmediato', p_sucursal bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.combos%rowtype; v_loc bigint; v_hoy date := (now() at time zone 'America/Panama')::date;
  it record; r jsonb; v_ref uuid := gen_random_uuid(); v_total numeric; v_w numeric; v_n int; v_i int := 0;
  v_acum numeric := 0; v_monto numeric; v_vence date; v_fact text;
begin
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 20 then raise exception 'Cantidad no válida'; end if;
  select l.id into v_loc from public.local_tienda(p_sucursal) l;
  select * into c from public.combos
   where id = p_combo and activo and (inicia is null or inicia <= v_hoy) and (termina is null or termina >= v_hoy)
     and (sucursal_id is null or sucursal_id = v_loc);
  if not found then raise exception 'Este combo ya no está disponible'; end if;
  select count(*), sum(coalesce(p.precio, 0) * ci.cantidad) into v_n, v_w
    from public.combo_items ci join public.productos p on p.id = ci.producto_id where ci.combo_id = c.id;
  if v_n = 0 then raise exception 'Este combo no tiene productos'; end if;
  v_total := round(c.precio * p_cantidad, 2);
  for it in select ci.cantidad, p.codigo, coalesce(p.precio, 0) as precio
              from public.combo_items ci join public.productos p on p.id = ci.producto_id
             where ci.combo_id = c.id order by ci.id loop
    v_i := v_i + 1;
    r := public.registrar_compra(p_cliente, it.codigo, it.cantidad * p_cantidad, p_modalidad, p_sucursal);
    v_fact := r->>'factura'; v_vence := (r->>'vence')::date;
    if v_i = v_n then v_monto := v_total - v_acum;                                   -- el último absorbe los centavos de redondeo
    elsif coalesce(v_w, 0) > 0 then v_monto := round(v_total * (it.precio * it.cantidad) / v_w, 2);
    else v_monto := round(v_total / v_n, 2);
    end if;
    v_acum := v_acum + v_monto;
    update public.compras set monto = v_monto, combo_id = c.id, combo_nombre = c.nombre, combo_ref = v_ref
     where factura = v_fact and cliente_id = p_cliente;
  end loop;
  return jsonb_build_object('combo', c.nombre, 'cantidad', p_cantidad, 'total', v_total, 'vence', v_vence);
end $$;

-- =====================================================================
-- 2 · LO QUE DEBE EL CLIENTE, con el combo al que pertenece cada pedido
-- =====================================================================
drop function if exists public.mis_pedidos(text);
create function public.mis_pedidos(p_cliente text)
returns table (id bigint, factura text, producto text, cantidad int, monto numeric, pagado numeric,
               fecha timestamptz, vence date, modalidad text, pagada boolean, historico boolean,
               combo_nombre text, combo_ref uuid)
language sql stable security definer set search_path = public as $$
  select c.id, c.factura, c.producto_nombre, c.cantidad, c.monto, c.pagado, c.fecha, c.vence, c.modalidad, c.pagada, c.historico,
         c.combo_nombre, c.combo_ref
  from public.compras c
  where c.cliente_id = p_cliente and not c.pagada
  order by c.vence, c.id;
$$;

grant execute on function public.combos_tienda(bigint)                          to anon, authenticated;
grant execute on function public.registrar_combo(text, bigint, int, text, bigint) to anon, authenticated;
grant execute on function public.mis_pedidos(text)                              to anon, authenticated;
