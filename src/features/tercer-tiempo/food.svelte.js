// --- Comida del tercer tiempo, por categorías con un número de huecos limitado ---
// Rejilla "Qué llevamos" del detalle, marcas ✓/✕ del día de partido y el modal para
// apuntarse (una misma o a una compañera).
//
// Los platos no son reactivos: igual que antes, la rejilla guarda una "foto" de lo que
// tiene que mostrar cada vez que se pinta (renderThirdTimeFood()).
//
// Cada partido tiene su propia lista (columna match_id): la rejilla del detalle enseña
// la del partido que se está viendo, y la del partido siguiente empieza vacía. Los
// platos guardados antes de existir match_id se reparten por fecha: cuentan para el
// primer partido en casa de ese día o posterior (ver foodMatchId()).
import { supabase } from '../../lib/supabase.js';
import { auth, toRemotePlayerId } from '../../lib/session.svelte.js';
import { currentUserId, roster, rosterById } from '../../lib/roster.js';
import { displayName } from '../../lib/names.js';
import { attEventIso, todayLocalIso } from '../../lib/dates.js';
import { t } from '../../lib/i18n.svelte.js';
import { thirdTimeCurrentMatch, thirdTimeActiveMatch, thirdTimeMatches } from './groups.js';
import { checkThirdTimeAutoFines } from './auto-fines.js';
import { canManageThirdTimeFood } from '../../lib/permissions.js';

// Nota: a "Dulce" no le diste un límite concreto, así que le he puesto 3 huecos
// igual que la mayoría de categorías; dímelo si lo quieres distinto.
export const foodCategories = [
  { key: 'pasta', label: 'Pasta', limit: 3, emoji: '🍝' },
  { key: 'arroz', label: 'Arroz / Legumbres', limit: 3, emoji: '🍚' },
  { key: 'empanadas', label: 'Empanadas', limit: 2, emoji: '🥟' },
  { key: 'tortilla', label: 'Tortilla', limit: 2, emoji: '🍳' },
  { key: 'picar', label: 'Para picar', limit: 3, emoji: '🍟' },
  { key: 'dulce', label: 'Dulce', limit: 3, emoji: '🍰' },
  { key: 'otros', label: 'Otros', limit: 3, emoji: '🍽️' },
];
// Todos los platos de todos los partidos, en orden de creación.
let foodEntries = [];

// Cada entrada de comida se guarda en la tabla "third_time_food" de Supabase (igual
// que multas y cambios de turno), para que apuntarse, marcar traído/no traído o
// quitarse se vea al momento desde cualquier cuenta.
function foodRowToLocal(row) {
  const authUserId = auth.userId;
  const toLocalId = (id) => (id && id === authUserId ? 'me' : id);
  return {
    id: row.id, category: row.category, detail: row.detail, playerId: toLocalId(row.player_id),
    status: row.status || null, matchId: row.match_id || null, createdAt: row.created_at || null,
  };
}

function localIsoOf(timestamp) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Partido al que pertenece un plato. Los antiguos (sin match_id) son del primer partido
// en casa del día en que se apuntaron o posterior: uno apuntado después del último
// partido es del siguiente, y uno de antes de un partido ya jugado se queda en ese.
// Se calcula al pintar (y no al cargar) porque los partidos pueden llegar después.
export function foodMatchId(entry) {
  if (entry.matchId) return entry.matchId;
  const matches = thirdTimeMatches();
  if (!matches.length) return null;
  const day = entry.createdAt ? localIsoOf(entry.createdAt) : todayLocalIso();
  const match = matches.find((m) => attEventIso(m) >= day) || matches[matches.length - 1];
  return match.id;
}

// Los platos de un partido en una categoría, en orden de creación.
function entriesFor(matchId, catKey) {
  if (!matchId) return [];
  return foodEntries.filter((e) => e.category === catKey && foodMatchId(e) === matchId);
}

// Busca si una jugadora ya se ha apuntado a algo para un partido (en cualquier
// categoría) y qué es.
export function findFoodEntryForPlayer(playerId, matchId) {
  for (const cat of foodCategories) {
    const entries = entriesFor(matchId, cat.key);
    const idx = entries.findIndex((e) => e.playerId === playerId);
    if (idx !== -1) return { category: cat, entry: entries[idx], index: idx };
  }
  return null;
}

// Partido cuya rejilla se ve (el del detalle abierto, o el actual).
function viewedMatchId() {
  return thirdTimeActiveMatch()?.match.id || null;
}

// El día del tercer tiempo es el mismo día que el partido que marca el turno actual
export function isThirdTimeDay() {
  const current = thirdTimeCurrentMatch();
  if (!current) return false;
  return attEventIso(current.match) === todayLocalIso();
}

export async function loadThirdTimeFood() {
  const { data, error } = await supabase.from('third_time_food').select('*').order('created_at', { ascending: true });
  if (error) { console.error('No se pudo cargar la lista de comida', error); return; }
  foodEntries = (data || []).map(foodRowToLocal).filter((e) => foodCategories.some((c) => c.key === e.category));
  renderThirdTimeFood();
  checkThirdTimeAutoFines();
}

// ---- Rejilla "Qué llevamos": null mientras no se ha pintado nunca.
export const foodView = $state({ grid: null });

