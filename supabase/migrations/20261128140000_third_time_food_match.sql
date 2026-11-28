-- Tercer tiempo: cada plato es de un partido (src/features/tercer-tiempo/food.svelte.js).
--
-- Antes la lista de comida era una sola para todos los partidos: los platos del
-- partido anterior seguían ocupando los huecos y el grupo que cocinaba después no se
-- podía apuntar hasta que cada una quitaba el suyo.
--
-- match_id es el id del partido en att_events. Los platos que ya había se quedan con
-- match_id vacío: la app los asigna por fecha al primer partido en casa del día en que
-- se apuntaron o posterior, así que no hace falta tocarlos.
alter table public.third_time_food add column if not exists match_id text;

create index if not exists third_time_food_match_idx on public.third_time_food (match_id);
