-- EDAI · Personas que también viajan en las rutas (aparecen como Técnico y como Apoyo en el formulario de la ruta).
-- Seguro de repetir: si ya existen, no hace nada.
insert into rt_technicians (name, area) values
  ('Nicolás Farel', 'Jefatura'),
  ('Álvaro Gutiérrez', 'Jefatura'),
  ('Guido Moreno', 'Jefatura'),
  ('Yeyson Basto', 'Jefatura')
on conflict (name) do nothing;
