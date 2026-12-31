INSERT INTO "meal_types" ("id", "name") VALUES
  (1, 'Desayuno'),
  (2, 'Comida'),
  (3, 'Cena'),
  (4, 'Merienda'),
  (5, 'Snack')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('meal_types', 'id'), (SELECT max("id") FROM "meal_types"));
