-- EDAI · Panel de métricas (combustible y rutas): permiso nuevo y lectura de los datos que grafica. Seguro de repetir.
-- Quien tenga este permiso ve las gráficas y puede LEER (no editar) los datos de combustible y de rutas.
alter table user_modules drop constraint if exists user_modules_module_check;
alter table user_modules add constraint user_modules_module_check
  check (module in ('combustible','inspecciones','inspecciones_ver','rutas','tractores','implementos','metricas'));

drop policy if exists "metricas ver vehiculos" on vehicles;
create policy "metricas ver vehiculos" on vehicles for select to authenticated using (has_module('metricas'));
drop policy if exists "metricas ver cargas" on loads;
create policy "metricas ver cargas" on loads for select to authenticated using (has_module('metricas'));
drop policy if exists "metricas ver salidas" on transfers;
create policy "metricas ver salidas" on transfers for select to authenticated using (has_module('metricas'));
drop policy if exists "metricas ver rutas" on rt_routes;
create policy "metricas ver rutas" on rt_routes for select to authenticated using (has_module('metricas'));
drop policy if exists "metricas ver solicitudes" on rt_requests;
create policy "metricas ver solicitudes" on rt_requests for select to authenticated using (has_module('metricas'));
drop policy if exists "metricas ver tecnicos" on rt_technicians;
create policy "metricas ver tecnicos" on rt_technicians for select to authenticated using (has_module('metricas'));