export function renderThirdTimeFood() {
  const matchId = viewedMatchId();
  // Los botones ✓/✕ solo en la lista del partido de hoy.
  const supervising = isThirdTimeDay() && canManageThirdTimeFood() && matchId === thirdTimeCurrentMatch()?.match.id;

  foodView.grid = foodCategories.map((cat) => {
    const entries = entriesFor(matchId, cat.key);
    const slots = [];
    for (let i = 0; i < cat.limit; i++) {
      const entry = entries[i];
      if (entry) {
        const player = rosterById[entry.playerId];
        const status = entry.status || null;
        slots.push({
          filled: true,
          index: i,
          status,
          text: `${String(entry.detail)} — ${player ? displayName(player) : t('sharedLineup.someone')}`,
          // Solo Comi Tercer Temps, el día del partido, tiene los botones ✓/✕. El resto
          // no tiene botones, pero sí ve el resultado: un recuadro verde con ✓ o rojo
          // con ✕ en cuanto Comi Tercer Temps lo marca.
          supervising,
          mine: entry.playerId === currentUserId,
        });
      } else {
        slots.push({ filled: false });
      }
    }
    return {
      key: cat.key,
      head: `${cat.emoji} ${t('tercer.food.' + cat.key)}`,
      count: `${entries.length}/${cat.limit}`,
      full: entries.length >= cat.limit,
      slots,
      broughtTitle: t('tercer.broughtIt'),
      missingTitle: t('tercer.didntBringIt'),
      removeTitle: t('tercer.removeMe'),
      signMeUp: t('tercer.signMeUp'),
    };
  });
}

export async function setFoodSlotStatus(catKey, index, status) {
  if (!canManageThirdTimeFood()) return;
  const entries = entriesFor(viewedMatchId(), catKey);
  if (!entries || !entries[index]) return;
  const entry = entries[index];
  // Tocar el mismo botón otra vez quita la marca (vuelve a quedar por confirmar)
  entry.status = entry.status === status ? null : status;
  renderThirdTimeFood();
  const { error } = await supabase.from('third_time_food').update({ status: entry.status }).eq('id', entry.id);
  if (error) alert(t('tercer.syncErrorApplied', { error: error.message }));
  checkThirdTimeAutoFines();
}

// ---- Modal para apuntarse a una categoría
export const foodModal = $state({
  open: false,
  // Los textos (título, subtítulo y botón) los traduce el modal a partir de estos datos,
  // así siguen el cambio de idioma.
  // undefined = todavía no se ha abierto nunca (título "Añadir"); si no, la categoría
  // (null si no se ha encontrado: "Añadir a ").
  catKey: undefined,
  // null = se apunta una misma; si no, { name } de la compañera (name null = "Alguien").
  target: null,
  detail: '',
  pickerOpen: false,
  // Todo el roster (una misma incluida), fijado al abrir el modal.
  options: [],
  selected: '',
});
let foodModalCategory = null;
let foodModalTargetPlayerId = null;
// El partido para el que se apunta: el que se veía al abrir el modal.
let foodModalMatchId = null;

export function openFoodSlotModal(catKey) {
  foodModalCategory = catKey;
  foodModalMatchId = viewedMatchId();
  foodModalTargetPlayerId = currentUserId;

  const cat = foodCategories.find((c) => c.key === catKey);
  foodModal.catKey = cat ? cat.key : null;
  foodModal.detail = '';
  foodModal.target = null;

  // Selector de compañera, cerrado por defecto (se apunta una misma)
  foodModal.pickerOpen = false;
  foodModal.options = roster.map((p) => ({ id: p.id, name: displayName(p) }));
  foodModal.selected = currentUserId;

  foodModal.open = true;
}
export function toggleFoodTeammatePicker() {
  const opening = !foodModal.pickerOpen;
  foodModal.pickerOpen = opening;

  if (!opening) {
    // Al cerrar el selector, volvemos a apuntarnos a una misma
    foodModalTargetPlayerId = currentUserId;
    foodModal.selected = currentUserId;
    updateFoodModalTargetTexts();
  }
}
export function onFoodTeammateChange(playerId) {
  foodModalTargetPlayerId = playerId;
  updateFoodModalTargetTexts();
}
function updateFoodModalTargetTexts() {
  const isMe = foodModalTargetPlayerId === currentUserId;
  const player = rosterById[foodModalTargetPlayerId];
  foodModal.target = isMe ? null : { name: player ? displayName(player) : null };
}
export function closeFoodSlotModal() {
  foodModal.open = false;
}
export async function confirmFoodSlot() {
  const detail = foodModal.detail.trim();
  if (!detail) { alert(t('tercer.writeWhatBring')); return; }

  const cat = foodCategories.find((c) => c.key === foodModalCategory);
  if (!cat || !foodModalMatchId) return;
  const matchId = foodModalMatchId;
  if (entriesFor(matchId, cat.key).length >= cat.limit) {
    alert(t('tercer.noSlotsLeft'));
    closeFoodSlotModal();
    renderThirdTimeFood();
    return;
  }

  // Por defecto se apunta la propia jugadora logueada, pero si se eligió una
  // compañera desde el selector, el plato se le asigna a ella
  const playerId = foodModalTargetPlayerId || currentUserId;
  closeFoodSlotModal();

  const { data, error } = await supabase
    .from('third_time_food')
    .insert({ category: cat.key, detail, player_id: toRemotePlayerId(playerId), match_id: matchId })
    .select()
    .single();
  if (error) {
    alert(t('tercer.saveError', { error: error.message }));
    renderThirdTimeFood();
    return;
  }
  foodEntries.push({ id: data.id, category: cat.key, detail, playerId, status: null, matchId, createdAt: data.created_at || null });
  renderThirdTimeFood();
}
export async function removeFoodSlot(catKey, index) {
  const entry = entriesFor(viewedMatchId(), catKey)[index];
  if (!entry) return;
  foodEntries = foodEntries.filter((e) => e !== entry);
  renderThirdTimeFood();
  const { error } = await supabase.from('third_time_food').delete().eq('id', entry.id);
  if (error) alert(t('tercer.removeSyncError', { error: error.message }));
}
