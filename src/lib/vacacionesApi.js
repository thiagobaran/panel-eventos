import { supabase, isSupabaseConfigured } from "./supabaseClient";

/* Vacaciones del personal (rangos de fechas por persona) y pares de personas que
   no pueden estar de vacaciones el mismo día (cumplen roles parecidos). */

const T_VAC = "vacaciones";
const T_INC = "vacaciones_incompatibles";
const LOCAL_VAC = "vacaciones-data-v1";
const LOCAL_INC = "vacaciones-incompatibles-data-v1";

const vacToDb = (v) => ({ id: v.id, persona_id: v.personaId, desde: v.desde, hasta: v.hasta, nota: v.nota || null });
const vacFromDb = (r) => ({ id: r.id, personaId: r.persona_id, desde: r.desde, hasta: r.hasta, nota: r.nota || "" });
const incToDb = (x) => ({ id: x.id, persona_a: x.personaA, persona_b: x.personaB });
const incFromDb = (r) => ({ id: r.id, personaA: r.persona_a, personaB: r.persona_b });

function loadLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
}
function saveLocal(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

async function listTabla(table, localKey, fromDb) {
  if (!isSupabaseConfigured) return loadLocal(localKey);
  const { data, error } = await supabase.from(table).select("*");
  if (error) throw error;
  return (data || []).map(fromDb);
}
async function upsertTabla(table, localKey, toDb, fromDb, obj) {
  const item = { ...obj, id: obj.id || crypto.randomUUID() };
  if (!isSupabaseConfigured) {
    const data = loadLocal(localKey);
    const idx = data.findIndex((x) => x.id === item.id);
    if (idx >= 0) data[idx] = item; else data.push(item);
    saveLocal(localKey, data);
    return item;
  }
  const { data, error } = await supabase.from(table).upsert(toDb(item)).select().single();
  if (error) throw error;
  return fromDb(data);
}
async function deleteTabla(table, localKey, id) {
  if (!isSupabaseConfigured) {
    saveLocal(localKey, loadLocal(localKey).filter((x) => x.id !== id));
    return;
  }
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw error;
}
function subscribeTabla(table, onChange) {
  if (!isSupabaseConfigured) return () => {};
  const channel = supabase
    .channel(`${table}-changes`)
    .on("postgres_changes", { event: "*", schema: "public", table }, onChange)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export const listVacaciones = () => listTabla(T_VAC, LOCAL_VAC, vacFromDb);
export const upsertVacacion = (v) => upsertTabla(T_VAC, LOCAL_VAC, vacToDb, vacFromDb, v);
export const deleteVacacion = (id) => deleteTabla(T_VAC, LOCAL_VAC, id);
export const subscribeVacaciones = (cb) => subscribeTabla(T_VAC, cb);

export const listIncompatibles = () => listTabla(T_INC, LOCAL_INC, incFromDb);
export const upsertIncompatible = (x) => upsertTabla(T_INC, LOCAL_INC, incToDb, incFromDb, x);
export const deleteIncompatible = (id) => deleteTabla(T_INC, LOCAL_INC, id);
export const subscribeIncompatibles = (cb) => subscribeTabla(T_INC, cb);
