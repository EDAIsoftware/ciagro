-- EDAI · Fecha de llegada del técnico al cliente: puede quedar vacía, ser estimada o confirmada (la edita quien recibe el aviso del técnico). Seguro de repetir.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'rt_requests' and column_name = 'visit_confirmed') then
    alter table rt_requests add column visit_confirmed boolean not null default false;
    update rt_requests set visit_confirmed = true where status = 'hecha' and visit_date is not null;
  end if;
end $$;
