-- EDAI · Baterías de las camionetas: foto, fecha de colocación y de vencimiento (para saber cuáles cambiar). Seguro de repetir.
create table if not exists insp_batteries (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references insp_vehicles on delete cascade,
  photo text,
  installed_on date not null default current_date,
  expires_on date not null,
  brand text not null default '',
  note text not null default '',
  created_by uuid default auth.uid(),
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists insp_batteries_vehicle on insp_batteries (vehicle_id, installed_on desc);
alter table insp_batteries enable row level security;
drop policy if exists "ver baterias" on insp_batteries;
create policy "ver baterias" on insp_batteries for select to authenticated using (has_module('inspecciones') or has_module('inspecciones_ver'));
drop policy if exists "registrar baterias" on insp_batteries;
create policy "registrar baterias" on insp_batteries for insert to authenticated with check (has_module('inspecciones') and created_by = auth.uid());
drop policy if exists "admin edita baterias" on insp_batteries;
create policy "admin edita baterias" on insp_batteries for update to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admin borra baterias" on insp_batteries;
create policy "admin borra baterias" on insp_batteries for delete to authenticated using (is_admin());
