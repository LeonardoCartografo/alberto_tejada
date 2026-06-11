-- Poblacion por distrito de la Provincia de Lima (43 distritos)
-- Fuente: jurisdiccion_peru.xlsx (poblacion_total_2025). Join por id = id_distrito.
-- Aditivo y no destructivo.
BEGIN;

ALTER TABLE presentaciones.provincia_lima
  ADD COLUMN IF NOT EXISTS poblacion bigint,
  ADD COLUMN IF NOT EXISTS porcentaje_poblacion numeric;

UPDATE presentaciones.provincia_lima pl
SET poblacion = v.pob
FROM (VALUES
  (824, 1844),
  (845, 429022),
  (846, 44212),
  (847, 112788),
  (848, 154448),
  (849, 20109),
  (850, 24977),
  (851, 9873),
  (852, 10886),
  (951, 96400),
  (952, 727548),
  (953, 45395),
  (954, 374777),
  (955, 418717),
  (956, 435430),
  (957, 436864),
  (958, 448698),
  (959, 491837),
  (960, 809585),
  (961, 609647),
  (962, 243039),
  (963, 228711),
  (964, 171476),
  (965, 370789),
  (966, 310169),
  (967, 98813),
  (968, 104430),
  (969, 269361),
  (970, 64262),
  (971, 122811),
  (972, 77698),
  (973, 103257),
  (974, 137758),
  (975, 64227),
  (976, 189349),
  (977, 105902),
  (978, 185850),
  (979, 228739),
  (980, 1296154),
  (981, 44464),
  (982, 80615),
  (983, 188805),
  (984, 37460)
) AS v(id, pob)
WHERE pl.id = v.id;

-- porcentaje = poblacion del distrito / poblacion total de la provincia de Lima
UPDATE presentaciones.provincia_lima
SET porcentaje_poblacion = poblacion::numeric
  / NULLIF((SELECT SUM(poblacion) FROM presentaciones.provincia_lima WHERE poblacion IS NOT NULL), 0)
WHERE poblacion IS NOT NULL;

COMMIT;
