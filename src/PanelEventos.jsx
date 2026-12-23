import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import ReactDOM from "react-dom";
import {
  Plus, Search, Calendar, Film, Layers, Camera, Crosshair,
  Wrench, Users, Building2, Phone, FileText, Check, X,
  Trash2, Pencil, AlertTriangle, Clock, DollarSign, ChevronLeft,
  Download, Upload, WifiOff, RefreshCw, Paperclip, Receipt, Eye, EyeOff,
  LogOut, KeyRound, UserCog, ShieldCheck, Lock, Bell, CheckCircle,
  BarChart2, ChevronRight, MessageSquare, Send, Printer, Copy, Sparkles,
  Grid3x3, CalendarCheck, Plane,
} from "lucide-react";
import { listEventos, upsertEvento, deleteEvento, subscribeEventos } from "./lib/eventosApi";
import { listPersonas, upsertPersona, deletePersona, subscribePersonas } from "./lib/personasApi";
import { listClientes, upsertCliente, deleteCliente, subscribeClientes } from "./lib/clientesApi";
import {
  listCategoriasPersonal, upsertCategoriaPersonal, deleteCategoriaPersonal,
  subscribeCategoriasPersonal
} from "./lib/categoriasPersonalApi";
import {
  listSectoresPersonal, upsertSectorPersonal, deleteSectorPersonal,
  subscribeSectoresPersonal, seedSectoresPersonalIniciales,
} from "./lib/sectoresPersonalApi";
import {
  listAsistenciasRango, upsertAsistencia, deleteAsistencia, subscribeAsistencias,
} from "./lib/asistenciasApi";
import {
  listVacaciones, upsertVacacion, deleteVacacion, subscribeVacaciones,
  listIncompatibles, upsertIncompatible, deleteIncompatible, subscribeIncompatibles,
} from "./lib/vacacionesApi";
import { subirArchivo, urlArchivo, borrarArchivo } from "./lib/storageApi";
import { consultarAsistente } from "./lib/asistenteApi";
import { isSupabaseConfigured } from "./lib/supabaseClient";
import {
  listUsuarios, crearUsuario, actualizarUsuario, cambiarPassword, borrarUsuario,
  loginUsuario, seedUsuariosIniciales, ensurePruebaUser, guardarSesion, leerSesion, subscribeUsuarios,
  ROLES, perms,
} from "./lib/usuariosApi";
import {
  listLedModulos, upsertLedModulo, deleteLedModulo, subscribeLedModulos, seedLedModulosIniciales,
} from "./lib/ledModulosApi";
import {
  listLedEquipos, upsertLedEquipo, deleteLedEquipo, subscribeLedEquipos, seedLedEquiposIniciales,
} from "./lib/ledEquiposApi";
import { listEventosLed, upsertEventoLed, deleteEventoLed, subscribeEventosLed } from "./lib/eventosLedApi";
import { listClientesLed, upsertClienteLed, deleteClienteLed, subscribeClientesLed } from "./lib/clientesLedApi";

/* ---------- constantes ---------- */
const CATEGORIAS = ["VIDEO CLIP", "RODAJE SERIE", "RODAJE LARGO", "EVENTO / DEMO", "PUBLICIDAD", "STREAMING"];
const ESTUDIOS = ["1", "2", "3"];
const MONEDAS = ["ARS", "USD"];
const TIPO_PROD = ["Virtual Production", "Back Projecting"];
const TRACKEO = ["Con trackeo", "Sin trackeo"];
const MODALIDAD_RODAJE = ["En estudio", "Rodaje externo", "Servicio virtual", "Rental"];
const ROLES_EQUIPO_TECNICO = ["DIRECTOR/A", "DIRECTOR/A DE FOTOGRAFIA", "DIRECTOR/A DE ARTE", "PRODUCTOR/A", "JEFE/A DE PRODUCCION"];

// Distribución de facturación entre las dos razones sociales.
// M1 = factura con IVA · M2 = efectivo (sin IVA) · MIXTO = una parte por cada una
const DISTRIBUCION_OPCIONES = [
  { value: "M1", label: "Todo M1", help: "Factura con IVA" },
  { value: "M2", label: "Todo M2", help: "Efectivo, sin IVA" },
  { value: "MIXTO", label: "M1 + M2", help: "Mixto: parte facturado, parte efectivo" },
];
const DISTRIBUCION_FILTRO = [
  { value: "M1", label: "MG M1" },
  { value: "M2", label: "MG M2" },
  { value: "MIXTO", label: "Mixto" },
];

const MESES_ES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio",
                  "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const EST_COLORS = { "1": "#D4AF37", "2": "#9b8cff", "3": "#4FD18B" };
const PARTES_PROD = ["Armado", "Armado + Prelight", "Prelighting", "Rodaje", "Desarme"];
const PARTES_RENTAL = ["Prueba de cámara", "Salida de equipos", "Devolución"];
// Devuelve las "partes"/fases correspondientes a la modalidad de rodaje del evento:
// Rental se maneja con sus propias tres fases en vez de Armado/Prelighting/Rodaje/Desarme.
const partesDeModalidad = (modalidadRodaje) => modalidadRodaje === "Rental" ? PARTES_RENTAL : PARTES_PROD;
const PARTES_COLORS = {
  "Armado": "#4FD18B",
  "Armado + Prelight": "#F0B429",
  "Prelighting": "#9b8cff",
  "Rodaje": "#F2557A",
  "Desarme": "#64B5F6",
  "Servicio": "#22D3EE",
  "Prueba de cámara": "#7DD3FC",
  "Salida de equipos": "#FB923C",
  "Devolución": "#F472B6",
};
const getColorPartes = (partes) => {
  if (!partes || partes.length === 0) return "#D4AF37";
  const prio = ["Rodaje", "Prelighting", "Armado + Prelight", "Servicio", "Armado", "Desarme", "Prueba de cámara", "Salida de equipos", "Devolución"];
  for (const p of prio) { if (partes.includes(p)) return PARTES_COLORS[p]; }
  return "#D4AF37";
};
const getFechasEvento = (ev) => {
  const fechasPartes = new Set((ev.partes || []).flatMap((p) => p.fechas || []));
  if (fechasPartes.size > 0) return fechasPartes;
  if (ev.fecha) return new Set([ev.fecha]);
  return new Set();
};

const parseDiasFormaPago = (fp) => {
  if (!fp) return null;
  const mD = fp.match(/(\d+)\s*d[ií]as?/i);
  if (mD) return parseInt(mD[1], 10);
  const mS = fp.match(/(\d+)\s*semanas?/i);
  if (mS) return parseInt(mS[1], 10) * 7;
  const mM = fp.match(/(\d+)\s*mes(?:es)?/i);
  if (mM) return parseInt(mM[1], 10) * 30;
  return null;
};
const diasVencimientoPago = (ev) => {
  if (!ev.fecha || ev.comprobantePago) return null;
  const dias = parseDiasFormaPago(ev.formaPago);
  if (dias === null) return null;
  const vence = new Date(ev.fecha + "T12:00:00");
  vence.setDate(vence.getDate() + dias);
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);
  return Math.ceil((vence - hoy) / 86400000);
};

// Cronograma de cuotas de pago/facturación: cada cuota tiene fecha fija o días desde
// la fecha del evento (uno de los dos). fechaCuota() resuelve la fecha absoluta,
// diasParaCuota() devuelve cuántos días faltan (negativo = vencida).
const fechaCuota = (ev, cuota) => {
  if (cuota.fecha) return new Date(cuota.fecha + "T12:00:00");
  if (!ev.fecha) return null;
  const dias = Number(cuota.dias) || 0;
  const f = new Date(ev.fecha + "T12:00:00");
  f.setDate(f.getDate() + dias);
  return f;
};
const diasParaCuota = (ev, cuota) => {
  const f = fechaCuota(ev, cuota);
  if (!f) return null;
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);
  return Math.ceil((f - hoy) / 86400000);
};

const C = {
  bg: "#000000",
  panel: "#141414",
  panel2: "#1F1B12",
  border: "#3A3122",
  text: "#F5F1E8",
  dim: "#A39A88",
  gold: "#D4AF37",
  onGold: "#1A1400",
  amber: "#F0B429",
  rose: "#F2557A",
  green: "#4FD18B",
  cyan: "#22D3EE",
  cyanMid: "#06B6D4",
  cyanLight: "#67E8F9",
};

const ASISTENCIA_ESTADOS = [
  { value: "presente", label: "Presente", short: "P", color: C.green },
  { value: "ausente", label: "Ausente", short: "A", color: C.rose },
  { value: "franco", label: "Franco", short: "F", color: C.dim },
  { value: "mediodia", label: "Medio día", short: "M", color: C.amber },
  { value: "vacaciones", label: "Vacaciones", short: "V", color: C.cyan },
  { value: "feriado", label: "Feriado", short: "H", color: "#9b8cff" },
  { value: "art", label: "ART", short: "R", color: "#FB923C" },
];

const DIAS_SEMANA_CORTO = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"];
// Meses en formato planilla de presentismo, ej. "jul-26" -> mes 6 (0-indexado), año 2026.
const MESES_ABREV_PRESENTISMO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/* ---------- CSV genérico (parseo/generación, usado por import/export de presentismo) ---------- */
// Parser de CSV completo: soporta campos entre comillas con comas y saltos de línea embebidos.
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", enComillas = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (enComillas) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else enComillas = false;
      } else field += c;
    } else if (c === '"') {
      enComillas = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}
function csvEscape(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function filasACSV(filas) {
  return filas.map((f) => f.map(csvEscape).join(",")).join("\r\n");
}
function descargarTexto(nombre, contenido, mime) {
  const blob = new Blob(["﻿" + contenido], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

// Interpreta el texto de una celda diaria de la planilla de presentismo y la traduce
// a un estado de asistencia + observación. null = celda vacía / sin marcar.
function clasificarCeldaPresentismo(raw) {
  const t = (raw || "").trim();
  if (!t || t === "-") return null;
  const up = t.toUpperCase();
  if (up.startsWith("FRANCO")) return { estado: "franco", observacion: up === "FRANCO" ? "" : t };
  if (up === "AUSENTE") return { estado: "ausente", observacion: "" };
  if (up === "MEDIA JORNADA") return { estado: "mediodia", observacion: "" };
  if (up === "FERIADO") return { estado: "feriado", observacion: "" };
  if (up === "VACACIONES") return { estado: "vacaciones", observacion: "" };
  if (up === "ART") return { estado: "art", observacion: "" };
  if (up === "NO TRABAJA") return { estado: "franco", observacion: t };
  return { estado: "presente", observacion: t };
}
// Texto de celda para exportar: reconstruye lo que iría en la planilla para un día dado.
function celdaPresentismoTexto(a) {
  if (!a) return "";
  if (a.observacion) return a.observacion;
  const info = ASISTENCIA_ESTADOS.find((e) => e.value === a.estado);
  return info ? info.label.toUpperCase() : "";
}
// Normaliza un nombre de persona para matchear entre la planilla y la base (ignora
// mayúsculas, espacios de más y apodos entre paréntesis como "(Paisa) ").
function normalizarNombrePersona(s) {
  return (s || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim().toUpperCase();
}
// Una persona puede tener varias categorías, guardadas como "id1,id2" en categoriaId.
const categoriasDePersona = (p) => p.categoriaId ? p.categoriaId.split(",").map((s) => s.trim()).filter(Boolean) : [];
// Filtra personas por sector/categoría elegidos en un buscador de integrantes
// (valor "" = sin filtro, "__sin" = sin sector/categoría asignada). El filtro por
// nombre se hace en vivo dentro de PersonaCombobox, no acá.
const filtrarPersonasPorSectorCat = (personas, filtroSectorId, filtroCatId) => {
  let out = personas;
  if (filtroSectorId) {
    out = filtroSectorId === "__sin" ? out.filter((p) => !p.sectorId) : out.filter((p) => p.sectorId === filtroSectorId);
  }
  if (filtroCatId) {
    out = filtroCatId === "__sin"
      ? out.filter((p) => categoriasDePersona(p).length === 0)
      : out.filter((p) => categoriasDePersona(p).includes(filtroCatId));
  }
  return out;
};

/* ---------- Vacaciones: reglas de carga ---------- */
// Cuántas personas de un mismo sector tienen que quedar trabajando cada día.
const MIN_TRABAJANDO_POR_SECTOR = 2;
const VAC_COLOR = "#2DD4BF";
const FINDE_BG = "#ffffff0a";
const esFinde = (dia) => { const w = new Date(dia + "T12:00:00").getDay(); return w === 0 || w === 6; };
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diasEntre = (desde, hasta) => {
  const out = [];
  const d = new Date(desde + "T12:00:00");
  const fin = new Date(hasta + "T12:00:00");
  while (d <= fin) { out.push(isoLocal(d)); d.setDate(d.getDate() + 1); }
  return out;
};
const rangosSeSolapan = (a, b) => a.desde <= b.hasta && b.desde <= a.hasta;
// ["2026-08-10","2026-08-11","2026-08-14"] -> ["10/08/2026 al 11/08/2026", "14/08/2026"]
const agruparTramos = (dias) => {
  const orden = [...new Set(dias)].sort();
  const tramos = [];
  for (const dia of orden) {
    const ult = tramos[tramos.length - 1];
    const sig = ult && isoLocal(new Date(new Date(ult.hasta + "T12:00:00").getTime() + 86400000));
    if (ult && sig === dia) ult.hasta = dia;
    else tramos.push({ desde: dia, hasta: dia });
  }
  return tramos.map((t) => t.desde === t.hasta ? fmtFecha(t.desde) : `${fmtFecha(t.desde)} al ${fmtFecha(t.hasta)}`);
};
// Devuelve los motivos por los que no se puede cargar una vacación (vacío = OK):
// fechas inválidas, superposición con otra vacación de la misma persona, choque con
// alguien marcado como incompatible, o el sector quedando por debajo del mínimo.
// "Área" = sector + categoría: el mínimo de gente trabajando se controla por cada
// categoría dentro del sector (ej. Cacodelphia·Cámara y Cacodelphia·Unreal por separado).
// Quien no tiene categoría cuenta contra el sector entero ("__sector").
const areasDePersona = (p, categorias) => {
  const cats = categoriasDePersona(p).filter((c) => categorias.some((x) => x.id === c));
  return cats.length ? cats : ["__sector"];
};
const miembrosArea = (personas, sectorId, area) => personas.filter((p) =>
  p.sectorId === sectorId && p.activo !== false && (area === "__sector" || categoriasDePersona(p).includes(area)));
const nombreArea = (sectorId, area, sectores, categorias) => {
  const s = sectores.find((x) => x.id === sectorId)?.nombre || "Sin sector";
  return area === "__sector" ? s : `${s} · ${categorias.find((c) => c.id === area)?.nombre || "?"}`;
};
function validarVacacion(nueva, { vacaciones, personas, incompatibles, sectores, categorias = [] }, { minimo = true } = {}) {
  if (!nueva.personaId) return ["Elegí una persona."];
  if (!nueva.desde || !nueva.hasta) return ["Completá las fechas desde y hasta."];
  if (nueva.desde > nueva.hasta) return ["La fecha \"desde\" es posterior a \"hasta\"."];
  const errores = [];
  const otras = vacaciones.filter((v) => v.id !== nueva.id);
  const nombre = (id) => personas.find((p) => p.id === id)?.nombre || "?";

  if (otras.some((v) => v.personaId === nueva.personaId && rangosSeSolapan(v, nueva))) {
    errores.push("Esta persona ya tiene vacaciones cargadas en parte de esas fechas.");
  }

  const parejas = new Set(incompatibles
    .filter((x) => x.personaA === nueva.personaId || x.personaB === nueva.personaId)
    .map((x) => (x.personaA === nueva.personaId ? x.personaB : x.personaA)));
  for (const otraId of parejas) {
    const dias = otras
      .filter((v) => v.personaId === otraId && rangosSeSolapan(v, nueva))
      .flatMap((v) => diasEntre(v.desde > nueva.desde ? v.desde : nueva.desde, v.hasta < nueva.hasta ? v.hasta : nueva.hasta));
    if (dias.length) errores.push(`No puede coincidir con ${nombre(otraId)} (roles parecidos): ${agruparTramos(dias).join(", ")}.`);
  }

  return minimo ? [...errores, ...avisosMinimoArea(nueva, { vacaciones, personas, sectores, categorias })] : errores;
}

// Regla del mínimo por área: es un aviso que se puede confirmar igual (hay áreas que
// sí o sí quedan cortas cuando alguien se va).
function avisosMinimoArea(nueva, { vacaciones, personas, sectores, categorias = [] }) {
  const errores = [];
  const otras = vacaciones.filter((v) => v.id !== nueva.id);
  const persona = personas.find((p) => p.id === nueva.personaId);
  if (persona?.sectorId) {
    for (const area of areasDePersona(persona, categorias)) {
      const grupo = miembrosArea(personas, persona.sectorId, area);
      const ids = new Set(grupo.map((p) => p.id));
      const vacGrupo = [...otras, nueva].filter((v) => ids.has(v.personaId));
      const diasCortos = diasEntre(nueva.desde, nueva.hasta).filter((dia) => {
        const ausentes = new Set(vacGrupo.filter((v) => v.desde <= dia && dia <= v.hasta).map((v) => v.personaId));
        return grupo.length - ausentes.size < MIN_TRABAJANDO_POR_SECTOR;
      });
      if (diasCortos.length) {
        errores.push(`${nombreArea(persona.sectorId, area, sectores, categorias)} quedaría con menos de ${MIN_TRABAJANDO_POR_SECTOR} trabajando: ${agruparTramos(diasCortos).join(", ")}.`);
      }
    }
  }
  return errores;
}

/* ---------- Importar planilla de vacaciones: matcheo de nombres escritos distinto ---------- */
// Sin tildes, sin apodos entre paréntesis, sin puntuación, en mayúscula.
const normTxt = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\([^)]*\)/g, " ").replace(/[^A-Za-z0-9 ]/g, " ").toUpperCase().replace(/\s+/g, " ").trim();
const tokensNombre = (s) => normTxt(s).split(" ").filter((t) => t.length > 2);
// true si a y b difieren en a lo sumo una letra (LIONTI/LIONTTI, NADI/NARDI, MYMA/MYMMA).
const casiIguales = (a, b) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++dif > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
};
// Candidatos del sistema para un nombre de la planilla, mejores primero. Hacen falta al
// menos 2 palabras en común (en cualquier orden; una puede tener un error de tipeo).
function candidatosPersona(nombre, personas) {
  const tq = tokensNombre(nombre);
  return personas.map((p) => {
    const tp = tokensNombre(p.nombre);
    let exactas = 0, aprox = 0;
    for (const t of tq) {
      if (tp.includes(t)) exactas++;
      else if (t.length >= 4 && tp.some((x) => x.length >= 4 && casiIguales(t, x))) aprox++;
    }
    return { persona: p, ok: exactas + aprox >= 2, score: exactas + aprox * 0.9 };
  }).filter((c) => c.ok).sort((a, b) => b.score - a.score).map((c) => c.persona);
}
// Sector del sistema que corresponde al texto de la planilla ("Chofer" -> CHOFERES,
// "Repa" -> REPARACIONES, "Movistar" -> MOVISTAR ARENA). null = sector nuevo.
function matchSector(texto, sectores) {
  const n = normTxt(texto);
  if (!n) return null;
  return sectores.find((s) => normTxt(s.nombre) === n)
    || sectores.find((s) => { const m = normTxt(s.nombre); return n.length >= 3 && m.length >= 3 && (m.startsWith(n) || n.startsWith(m)); })
    || null;
}
// Dos fichas son la misma persona si todas las palabras del nombre más corto (mínimo 2)
// están en el otro, en cualquier orden y con hasta una letra de diferencia:
// "Camila Brajus" = "BRAJUS CAMILA ANDREA", "AGUSTIN LIONTI" = "AGUSTIN LIONTTI".
function mismaPersona(a, b) {
  const ta = tokensNombre(a.nombre), tb = tokensNombre(b.nombre);
  const [corto, largo] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (corto.length < 2) return false;
  const usados = new Set();
  return corto.every((t) => {
    const k = largo.findIndex((x, i) => !usados.has(i) && (x === t || (t.length >= 4 && x.length >= 4 && casiIguales(t, x))));
    if (k === -1) return false;
    usados.add(k);
    return true;
  });
}
// Agrupa fichas duplicadas. "claro" = todas las del grupo son la misma persona entre sí;
// si no (ej. "David Ozuna" coincide con dos Ozuna distintos) el grupo queda para revisar.
function gruposDuplicados(personas) {
  const n = personas.length;
  const padre = personas.map((_, i) => i);
  const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  const pares = new Set();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (mismaPersona(personas[i], personas[j])) { pares.add(`${i},${j}`); padre[raiz(i)] = raiz(j); }
  }
  const grupos = {};
  personas.forEach((_, i) => { (grupos[raiz(i)] ||= []).push(i); });
  return Object.values(grupos).filter((g) => g.length > 1).map((g) => ({
    miembros: g.map((i) => personas[i]),
    claro: g.every((i) => g.every((j) => i >= j || pares.has(`${i},${j}`))),
  }));
}
// La ficha que queda: la de nombre más completo (más palabras, más largo), y si empatan
// la que tiene sector/categorías cargadas.
const fichaPrincipal = (miembros) => [...miembros].sort((a, b) =>
  tokensNombre(b.nombre).length - tokensNombre(a.nombre).length
  || b.nombre.length - a.nombre.length
  || (b.sectorId ? 1 : 0) - (a.sectorId ? 1 : 0)
  || categoriasDePersona(b).length - categoriasDePersona(a).length)[0];
// Combina la ficha que queda con los datos que solo tenían las que se borran.
function combinarFichas(keep, otras) {
  const unir = (lista) => [...new Set(lista.flatMap((s) => (s || "").split(",").map((x) => x.trim())).filter(Boolean))];
  return {
    ...keep,
    sectorId: keep.sectorId || otras.find((o) => o.sectorId)?.sectorId || "",
    categoriaId: unir([keep.categoriaId, ...otras.map((o) => o.categoriaId)]).join(","),
    rolHabitual: unir([keep.rolHabitual, ...otras.map((o) => o.rolHabitual)]).join(", "),
    telefono: keep.telefono || otras.find((o) => o.telefono)?.telefono || "",
    email: keep.email || otras.find((o) => o.email)?.email || "",
  };
}
const fechaDMYaISO = (s) => {
  const m = (s || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};
// Lee la planilla de vacaciones exportada como CSV (Google Sheets: Archivo → Descargar →
// CSV). Busca la fila de encabezados ("Apellido y Nombre", "Sector", "desde", "hasta").
function parsearPlanillaVacaciones(texto) {
  const filas = parseCSV(texto);
  const idx = filas.findIndex((f) => f.some((c) => /nombre/i.test(c)) && f.some((c) => /desde/i.test(c)));
  if (idx === -1) return null;
  const col = (re) => filas[idx].findIndex((c) => re.test((c || "").trim()));
  const cN = col(/nombre/i), cS = col(/sector/i), cD = col(/desde/i), cH = col(/hasta/i), cO = col(/observ/i);
  return filas.slice(idx + 1)
    .filter((f) => (f[cN] || "").trim())
    .map((f) => ({
      nombre: f[cN].trim(),
      sector: cS >= 0 ? (f[cS] || "").trim() : "",
      desde: cD >= 0 ? fechaDMYaISO(f[cD]) : "",
      hasta: cH >= 0 ? fechaDMYaISO(f[cH]) : "",
      nota: cO >= 0 ? (f[cO] || "").trim() : "",
    }));
}

const nuevoEvento = () => ({
  id: crypto.randomUUID(),
  fecha: "",
  nombre: "",
  categoria: "",
  estudio: [],
  modalidadRodaje: "",
  tipoProd: "",
  trackeo: "",
  equipamiento: false,
  equipamientoDetalle: "",
  integrantes: [],
  equipoExterno: [],
  director: { nombre: "", telefono: "", email: "" },
  razonSocial: "",
  clienteId: "",
  cuit: "",
  empresa: "",
  moneda: "ARS",
  importe: "",
  distribucion: "M1",
  montoM1: "",
  montoM2: "",
  cantFacturas: "",
  facturasDesglose: [],
  tipoCambio: "",
  medioPago: "",
  formaPago: "",
  cuotasPago: [],
  facturas: [],
  comprobantes: [],
  pagos: [],
  partes: PARTES_PROD.map((tipo) => ({ tipo, fechas: [] })),
  mensajes: [],
  facturado: false,
  comprobantePago: false,
  facturadoTotal: false,
  confirmado: false,
  confirmadoAt: null,
  facturadoAt: null,
  comprobantePagoAt: null,
  observaciones: "",
});

/* ---------- LED: eventos/trabajos (instalación fija o alquiler) ---------- */
const TIPO_INSTALACION_LED = ["Fija", "Temporal"];
const UBICACION_LED = ["Indoor", "Outdoor"];
const PARTES_LED = ["Armado", "Servicio", "Desarme"];
const LED_VISTAS = ["home-led", "lista-led", "form-led", "detalle-led", "dashboard-led", "clientes-led", "led"];

const nuevoEventoLed = () => ({
  id: crypto.randomUUID(),
  fecha: "",
  nombre: "",
  tipoInstalacion: "",
  ubicacion: "",
  anchoPantallaM: "",
  altoPantallaM: "",
  armadoFechas: [],
  servicioInicio: "",
  servicioFin: "",
  desarmeFechas: [],
  integrantes: [],
  clienteId: "",
  razonSocial: "",
  cuit: "",
  empresa: "",
  moneda: "ARS",
  distribucion: "M1",
  montoM1: "",
  montoM2: "",
  cantFacturas: "",
  facturasDesglose: [],
  tipoCambio: "",
  medioPago: "",
  formaPago: "",
  cuotasPago: [],
  facturas: [],
  comprobantes: [],
  pagos: [],
  mensajes: [],
  facturado: false,
  comprobantePago: false,
  facturadoTotal: false,
  confirmado: false,
  confirmadoAt: null,
  facturadoAt: null,
  comprobantePagoAt: null,
  observaciones: "",
});

// Fecha más temprana entre armado/servicio/desarme (para ordenar/mostrar la fecha del trabajo).
const fechaEventoLed = (ev) => {
  const fechas = [
    ...(ev.armadoFechas || []),
    ...(ev.servicioInicio ? [ev.servicioInicio] : []),
    ...(ev.desarmeFechas || []),
  ].filter(Boolean).sort();
  return fechas[0] || "";
};

// Expande servicioInicio..servicioFin a la lista de días que ocupa (inclusive).
const diasEnRango = (desde, hasta) => {
  if (!desde || !hasta) return [];
  const out = [];
  let d = new Date(desde + "T12:00:00");
  const fin = new Date(hasta + "T12:00:00");
  while (d <= fin) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
};

// Convierte un evento LED al mismo formato "partes" ([{tipo, fechas}]) que usan
// el calendario y getFechasEvento/getColorPartes en Estudios, para reutilizarlos.
const partesEventoLed = (ev) => ([
  { tipo: "Armado", fechas: ev.armadoFechas || [] },
  { tipo: "Servicio", fechas: diasEnRango(ev.servicioInicio, ev.servicioFin) },
  { tipo: "Desarme", fechas: ev.desarmeFechas || [] },
]);

// Normaliza estudio: eventos viejos tienen string, nuevos tienen array.
const normEstudio = (est) => {
  if (Array.isArray(est)) return est;
  if (typeof est === "string" && est) {
    try { const p = JSON.parse(est); if (Array.isArray(p)) return p; } catch {}
    return [est];
  }
  return [];
};
const estudioLabel = (est) => {
  const arr = normEstudio(est);
  if (arr.length === 0) return "—";
  return arr.map((s) => `Est. ${s}`).join(", ");
};

/* ---------- helpers ---------- */
// Para Rental el equipo está afuera todo el tramo entre la prueba de cámara y la
// devolución (aunque en el medio no haya una fecha marcada), así que el total es
// el rango completo entre la fecha más temprana y la más tardía, no solo los días
// puntuales cargados. Para el resto de las modalidades se cuentan los días únicos.
const totalDias = (partes, modalidadRodaje) => {
  const fechas = (partes || []).flatMap((p) => p.fechas || []);
  if (modalidadRodaje === "Rental") {
    if (fechas.length === 0) return 0;
    const ordenadas = [...fechas].sort();
    const ini = new Date(ordenadas[0] + "T12:00:00");
    const fin = new Date(ordenadas[ordenadas.length - 1] + "T12:00:00");
    return Math.round((fin - ini) / 86400000) + 1;
  }
  return new Set(fechas).size;
};

// Devuelve Map<fecha, Set<estudio>> con los estudios ocupados por fecha para un evento.
const getEstudiosPorFecha = (ev) => {
  const map = new Map();
  const estudios = normEstudio(ev.estudio);
  if (estudios.length === 0) return map;
  const partes = ev.partes || [];
  const fechas = new Set(partes.flatMap((p) => p.fechas || []));
  if (fechas.size === 0 && ev.fecha) fechas.add(ev.fecha);
  for (const fecha of fechas) {
    let estDelDia = null;
    for (const p of partes) {
      if ((p.fechas || []).includes(fecha) && p.estudiosXFecha?.[fecha]?.length > 0) {
        if (!estDelDia) estDelDia = new Set();
        for (const e of p.estudiosXFecha[fecha]) estDelDia.add(e);
      }
    }
    map.set(fecha, estDelDia || new Set(estudios));
  }
  return map;
};

// Dado un array de partes de un evento y los tipos asignados a un integrante,
// devuelve el Set de fechas en las que ese integrante trabajaría.
// Si el integrante no tiene partes asignadas, se considera que va a todas.
const getFechasTrabajo = (eventPartes, integrantePartes) => {
  if (!eventPartes || eventPartes.length === 0) return new Set();
  const filtro = (integrantePartes || []).length > 0 ? integrantePartes : eventPartes.map((p) => p.tipo);
  return new Set(eventPartes.filter((p) => filtro.includes(p.tipo)).flatMap((p) => p.fechas || []));
};

// Notificaciones: guardamos en localStorage la última vez que cada usuario vio las notificaciones.
const NOTIF_KEY = "panel-eventos-notif-v1";
const getLastNotifSeen = (userId) => {
  try { return JSON.parse(localStorage.getItem(NOTIF_KEY) || "{}")[userId]?.lastSeen || null; } catch { return null; }
};
const setLastNotifSeen = (userId) => {
  try {
    const data = JSON.parse(localStorage.getItem(NOTIF_KEY) || "{}");
    data[userId] = { lastSeen: new Date().toISOString() };
    localStorage.setItem(NOTIF_KEY, JSON.stringify(data));
  } catch {}
};

// Lectura de mensajes: guardamos en localStorage la última vez que cada usuario
// abrió el detalle de cada evento. Con eso calculamos cuántos mensajes nuevos hay.
const READS_KEY = "panel-eventos-reads-v1";
const marcarLeido = (eventoId, userId) => {
  try {
    const reads = JSON.parse(localStorage.getItem(READS_KEY) || "{}");
    if (!reads[eventoId]) reads[eventoId] = {};
    reads[eventoId][userId] = new Date().toISOString();
    localStorage.setItem(READS_KEY, JSON.stringify(reads));
  } catch {}
};
const mensajesNoLeidos = (mensajes, eventoId, userId) => {
  if (!userId || !mensajes?.length) return 0;
  try {
    const reads = JSON.parse(localStorage.getItem(READS_KEY) || "{}");
    const ultima = reads[eventoId]?.[userId];
    if (!ultima) return mensajes.length;
    return mensajes.filter((m) => m.fecha > ultima).length;
  } catch { return 0; }
};

const fmtMoneda = (n, m) => {
  const v = Number(n) || 0;
  return new Intl.NumberFormat("es-AR", {
    style: "currency", currency: m === "USD" ? "USD" : "ARS",
    maximumFractionDigits: 0,
  }).format(v);
};
const conIva = (n) => (Number(n) || 0) * 1.21;
const fmtFecha = (f) => {
  if (!f) return "—";
  const [y, mo, d] = f.split("-");
  return `${d}/${mo}/${y}`;
};
const fmtBytes = (b) => {
  const n = Number(b) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

// Totales derivados de la distribución M1 / M2 / MIXTO.
// Si hay facturasDesglose, el total es la suma; si no, usa montoM1/montoM2 clásicos.
const montoM1 = (ev) => {
  const desg = ev?.facturasDesglose;
  if (Array.isArray(desg) && desg.length > 0) {
    const dist = ev.distribucion || "M1";
    if (dist === "M2") return 0;
    return desg.reduce((s, f) => s + (Number(f.montoM1) || 0), 0);
  }
  return Number(ev?.montoM1) || 0;
};
const montoM2 = (ev) => {
  const desg = ev?.facturasDesglose;
  if (Array.isArray(desg) && desg.length > 0) {
    const dist = ev.distribucion || "M1";
    if (dist === "M1") return 0;
    return desg.reduce((s, f) => s + (Number(f.montoM2) || 0), 0);
  }
  return Number(ev?.montoM2) || 0;
};
const totalNeto = (ev) => montoM1(ev) + montoM2(ev);
const totalFacturable = (ev) => montoM1(ev) * 1.21 + montoM2(ev);
const empresaLabel = (d) =>
  d === "MIXTO" ? "MG M1 + M2" : d === "M2" ? "MG M2" : "MG M1";
const tipoCambio = (ev) => Number(ev?.tipoCambio) || 0;

// Cobros: cada evento tiene una lista de pagos [{id, fecha, monto, medio, nota}].
// El estado "cobrado" se deriva de cuánto se pagó vs. el total facturable.
const montoCobrado = (ev) => (Array.isArray(ev?.pagos) ? ev.pagos : []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
const saldoEvento = (ev) => totalFacturable(ev) - montoCobrado(ev);
const estadoCobro = (ev) => {
  const cobrado = montoCobrado(ev);
  const total = totalFacturable(ev);
  if (cobrado <= 0) return "sin_cobrar";
  if (total > 0 && cobrado >= total - 0.005) return "cobrado";
  return "parcial";
};

// Aplica el "spec" (filtro estructurado que devuelve el asistente) sobre los eventos.
// Todo el cálculo es local: los datos nunca salen del navegador.
const aplicarSpecAsistente = (spec, eventos) => {
  const f = spec?.filtros || {};
  const norm = (s) => (s || "").toString().toLowerCase();

  const enRango = (ev) => {
    if (!f.desde && !f.hasta) return true;
    const fechas = [...getFechasEvento(ev)];
    if (fechas.length === 0) return false;
    return fechas.some((d) => (!f.desde || d >= f.desde) && (!f.hasta || d <= f.hasta));
  };

  const cumpleEstado = (ev) => {
    switch (f.estado) {
      case "borrador": return !ev.confirmado;
      case "listo": return ev.confirmado && !ev.facturado;
      case "facturado": return !!ev.facturado;
      case "sin_facturar": return !ev.facturado;
      case "sin_comprobante": return ev.facturado && !ev.comprobantePago;
      case "vencido": { const d = diasVencimientoPago(ev); return d !== null && d < 0; }
      case "sin_cobrar": return estadoCobro(ev) === "sin_cobrar";
      case "cobrado_parcial": return estadoCobro(ev) === "parcial";
      case "cobrado": return estadoCobro(ev) === "cobrado";
      default: return true;
    }
  };

  const cumplePersona = (ev) => {
    if (!f.persona) return true;
    const p = norm(f.persona);
    if (norm(ev.director?.nombre).includes(p)) return true;
    return (ev.integrantes || []).some((i) => norm(i.nombre).includes(p));
  };

  const cumpleTexto = (ev) => {
    if (!f.texto) return true;
    const t = norm(f.texto);
    return norm(ev.nombre).includes(t) || norm(ev.razonSocial).includes(t);
  };

  const resultados = eventos.filter((ev) => {
    if (!ev.nombre) return false;
    if (!enRango(ev)) return false;
    if (f.categorias?.length && !f.categorias.includes(ev.categoria)) return false;
    if (f.modalidades?.length && !f.modalidades.includes(ev.modalidadRodaje)) return false;
    if (f.estudios?.length && !normEstudio(ev.estudio).some((e) => f.estudios.includes(e))) return false;
    if (f.empresas?.length && !f.empresas.includes(ev.distribucion || "M1")) return false;
    if (f.moneda && (ev.moneda || "ARS") !== f.moneda) return false;
    if (!cumpleEstado(ev)) return false;
    if (!cumplePersona(ev)) return false;
    if (!cumpleTexto(ev)) return false;
    return true;
  });

  // Helpers de agregación
  const sumaMon = (evs, m) => evs.filter((e) => (e.moneda || "ARS") === m).reduce((s, e) => s + totalFacturable(e), 0);
  const diasUnicos = (evs) => {
    const set = new Set();
    evs.forEach((ev) => getFechasEvento(ev).forEach((d) => {
      if ((!f.desde || d >= f.desde) && (!f.hasta || d <= f.hasta)) set.add(d);
    }));
    return set.size;
  };
  const diasEntre = (a, b) => {
    if (!a || !b) return null;
    return Math.max(0, Math.round((new Date(b) - new Date(a)) / 86400000));
  };
  const grupoDe = (ev, por) => {
    switch (por) {
      case "proyecto": return ev.nombre || "(sin nombre)";
      case "categoria": return ev.categoria || "(sin categoría)";
      case "estudio": { const es = normEstudio(ev.estudio); return es.length ? es.map((e) => `Est. ${e}`).join(", ") : "(sin estudio)"; }
      case "modalidad": return ev.modalidadRodaje || "(sin modalidad)";
      case "empresa": return empresaLabel(ev.distribucion);
      case "mes": { const fs = [...getFechasEvento(ev)].sort(); return fs.length ? fs[0].slice(0, 7) : "(sin fecha)"; }
      default: return "(todos)";
    }
  };

  const intencion = spec?.intencion || "listar";
  const out = { intencion, explicacion: spec?.explicacion || "", resultados };
  const por = spec?.agrupar_por || null;

  // Agrupaciones (breakdown)
  if (por) {
    const map = new Map();
    if (por === "persona") {
      resultados.forEach((ev) => {
        const nombres = new Set();
        if (ev.director?.nombre) nombres.add(ev.director.nombre);
        (ev.integrantes || []).forEach((i) => i.nombre && nombres.add(i.nombre));
        nombres.forEach((n) => { if (!map.has(n)) map.set(n, []); map.get(n).push(ev); });
      });
    } else {
      resultados.forEach((ev) => { const k = grupoDe(ev, por); if (!map.has(k)) map.set(k, []); map.get(k).push(ev); });
    }
    out.grupos = [...map.entries()].map(([clave, evs]) => ({
      clave,
      cantidad: evs.length,
      dias: diasUnicos(evs),
      sumaARS: sumaMon(evs, "ARS"),
      sumaUSD: sumaMon(evs, "USD"),
    }));
    // Orden según la intención
    if (intencion === "sumar") out.grupos.sort((a, b) => (b.sumaARS + b.sumaUSD) - (a.sumaARS + a.sumaUSD));
    else if (intencion === "dias_persona") out.grupos.sort((a, b) => b.dias - a.dias);
    else out.grupos.sort((a, b) => b.cantidad - a.cantidad);
  }

  if (intencion === "contar") {
    out.valor = resultados.length;
  } else if (intencion === "sumar") {
    const mon = spec?.moneda_metrica || "ambas";
    out.sumaARS = (mon === "ARS" || mon === "ambas") ? sumaMon(resultados, "ARS") : null;
    out.sumaUSD = (mon === "USD" || mon === "ambas") ? sumaMon(resultados, "USD") : null;
  } else if (intencion === "dias_persona") {
    out.valor = diasUnicos(resultados);
  } else if (intencion === "demora") {
    const metrica = spec?.metrica_demora || "facturacion";
    out.metricaDemora = metrica;
    const detalle = resultados.map((ev) => {
      const dias = metrica === "comprobante"
        ? diasEntre(ev.facturadoAt, ev.comprobantePagoAt)
        : diasEntre(ev.confirmadoAt, ev.facturadoAt);
      return { ev, dias };
    }).filter((x) => x.dias !== null);
    detalle.sort((a, b) => b.dias - a.dias);
    out.demoraDetalle = detalle;
    out.demoraProm = detalle.length ? Math.round(detalle.reduce((s, x) => s + x.dias, 0) / detalle.length) : null;
    out.demoraSinDato = resultados.length - detalle.length;
  }
  return out;
};

/* ===================================================================== */
export default function PanelEventos() {
  /* ---------- sesión / usuarios ---------- */
  const [usuario, setUsuario] = useState(() => leerSesion());
  const [bootError, setBootError] = useState("");
  const [usuarios, setUsuarios] = useState([]);
  const [seedInfo, setSeedInfo] = useState(null); // {sembrados, defaults} si recién creamos los iniciales

  const recargarUsuarios = useCallback(async () => {
    try {
      const data = await listUsuarios();
      setUsuarios(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Bootstrap: si no hay usuarios todavía en la base, los sembramos.
  useEffect(() => {
    (async () => {
      try {
        const info = await seedUsuariosIniciales();
        if (info.sembrados) setSeedInfo(info);
        await ensurePruebaUser();
        await recargarUsuarios();
      } catch (e) {
        console.error(e);
        const msg = String(e?.message || "");
        if (e?.code === "42P01" || /relation .* does not exist|could not find the table/i.test(msg)) {
          setBootError(
            "Falta correr la versión actualizada de supabase/schema.sql en Supabase " +
            "(SQL Editor → New query → Run) para crear la tabla de usuarios."
          );
        } else {
          setBootError("No se pudo inicializar usuarios: " + msg);
        }
      }
    })();
  }, [recargarUsuarios]);

  // Realtime: si el admin agrega/edita usuarios desde otra pantalla
  useEffect(() => {
    const unsub = subscribeUsuarios(() => recargarUsuarios());
    return unsub;
  }, [recargarUsuarios]);

  const hacerLogin = async (nombre, password) => {
    const u = await loginUsuario(nombre, password);
    if (!u) throw new Error("Usuario o contraseña incorrectos.");
    guardarSesion(u);
    setUsuario(u);
    return u;
  };

  const hacerLogout = () => {
    guardarSesion(null);
    setUsuario(null);
  };

  // Vacaciones va por usuario, no por rol: cargan/editan admin y "gabriela"; además
  // "pablo" y el rol espectador pueden verlo sin editar. El resto no ve la pestaña.
  const p = useMemo(() => {
    const nombreUsr = (usuario?.nombre || "").trim().toLowerCase();
    const esAdmin = usuario?.rol === "admin";
    return {
      ...perms(usuario?.rol),
      vacacionesEditar: esAdmin || nombreUsr === "gabriela",
      vacacionesVer: esAdmin || nombreUsr === "gabriela" || nombreUsr === "pablo" || usuario?.rol === "espectador",
    };
  }, [usuario]);

  /* ---------- datos del panel ---------- */
  const [eventos, setEventos] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [categoriasPersonal, setCategoriasPersonal] = useState([]);
  const [sectoresPersonal, setSectoresPersonal] = useState([]);
  const [eventosLed, setEventosLed] = useState([]);
  const [clientesLed, setClientesLed] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [vista, setVista] = useState("home"); // home | lista | form | detalle | dashboard | personal | usuarios
  const [editId, setEditId] = useState(null);
  const [duplicandoBase, setDuplicandoBase] = useState(null);
  const [verId, setVerId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtroCats, setFiltroCats] = useState([]);
  const [filtroEmps, setFiltroEmps] = useState([]);
  const [filtroMods, setFiltroMods] = useState([]);
  const [filtroTiempo, setFiltroTiempo] = useState("proximos"); // proximos | finalizados | todos

  /* ---------- espacio de trabajo: estudios | led ---------- */
  const [workspace, setWorkspace] = useState("estudios");
  const [editIdLed, setEditIdLed] = useState(null);
  const [verIdLed, setVerIdLed] = useState(null);
  const [busquedaLed, setBusquedaLed] = useState("");

  // Al cambiar de usuario (login/logout en la misma pestaña), resetea vista y
  // espacio de trabajo — evita quedar en una pantalla a la que el nuevo
  // usuario no tiene acceso (ej: admin deja workspace="led" y entra Pablo).
  useEffect(() => {
    if (!usuario) return;
    (async () => {
      const soloLed = !!p.soloLed;
      const soloAsist = !!p.soloAsistencia;
      setWorkspace(soloLed ? "led" : "estudios");
      setVista(soloLed ? "home-led" : soloAsist ? "personal" : "home");
      setEditId(null); setVerId(null); setEditIdLed(null); setVerIdLed(null);
    })();
  }, [usuario, p]);

  const recargar = useCallback(async () => {
    try {
      const data = await listEventos();
      setEventos(data);
      setError("");
    } catch (e) {
      console.error(e);
      setError("No se pudieron cargar los eventos. Revisá la conexión con la base de datos.");
    }
  }, []);

  const recargarPersonas = useCallback(async () => {
    try {
      const data = await listPersonas();
      setPersonas(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const recargarCategoriasPersonal = useCallback(async () => {
    try {
      const data = await listCategoriasPersonal();
      setCategoriasPersonal(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const recargarSectoresPersonal = useCallback(async () => {
    try {
      await seedSectoresPersonalIniciales();
      const data = await listSectoresPersonal();
      setSectoresPersonal(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const recargarClientes = useCallback(async () => {
    try {
      const data = await listClientes();
      setClientes(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const recargarEventosLed = useCallback(async () => {
    try {
      const data = await listEventosLed();
      setEventosLed(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const recargarClientesLed = useCallback(async () => {
    try {
      const data = await listClientesLed();
      setClientesLed(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  /* carga inicial */
  useEffect(() => {
    (async () => {
      setCargando(true);
      await Promise.all([
        recargar(), recargarPersonas(), recargarCategoriasPersonal(), recargarSectoresPersonal(),
        recargarClientes(), recargarEventosLed(), recargarClientesLed(),
      ]);
      setCargando(false);
    })();
  }, [recargar, recargarPersonas, recargarCategoriasPersonal, recargarSectoresPersonal, recargarClientes, recargarEventosLed, recargarClientesLed]);

  /* tiempo real: refresca si otro usuario carga/edita/borra un evento */
  useEffect(() => {
    const unsub = subscribeEventos(() => recargar());
    return unsub;
  }, [recargar]);

  /* tiempo real: refresca si otro usuario edita el listado de personal */
  useEffect(() => {
    const unsub = subscribePersonas(() => recargarPersonas());
    return unsub;
  }, [recargarPersonas]);

  /* tiempo real: categorías del personal */
  useEffect(() => {
    const unsub = subscribeCategoriasPersonal(() => recargarCategoriasPersonal());
    return unsub;
  }, [recargarCategoriasPersonal]);

  /* tiempo real: sectores del personal */
  useEffect(() => {
    const unsub = subscribeSectoresPersonal(() => recargarSectoresPersonal());
    return unsub;
  }, [recargarSectoresPersonal]);

  /* tiempo real: clientes */
  useEffect(() => {
    const unsub = subscribeClientes(() => recargarClientes());
    return unsub;
  }, [recargarClientes]);

  /* tiempo real: eventos y clientes LED */
  useEffect(() => {
    const unsub = subscribeEventosLed(() => recargarEventosLed());
    return unsub;
  }, [recargarEventosLed]);
  useEffect(() => {
    const unsub = subscribeClientesLed(() => recargarClientesLed());
    return unsub;
  }, [recargarClientesLed]);

  /* handlers de clientes */
  const guardarCliente = async (c) => {
    const saved = await upsertCliente(c);
    await recargarClientes();
    return saved;
  };
  const borrarCliente = async (id) => {
    await deleteCliente(id);
    await recargarClientes();
  };

  const guardarEvento = async (ev) => {
    setGuardando(true);
    try {
      await upsertEvento(ev);
      await recargar();
      setVista("lista");
      setEditId(null);
      setDuplicandoBase(null);
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar el evento: " + e.message);
    } finally {
      setGuardando(false);
    }
  };

  const actualizarEvento = async (id, patch) => {
    const ev = eventos.find((e) => e.id === id);
    if (!ev) return;
    try {
      await upsertEvento({ ...ev, ...patch });
      await recargar();
    } catch (e) {
      console.error(e);
      alert("No se pudo actualizar el evento: " + e.message);
    }
  };

  const duplicarEvento = (ev) => {
    const copia = {
      ...nuevoEvento(),
      ...ev,
      id: crypto.randomUUID(),
      nombre: "",
      fecha: "",
      estudio: normEstudio(ev.estudio),
      facturas: [],
      comprobantes: [],
      pagos: [],
      cuotasPago: [],
      mensajes: [],
      facturado: false,
      comprobantePago: false,
      facturadoTotal: false,
      confirmado: false,
      confirmadoAt: null,
      facturadoAt: null,
      comprobantePagoAt: null,
    };
    setDuplicandoBase(copia);
    setEditId(null);
    setVista("form");
  };

  const borrarEvento = async (id) => {
    try {
      await deleteEvento(id);
      await recargar();
      if (verId === id) setVista("lista");
    } catch (e) {
      console.error(e);
      alert("No se pudo borrar el evento: " + e.message);
    }
  };

  /* handlers de clientes LED */
  const guardarClienteLed = async (c) => {
    const saved = await upsertClienteLed(c);
    await recargarClientesLed();
    return saved;
  };
  const borrarClienteLed = async (id) => {
    await deleteClienteLed(id);
    await recargarClientesLed();
  };

  /* handlers de eventos LED */
  const guardarEventoLed = async (ev) => {
    setGuardando(true);
    try {
      await upsertEventoLed(ev);
      await recargarEventosLed();
      setWorkspace("led");
      setVista("lista-led");
      setEditIdLed(null);
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar el trabajo: " + e.message);
    } finally {
      setGuardando(false);
    }
  };

  const actualizarEventoLed = async (id, patch) => {
    const ev = eventosLed.find((e) => e.id === id);
    if (!ev) return;
    try {
      await upsertEventoLed({ ...ev, ...patch });
      await recargarEventosLed();
    } catch (e) {
      console.error(e);
      alert("No se pudo actualizar el trabajo: " + e.message);
    }
  };

  const borrarEventoLed = async (id) => {
    try {
      await deleteEventoLed(id);
      await recargarEventosLed();
      if (verIdLed === id) setVista("lista-led");
    } catch (e) {
      console.error(e);
      alert("No se pudo borrar el trabajo: " + e.message);
    }
  };

  const guardarPersona = async (persona) => {
    try {
      await upsertPersona(persona);
      await recargarPersonas();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar la persona: " + e.message);
    }
  };

  const borrarPersona = async (id) => {
    try {
      await deletePersona(id);
      await recargarPersonas();
    } catch (e) {
      console.error(e);
      alert("No se pudo borrar la persona: " + e.message);
    }
  };

  // Une fichas duplicadas de una misma persona: todo lo que apunta a las fichas que se
  // borran (integrantes de eventos Estudios/LED, vacaciones, incompatibles, asistencias)
  // pasa a la que queda, y recién después se borran. Borrar directo perdería asistencias
  // y vacaciones (la base las elimina en cascada).
  // unificaciones: [{ keep: persona ya combinada, dropIds: [ids a borrar] }]
  const unificarPersonas = async (unificaciones) => {
    const destino = new Map();
    unificaciones.forEach((u) => u.dropIds.forEach((id) => destino.set(id, u.keep)));
    const remap = (integrantes) => (integrantes || []).map((i) => {
      const k = destino.get(i.personaId);
      return k ? { ...i, personaId: k.id, nombre: k.nombre } : i;
    });
    const toca = (ev) => (ev.integrantes || []).some((i) => destino.has(i.personaId));
    try {
      for (const ev of eventos.filter(toca)) await upsertEvento({ ...ev, integrantes: remap(ev.integrantes) });
      for (const ev of eventosLed.filter(toca)) await upsertEventoLed({ ...ev, integrantes: remap(ev.integrantes) });

      for (const v of (await listVacaciones()).filter((v) => destino.has(v.personaId))) {
        await upsertVacacion({ ...v, personaId: destino.get(v.personaId).id });
      }

      const incs = await listIncompatibles();
      const vistos = new Set();
      for (const x of incs) {
        const a = destino.get(x.personaA)?.id || x.personaA;
        const b = destino.get(x.personaB)?.id || x.personaB;
        const clave = [a, b].sort().join("|");
        if (a === b || vistos.has(clave)) { await deleteIncompatible(x.id); continue; }
        vistos.add(clave);
        if (a !== x.personaA || b !== x.personaB) await upsertIncompatible({ ...x, personaA: a, personaB: b });
      }

      // Asistencia es única por persona+fecha: si la que queda ya tiene ese día, gana la suya.
      const asis = await listAsistenciasRango("1900-01-01", "2999-12-31");
      const ocupadas = new Set(asis.filter((a) => !destino.has(a.personaId)).map((a) => `${a.personaId}|${a.fecha}`));
      for (const a of asis.filter((a) => destino.has(a.personaId))) {
        const keepId = destino.get(a.personaId).id;
        if (!ocupadas.has(`${keepId}|${a.fecha}`)) {
          await upsertAsistencia({ personaId: keepId, fecha: a.fecha, estado: a.estado, observacion: a.observacion });
          ocupadas.add(`${keepId}|${a.fecha}`);
        }
        await deleteAsistencia(a.id);
      }

      for (const u of unificaciones) {
        await upsertPersona(u.keep);
        for (const id of u.dropIds) await deletePersona(id);
      }
    } catch (e) {
      console.error(e);
      alert("Se cortó la unificación: " + e.message + "\nLo hecho hasta acá quedó guardado; volvé a correrla para terminar.");
    }
    await Promise.all([recargar(), recargarEventosLed(), recargarPersonas()]);
  };

  const explicarErrorSchema = (e, fallback) => {
    const msg = String(e?.message || e || "");
    const code = e?.code || "";
    const faltaTabla =
      code === "42P01" ||
      /relation .* does not exist/i.test(msg) ||
      /could not find the table/i.test(msg);
    if (faltaTabla) {
      return (
        "Falta correr la versión actualizada de supabase/schema.sql en " +
        "Supabase (SQL Editor → New query → Run). El script es idempotente: " +
        "agrega lo nuevo sin tocar lo que ya tenés.\n\nError original: " + msg
      );
    }
    return fallback + msg;
  };

  const guardarCategoriaPersonal = async (categoria) => {
    try {
      await upsertCategoriaPersonal(categoria);
      await recargarCategoriasPersonal();
    } catch (e) {
      console.error(e);
      alert(explicarErrorSchema(e, "No se pudo guardar la categoría: "));
    }
  };

  const borrarCategoriaPersonal = async (id) => {
    try {
      await deleteCategoriaPersonal(id);
      await Promise.all([recargarCategoriasPersonal(), recargarPersonas()]);
    } catch (e) {
      console.error(e);
      alert(explicarErrorSchema(e, "No se pudo borrar la categoría: "));
    }
  };

  const guardarSectorPersonal = async (sector) => {
    try {
      await upsertSectorPersonal(sector);
      await recargarSectoresPersonal();
    } catch (e) {
      console.error(e);
      alert(explicarErrorSchema(e, "No se pudo guardar el sector: "));
    }
  };

  const borrarSectorPersonal = async (id) => {
    try {
      await deleteSectorPersonal(id);
      await Promise.all([recargarSectoresPersonal(), recargarPersonas()]);
    } catch (e) {
      console.error(e);
      alert(explicarErrorSchema(e, "No se pudo borrar el sector: "));
    }
  };

  const liberarPersonaDeEvento = async (eventoId, personaId) => {
    const ev = eventos.find((x) => x.id === eventoId);
    if (!ev) return;
    const integrantes = (ev.integrantes || []).filter(
      (i) => i.personaId !== personaId
    );
    try {
      await upsertEvento({ ...ev, integrantes });
      await recargar();
    } catch (e) {
      console.error(e);
      alert("No se pudo liberar la persona del otro evento: " + e.message);
    }
  };

  const reemplazarEnEvento = async (eventoId, personaIdActual, personaIdNuevo) => {
    const ev = eventos.find((x) => x.id === eventoId);
    if (!ev) return;
    const nuevaPersona = personas.find((p) => p.id === personaIdNuevo);
    if (!nuevaPersona) return;
    const integrantes = (ev.integrantes || []).map((i) =>
      i.personaId === personaIdActual
        ? { ...i, personaId: personaIdNuevo, nombre: nuevaPersona.nombre }
        : i
    );
    try {
      await upsertEvento({ ...ev, integrantes });
      await recargar();
    } catch (e) {
      console.error(e);
      alert("No se pudo reemplazar la persona: " + e.message);
    }
  };

  /* exportar / importar JSON (respaldo manual) */
  const exportarJSON = () => {
    const blob = new Blob([JSON.stringify(eventos, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eventos-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* filtrado */
  const hoyISO = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const conteosTiempo = useMemo(() => {
    let prox = 0, fin = 0;
    for (const e of eventos) {
      if (!e.fecha) continue;
      if (e.fecha >= hoyISO) prox += 1; else fin += 1;
    }
    return { proximos: prox, finalizados: fin, todos: eventos.length };
  }, [eventos, hoyISO]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return eventos.filter((e) => {
      if (filtroTiempo === "proximos" && (!e.fecha || e.fecha < hoyISO)) return false;
      if (filtroTiempo === "finalizados" && (!e.fecha || e.fecha >= hoyISO)) return false;
      if (filtroCats.length > 0 && !filtroCats.includes(e.categoria)) return false;
      if (filtroEmps.length > 0 && !filtroEmps.includes(e.distribucion || "M1")) return false;
      if (filtroMods.length > 0 && !filtroMods.includes(e.modalidadRodaje || "")) return false;
      if (!q) return true;
      return (
        (e.nombre || "").toLowerCase().includes(q) ||
        (e.razonSocial || "").toLowerCase().includes(q) ||
        (e.director?.nombre || "").toLowerCase().includes(q) ||
        e.integrantes?.some((i) =>
          (i.nombre + " " + i.rol).toLowerCase().includes(q)
        )
      );
    });
  }, [eventos, busqueda, filtroCats, filtroEmps, filtroMods, filtroTiempo, hoyISO]);

  const pendFact = eventos.filter((e) => e.nombre && e.confirmado && !e.facturado);
  const pendComp = eventos.filter(
    (e) => e.nombre && e.facturado && !e.comprobantePago
  );
  const pendVenc = eventos.filter((e) => { const d = diasVencimientoPago(e); return d !== null && d < 0; });

  const pendFactLed = eventosLed.filter((e) => e.nombre && e.confirmado && !e.facturado);
  const pendCompLed = eventosLed.filter((e) => e.nombre && e.facturado && !e.comprobantePago);
  const pendVencLed = eventosLed.filter((e) => { const d = diasVencimientoPago(e); return d !== null && d < 0; });

  // Asistente de consultas (IA)
  const [showAsistente, setShowAsistente] = useState(false);

  // Notificaciones
  const [showNotif, setShowNotif] = useState(false);
  const notifRef = useRef(null);
  const [lastNotifSeenTs, setLastNotifSeenTs] = useState(() => getLastNotifSeen(usuario?.id));

  useEffect(() => {
    if (!showNotif) return;
    const handler = (e) => { if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotif(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showNotif]);

  const notifItems = useMemo(() => {
    if (!usuario) return [];
    const rol = usuario.rol;
    if (rol === "contabilidad" || rol === "admin") {
      return eventos.filter((e) => e.confirmado && !e.facturado && e.nombre && (!lastNotifSeenTs || (e.confirmadoAt && e.confirmadoAt > lastNotifSeenTs)))
        .map((e) => ({ ...e, notifTipo: "listo" }));
    }
    if (rol === "produccion") {
      return eventos.filter((e) => e.facturado && e.facturadoAt && e.nombre && (!lastNotifSeenTs || e.facturadoAt > lastNotifSeenTs))
        .map((e) => ({ ...e, notifTipo: "facturado" }));
    }
    return [];
  }, [eventos, usuario, lastNotifSeenTs]);

  const markNotifsRead = () => {
    if (usuario?.id) {
      setLastNotifSeen(usuario.id);
      setLastNotifSeenTs(new Date().toISOString());
    }
    setShowNotif(false);
  };

  const eventoEdit = editId ? eventos.find((e) => e.id === editId) : null;
  const eventoVer = verId ? eventos.find((e) => e.id === verId) : null;
  const eventoLedEdit = editIdLed ? eventosLed.find((e) => e.id === editIdLed) : null;
  const eventoLedVer = verIdLed ? eventosLed.find((e) => e.id === verIdLed) : null;

  /* ---------- handlers de usuarios (admin) ---------- */
  const onCrearUsuario = async (datos) => {
    await crearUsuario(datos);
    await recargarUsuarios();
  };
  const onActualizarUsuario = async (datos) => {
    await actualizarUsuario(datos);
    await recargarUsuarios();
  };
  const onCambiarPassword = async (id, nueva) => {
    await cambiarPassword(id, nueva);
    await recargarUsuarios();
  };
  const onBorrarUsuario = async (id) => {
    if (id === usuario?.id) {
      alert("No podés borrar tu propio usuario.");
      return;
    }
    await borrarUsuario(id);
    await recargarUsuarios();
  };

  /* ---------- Login screen ---------- */
  if (!usuario) {
    return (
      <Login
        onLogin={hacerLogin}
        bootError={bootError}
        seedInfo={seedInfo}
        hayUsuarios={usuarios.length > 0}
      />
    );
  }

  return (
    <div
      style={{ background: C.bg, color: C.text, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
      className="min-h-screen w-full"
    >
      <style>{`
        html,body{background:${C.bg}}
        *::-webkit-scrollbar{width:10px;height:10px}
        *::-webkit-scrollbar-thumb{background:${C.border};border-radius:6px}
        input,select,textarea{outline:none}
        input:focus,select:focus,textarea:focus{border-color:${C.gold}!important;box-shadow:0 0 0 1px ${C.gold}}
        .led{box-shadow:0 0 0 1px ${C.border},0 0 24px -8px ${C.gold}40}
        button:focus-visible{outline:2px solid ${C.gold};outline-offset:2px}
        button:not(:disabled),select,input[type="checkbox"],input[type="radio"],label[for]{cursor:pointer}
        button:not(:disabled):hover{filter:brightness(1.09)}
        @media (prefers-reduced-motion: no-preference){.fade{animation:f .25s ease both}}
        @keyframes f{from{opacity:0}to{opacity:1}}
        @keyframes slideR{from{opacity:0;transform:translateX(52px) scale(0.96)}to{opacity:1;transform:none}}
        @keyframes slideL{from{opacity:0;transform:translateX(-52px) scale(0.96)}to{opacity:1;transform:none}}
        .slide-r{animation:slideR 0.35s cubic-bezier(0.34,1.56,0.64,1) both}
        .slide-l{animation:slideL 0.35s cubic-bezier(0.34,1.56,0.64,1) both}
      `}</style>

      {/* HEADER */}
      <header
        className="sticky top-0 z-20 px-4 sm:px-6 py-3 flex items-center gap-3 flex-wrap"
        style={{ background: `${C.bg}f2`, borderBottom: `1px solid ${C.border}`, backdropFilter: "blur(8px)" }}
      >
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt="Cacodelphia" style={{ height: 34 }} className="object-contain" />
          <div className="leading-tight">
            <div className="font-semibold tracking-tight text-sm sm:text-base">Sistema eventos Cacodelphia</div>
            <div style={{ color: C.dim }} className="text-[11px] font-mono">Estudios</div>
          </div>
        </div>

        {!p.soloLed && !p.soloAsistencia && p.verLed && (
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            {[{ v: "estudios", l: "Estudios" }, { v: "led", l: "LED" }].map(({ v, l }) => (
              <button key={v} onClick={() => { setWorkspace(v); setVista(v === "led" ? "home-led" : "home"); }}
                className="text-xs font-medium px-3 py-1.5 rounded-md transition-all"
                style={{ background: workspace === v ? C.gold : "transparent", color: workspace === v ? C.onGold : C.dim }}>
                {l}
              </button>
            ))}
          </div>
        )}

        <nav className="flex items-center gap-1 ml-auto">
          {!p.soloLed && !p.soloAsistencia && workspace === "estudios" && (
            <>
              <Tab active={vista === "home"} onClick={() => setVista("home")} icon={<BarChart2 size={15} />}>Resumen</Tab>
              <Tab active={vista === "lista"} onClick={() => setVista("lista")} icon={<Layers size={15} />}>Eventos</Tab>
              {p.clientes && (
                <Tab active={vista === "clientes"} onClick={() => setVista("clientes")} icon={<Building2 size={15} />}>Clientes</Tab>
              )}
              <Tab active={vista === "dashboard"} onClick={() => setVista("dashboard")} icon={<AlertTriangle size={15} />}>
                Pendientes
                {(pendFact.length + pendComp.length + pendVenc.length) > 0 && (
                  <span className="ml-1.5 text-[10px] font-mono px-1.5 rounded-full"
                    style={{ background: pendVenc.length > 0 ? C.rose : C.amber, color: pendVenc.length > 0 ? "#fff" : "#1a1200" }}>
                    {pendFact.length + pendComp.length + pendVenc.length}
                  </span>
                )}
              </Tab>
            </>
          )}
          {p.verLed && (p.soloLed || workspace === "led") && (
            <>
              <Tab active={vista === "home-led"} onClick={() => setVista("home-led")} icon={<BarChart2 size={15} />}>Resumen</Tab>
              <Tab active={vista === "lista-led"} onClick={() => setVista("lista-led")} icon={<Layers size={15} />}>Eventos</Tab>
              {p.clientesLed && (
                <Tab active={vista === "clientes-led"} onClick={() => setVista("clientes-led")} icon={<Building2 size={15} />}>Clientes</Tab>
              )}
              <Tab active={vista === "dashboard-led"} onClick={() => setVista("dashboard-led")} icon={<AlertTriangle size={15} />}>
                Pendientes
                {(pendFactLed.length + pendCompLed.length + pendVencLed.length) > 0 && (
                  <span className="ml-1.5 text-[10px] font-mono px-1.5 rounded-full"
                    style={{ background: pendVencLed.length > 0 ? C.rose : C.amber, color: pendVencLed.length > 0 ? "#fff" : "#1a1200" }}>
                    {pendFactLed.length + pendCompLed.length + pendVencLed.length}
                  </span>
                )}
              </Tab>
              {p.ledVer && (
                <Tab active={vista === "led"} onClick={() => setVista("led")} icon={<Grid3x3 size={15} />}>
                  Catálogo
                </Tab>
              )}
            </>
          )}
          {!p.soloLed && (
            <>
              <Tab active={vista === "personal"} onClick={() => setVista("personal")} icon={<Users size={15} />}>Personal</Tab>
              <Tab active={vista === "asistencia"} onClick={() => setVista("asistencia")} icon={<CalendarCheck size={15} />}>Asistencia</Tab>
            </>
          )}
          {p.vacacionesVer && (
            <Tab active={vista === "vacaciones"} onClick={() => setVista("vacaciones")} icon={<Plane size={15} />}>Vacaciones</Tab>
          )}
          {p.usuarios && (
            <Tab active={vista === "usuarios"} onClick={() => setVista("usuarios")} icon={<UserCog size={15} />}>
              Usuarios
            </Tab>
          )}
          <div className="ml-2 flex items-center gap-2 pl-2" style={{ borderLeft: `1px solid ${C.border}` }}>
            {!p.soloLed && !p.soloAsistencia && (<>
            {/* Asistente IA */}
            <button onClick={() => setShowAsistente(true)} title="Asistente de consultas"
              className="p-1.5 rounded-md hover:opacity-80"
              style={{ background: "transparent", color: C.gold }}>
              <Sparkles size={16} />
            </button>
            {/* Notificaciones */}
            <div className="relative" ref={notifRef}>
              <button onClick={() => setShowNotif((v) => !v)} title="Notificaciones"
                className="p-1.5 rounded-md relative hover:opacity-80"
                style={{ background: showNotif ? `${C.gold}22` : "transparent", color: C.text }}>
                <Bell size={16} />
                {notifItems.length > 0 && (
                  <span className="absolute -top-1 -right-1 text-[9px] font-bold min-w-[16px] text-center px-1 rounded-full"
                    style={{ background: C.rose, color: "#fff" }}>
                    {notifItems.length}
                  </span>
                )}
              </button>
              {showNotif && (
                <div className="absolute right-0 top-full mt-1 w-80 rounded-lg shadow-2xl z-50 overflow-hidden"
                  style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                  <div className="px-3 py-2 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.border}` }}>
                    <span className="text-xs font-semibold">Notificaciones</span>
                    {notifItems.length > 0 && (
                      <button onClick={markNotifsRead} className="text-[10px] px-2 py-0.5 rounded hover:opacity-80" style={{ color: C.gold }}>
                        Marcar leídas
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-auto">
                    {notifItems.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs" style={{ color: C.dim }}>
                        Sin notificaciones nuevas
                      </div>
                    ) : (
                      notifItems.map((e) => (
                        <button key={e.id}
                          onClick={() => { setShowNotif(false); setVerId(e.id); setVista("detalle"); }}
                          className="w-full text-left px-3 py-2 flex items-start gap-2 hover:opacity-80 transition-opacity"
                          style={{ borderBottom: `1px solid ${C.border}` }}>
                          <div className="mt-0.5 shrink-0">
                            {e.notifTipo === "listo"
                              ? <CheckCircle size={14} color={C.amber} />
                              : <DollarSign size={14} color={C.green} />}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{e.nombre}</div>
                            <div className="text-[10px]" style={{ color: C.dim }}>
                              {e.notifTipo === "listo"
                                ? "Confirmado — listo para facturar"
                                : `Facturado — ${fmtMoneda(totalFacturable(e), e.moneda)}`}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono shrink-0 mt-0.5" style={{ color: C.dim }}>{fmtFecha(e.fecha)}</span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-3 py-1.5 text-[10px]" style={{ color: C.dim, borderTop: `1px solid ${C.border}` }}>
                    {(usuario.rol === "contabilidad" || usuario.rol === "admin")
                      ? "Eventos confirmados pendientes de facturación"
                      : "Eventos facturados desde tu última visita"}
                  </div>
                </div>
              )}
            </div>
            </>)}
            <div className="hidden sm:flex flex-col leading-tight items-end">
              <span className="text-xs font-medium">{usuario.nombre}</span>
              <span className="text-[10px] font-mono uppercase tracking-wide" style={{ color: C.gold }}>{usuario.rol}</span>
            </div>
            <IconBtn onClick={hacerLogout} title="Cerrar sesión">
              <LogOut size={15} />
            </IconBtn>
          </div>
        </nav>
      </header>

      {showAsistente && (
        <AsistenteModal
          eventos={eventos}
          onClose={() => setShowAsistente(false)}
          onVer={(id) => { setShowAsistente(false); setVerId(id); setVista("detalle"); }}
        />
      )}

      {!isSupabaseConfigured && (
        <div className="px-4 sm:px-6 py-2 text-xs flex items-center gap-2 flex-wrap"
          style={{ background: `${C.amber}1a`, borderBottom: `1px solid ${C.border}`, color: C.amber }}>
          <WifiOff size={13} />
          Modo local: los datos se guardan solo en este navegador. Configurá Supabase (ver README) para compartir los eventos con todo el equipo.
        </div>
      )}
      {error && (
        <div className="px-4 sm:px-6 py-2 text-xs flex items-center gap-2 flex-wrap"
          style={{ background: `${C.rose}1a`, borderBottom: `1px solid ${C.border}`, color: C.rose }}>
          <AlertTriangle size={13} /> {error}
          <button onClick={recargar} className="ml-2 underline flex items-center gap-1"><RefreshCw size={12} /> Reintentar</button>
        </div>
      )}

      <main className="px-4 sm:px-6 py-5 max-w-6xl mx-auto">
        {cargando ? (
          <div style={{ color: C.dim }} className="font-mono text-sm py-20 text-center">cargando…</div>
        ) : p.soloLed && !LED_VISTAS.includes(vista) && vista !== "vacaciones" ? (
          <ResumenLed eventosLed={eventosLed} onVer={(id) => { setVerIdLed(id); setVista("detalle-led"); }} />
        ) : p.soloAsistencia && vista !== "personal" && vista !== "asistencia" && vista !== "vacaciones" ? (
          <Personal
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
            onSave={guardarPersona}
            onDelete={borrarPersona}
            onSaveCategoria={guardarCategoriaPersonal}
            onDeleteCategoria={borrarCategoriaPersonal}
            onSaveSector={guardarSectorPersonal}
            onDeleteSector={borrarSectorPersonal}
            onUnificar={unificarPersonas}
            perms={p}
            eventos={eventos}
          />
        ) : vista === "form" ? (
          <FormEvento
            base={eventoEdit || duplicandoBase || nuevoEvento()}
            onCancel={() => { setVista("lista"); setEditId(null); setDuplicandoBase(null); }}
            onSave={guardarEvento}
            guardando={guardando}
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
            eventos={eventos}
            clientes={clientes}
            onSaveCliente={guardarCliente}
            onLiberarPersona={liberarPersonaDeEvento}
            onReemplazarEnEvento={reemplazarEnEvento}
            onIrAPersonal={() => setVista("personal")}
            perms={p}
          />
        ) : vista === "detalle" && eventoVer ? (
          <Detalle
            ev={eventoVer}
            onBack={() => setVista("lista")}
            onEdit={() => { setEditId(eventoVer.id); setVista("form"); }}
            onDelete={() => borrarEvento(eventoVer.id)}
            onUpdate={(patch) => actualizarEvento(eventoVer.id, patch)}
            onUpdateEvento={actualizarEvento}
            onDuplicate={() => duplicarEvento(eventoVer)}
            perms={p}
            usuario={usuario}
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
            eventos={eventos}
            clientes={clientes}
            onSaveCliente={guardarCliente}
          />
        ) : vista === "dashboard" ? (
          <Dashboard
            pendFact={pendFact}
            pendComp={pendComp}
            pagosVencidos={pendVenc}
            onVer={(id) => { setVerId(id); setVista("detalle"); }}
          />
        ) : vista === "led" && p.ledVer ? (
          <LedModulo perms={p} />
        ) : vista === "home-led" && p.verLed ? (
          <ResumenLed eventosLed={eventosLed} onVer={(id) => { setVerIdLed(id); setVista("detalle-led"); }} />
        ) : vista === "lista-led" && p.verLed ? (
          <ListaEventosLed
            eventosLed={eventosLed}
            busqueda={busquedaLed}
            setBusqueda={setBusquedaLed}
            perms={p}
            onNuevo={() => { setEditIdLed(null); setVista("form-led"); }}
            onVer={(id) => { setVerIdLed(id); setVista("detalle-led"); }}
          />
        ) : vista === "form-led" && p.verLed ? (
          <FormEventoLed
            base={eventoLedEdit || nuevoEventoLed()}
            onCancel={() => { setVista("lista-led"); setEditIdLed(null); }}
            onSave={guardarEventoLed}
            guardando={guardando}
            clientesLed={clientesLed}
            onSaveClienteLed={guardarClienteLed}
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
            onIrAPersonal={() => setVista("personal")}
            perms={p}
          />
        ) : vista === "detalle-led" && eventoLedVer ? (
          <DetalleLed
            ev={eventoLedVer}
            onBack={() => setVista("lista-led")}
            onEdit={() => { setEditIdLed(eventoLedVer.id); setVista("form-led"); }}
            onDelete={() => borrarEventoLed(eventoLedVer.id)}
            onUpdate={(patch) => actualizarEventoLed(eventoLedVer.id, patch)}
            perms={p}
            usuario={usuario}
            clientesLed={clientesLed}
            onSaveClienteLed={guardarClienteLed}
            eventosLed={eventosLed}
            onUpdateEventoLed={actualizarEventoLed}
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
          />
        ) : vista === "dashboard-led" && p.verLed ? (
          <Dashboard
            pendFact={pendFactLed}
            pendComp={pendCompLed}
            pagosVencidos={pendVencLed}
            onVer={(id) => { setVerIdLed(id); setVista("detalle-led"); }}
          />
        ) : vista === "clientes-led" && p.clientesLed ? (
          <ClientesSection
            clientes={clientesLed}
            eventos={eventosLed}
            onSave={guardarClienteLed}
            onDelete={borrarClienteLed}
            perms={{ ...p, clientes: p.clientesLed, clienteCrear: p.clienteLedCrear, clienteBorrar: p.clienteLedBorrar }}
            onVer={(id) => { setVerIdLed(id); setVista("detalle-led"); }}
          />
        ) : vista === "usuarios" && p.usuarios ? (
          <Usuarios
            usuarios={usuarios}
            actual={usuario}
            onCrear={onCrearUsuario}
            onActualizar={onActualizarUsuario}
            onCambiarPassword={onCambiarPassword}
            onBorrar={onBorrarUsuario}
          />
        ) : vista === "personal" ? (
          <Personal
            personas={personas}
            categorias={categoriasPersonal}
            sectores={sectoresPersonal}
            onSave={guardarPersona}
            onDelete={borrarPersona}
            onSaveCategoria={guardarCategoriaPersonal}
            onDeleteCategoria={borrarCategoriaPersonal}
            onSaveSector={guardarSectorPersonal}
            onDeleteSector={borrarSectorPersonal}
            onUnificar={unificarPersonas}
            perms={p}
            eventos={eventos}
          />
        ) : vista === "asistencia" && !p.soloLed ? (
          <AsistenciaModulo personas={personas} sectores={sectoresPersonal} perms={p} />
        ) : vista === "vacaciones" && p.vacacionesVer ? (
          <VacacionesModulo personas={personas} sectores={sectoresPersonal} categorias={categoriasPersonal} perms={p} />
        ) : vista === "clientes" && p.clientes ? (
          <ClientesSection
            clientes={clientes}
            eventos={eventos}
            onSave={guardarCliente}
            onDelete={borrarCliente}
            perms={p}
            onVer={(id) => { setVerId(id); setVista("detalle"); }}
          />
        ) : vista === "home" ? (
          <Home eventos={eventos} personas={personas} onVer={(id) => { setVerId(id); setVista("detalle"); }} />
        ) : (
          <Lista
            eventos={filtrados}
            total={eventos.length}
            busqueda={busqueda} setBusqueda={setBusqueda}
            filtroCats={filtroCats} setFiltroCats={setFiltroCats}
            filtroEmps={filtroEmps} setFiltroEmps={setFiltroEmps}
            filtroMods={filtroMods} setFiltroMods={setFiltroMods}
            filtroTiempo={filtroTiempo} setFiltroTiempo={setFiltroTiempo}
            conteosTiempo={conteosTiempo}
            onVer={(id) => { setVerId(id); setVista("detalle"); }}
            onEdit={(id) => { setEditId(id); setVista("form"); }}
            onDelete={borrarEvento}
            onNuevo={() => { setEditId(null); setVista("form"); }}
            onExportar={exportarJSON}
            todosEventos={eventos}
            perms={p}
            usuario={usuario}
          />
        )}
      </main>
    </div>
  );
}

/* ---------- Tab ---------- */
function Tab({ active, onClick, icon, children }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md transition-colors"
      style={{
        background: active ? C.panel2 : "transparent",
        color: active ? C.text : C.dim,
        border: `1px solid ${active ? C.border : "transparent"}`,
      }}
    >
      {icon}<span className="hidden sm:inline">{children}</span>
    </button>
  );
}

/* ---------- Badge ---------- */
function Badge({ color, children, solid }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
      style={{
        color: solid ? C.onGold : color,
        background: solid ? color : `${color}1a`,
        border: `1px solid ${color}40`,
      }}
    >
      {children}
    </span>
  );
}

// Escapa texto que puede venir de un usuario (nombre, observaciones, etc.) antes de
// insertarlo en un string de HTML armado a mano (exports a PDF/HTML) — sin esto, un
// <script> en un campo de texto se ejecutaría al abrir el archivo exportado.
const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ====================== GENERADOR HTML MULTI-EVENTO ====================== */
function generarHtmlEventos(evs) {
  const esc = escHtml;
  const fmtD = (f) => { if (!f) return "—"; const [y,m,d] = f.split("-"); return `${d}/${m}/${y}`; };
  const fmtM = (n, mon) => new Intl.NumberFormat("es-AR", { style: "currency", currency: (mon || "") === "USD" ? "USD" : "ARS", maximumFractionDigits: 0 }).format(Number(n) || 0);
  const COLS = { "Armado": "#4FD18B", "Armado + Prelight": "#e6a800", "Prelighting": "#9b8cff", "Rodaje": "#e8335a", "Desarme": "#64B5F6", "Prueba de cámara": "#7DD3FC", "Salida de equipos": "#FB923C", "Devolución": "#F472B6" };
  const fechaGen = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });

  const bloques = evs.map((ev) => {
    const m1 = Number(ev.montoM1) || 0;
    const m2 = Number(ev.montoM2) || 0;
    const total = m1 * 1.21 + m2;
    const dist = ev.distribucion === "MIXTO" ? "M1 + M2" : ev.distribucion === "M2" ? "MG M2" : "MG M1";

    let filas = `<tr><td class="lbl">Fecha</td><td>${fmtD(ev.fecha)}</td></tr>`;
    if (ev.categoria) filas += `<tr><td class="lbl">Categoría</td><td>${esc(ev.categoria)}</td></tr>`;
    const estArr = Array.isArray(ev.estudio) ? ev.estudio : ev.estudio ? [ev.estudio] : [];
    if (estArr.length > 0) filas += `<tr><td class="lbl">Estudio</td><td>${estArr.map(s => `Estudio ${esc(s)}`).join(", ")}</td></tr>`;
    if (ev.tipoProd) filas += `<tr><td class="lbl">Tipo producción</td><td>${esc(ev.tipoProd)}</td></tr>`;
    if (ev.razonSocial) filas += `<tr><td class="lbl">Razón social</td><td>${esc(ev.razonSocial)}</td></tr>`;
    filas += `<tr><td class="lbl">Empresa</td><td>${dist}</td></tr>`;
    filas += `<tr><td class="lbl">Total facturable</td><td><strong>${fmtM(total, ev.moneda)}</strong></td></tr>`;
    filas += `<tr><td class="lbl">Estado</td><td>${ev.facturado ? "✓ Facturado" : ev.confirmado ? "Listo para facturar" : "Borrador"}</td></tr>`;
    if (ev.director?.nombre) filas += `<tr><td class="lbl">Director/a</td><td>${esc(ev.director.nombre)}</td></tr>`;

    let parteHtml = "";
    if (ev.partes?.length) {
      const pts = ev.partes.filter(p => p.fechas?.length);
      if (pts.length) {
        parteHtml = `<div class="subsec">Fases: ` + pts.map(p => {
          const col = COLS[p.tipo] || "#888";
          return `<span class="fase-tag" style="background:${col}22;border:1px solid ${col};color:${col === "#e6a800" ? "#7a5500" : col}">${esc(p.tipo)} (${p.fechas.map(fmtD).join(", ")})</span>`;
        }).join(" ") + `</div>`;
      }
    }

    let equipoHtml = "";
    if (ev.integrantes?.length) {
      const rows = ev.integrantes.map(i => `<tr><td>${esc(i.nombre)}</td><td>${esc(i.rol)}</td><td style="color:#888;font-size:11px">${i.partes?.length ? i.partes.map(esc).join(", ") : "Todas"}</td></tr>`).join("");
      equipoHtml = `<div class="subsec"><table class="data"><tr><th>Nombre</th><th>Rol</th><th>Fases</th></tr>${rows}</table></div>`;
    }

    let obsHtml = "";
    if (ev.observaciones) obsHtml = `<div class="subsec obs">${esc(ev.observaciones)}</div>`;

    return `
      <div class="ev">
        <div class="ev-hdr">
          <span class="ev-nombre">${esc(ev.nombre) || "Sin nombre"}</span>
          <span class="ev-cat">${esc(ev.categoria)}</span>
        </div>
        <div class="ev-body">
          <table>${filas}</table>
          ${parteHtml}
          ${equipoHtml}
          ${obsHtml}
        </div>
      </div>`;
  }).join("");

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Reporte de proyectos — Cacodelphia Studios</title><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:Arial,Helvetica,sans-serif;background:#fff;color:#1a1a1a;padding:28px;max-width:820px;margin:0 auto;font-size:13px}
    .portada{border-bottom:3px solid #D4AF37;margin-bottom:24px;padding-bottom:16px}
    .portada h1{font-size:24px;font-weight:700;color:#1a1400;margin-bottom:4px}
    .portada p{color:#888;font-size:12px}
    .ev{border:1px solid #e0d9cc;border-radius:6px;margin-bottom:18px;overflow:hidden;page-break-inside:avoid}
    .ev-hdr{background:#f8f5ef;padding:10px 14px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #e0d9cc}
    .ev-nombre{font-weight:700;font-size:15px;color:#1a1400;flex:1}
    .ev-cat{font-size:11px;background:#D4AF3722;color:#7a5500;border:1px solid #D4AF37;padding:2px 8px;border-radius:99px}
    .ev-body{padding:12px 14px;display:flex;flex-direction:column;gap:10px}
    table{width:100%;border-collapse:collapse}
    th{text-align:left;font-size:11px;color:#888;padding:4px 8px;border-bottom:1px solid #eee}
    td{padding:4px 8px;font-size:12px;vertical-align:top}
    .lbl{color:#999;width:130px;font-size:11px}
    table.data tr:nth-child(even) td{background:#faf8f4}
    .subsec{font-size:12px}
    .fase-tag{display:inline-block;padding:2px 8px;border-radius:99px;font-size:11px;margin:2px 3px 2px 0}
    .obs{white-space:pre-wrap;line-height:1.6;color:#444;font-size:12px}
    @media print{body{padding:0}@page{margin:1.5cm}.ev{page-break-inside:avoid}}
  </style></head><body>
    <div class="portada">
      <h1>Reporte de proyectos — Cacodelphia Studios</h1>
      <p>${evs.length} proyecto${evs.length !== 1 ? "s" : ""} · Generado el ${fechaGen}</p>
    </div>
    ${bloques}
  </body></html>`;
}

/* ====================== EXPORT EVENTOS MODAL ====================== */
function ExportEventosModal({ eventos, onClose }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [seleccionados, setSeleccionados] = useState(() => new Set(eventos.map((e) => e.id)));

  const filtrados = useMemo(() => eventos.filter((e) => {
    if (filtro === "proximos" && (!e.fecha || e.fecha < hoy)) return false;
    if (filtro === "finalizados" && (!e.fecha || e.fecha >= hoy)) return false;
    if (busqueda && !(e.nombre || "").toLowerCase().includes(busqueda.toLowerCase())) return false;
    return true;
  }), [eventos, filtro, busqueda, hoy]);

  const toggle = (id) => setSeleccionados((prev) => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const todosVisiblesSeleccionados = filtrados.length > 0 && filtrados.every((e) => seleccionados.has(e.id));
  const toggleTodos = () => setSeleccionados((prev) => {
    const s = new Set(prev);
    if (todosVisiblesSeleccionados) filtrados.forEach((e) => s.delete(e.id));
    else filtrados.forEach((e) => s.add(e.id));
    return s;
  });

  const exportar = async () => {
    const evs = eventos.filter((e) => seleccionados.has(e.id));
    if (!evs.length) { alert("Seleccioná al menos un evento."); return; }
    let html;
    try { html = generarHtmlEventos(evs); }
    catch (e) { alert("Error al generar el reporte: " + e.message); return; }
    const defaultName = `proyectos-${new Date().toISOString().slice(0, 10)}.html`;
    if (typeof window.showSaveFilePicker === "function") {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: defaultName,
          types: [{ description: "Documento HTML", accept: { "text/html": [".html"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(new Blob([html], { type: "text/html;charset=utf-8" }));
        await writable.close();
        onClose(); return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = defaultName;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onClose();
  };

  return ReactDOM.createPortal(
    <div onClick={onClose} style={{
      position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.75)",
      display: "flex", alignItems: "flex-start", justifyContent: "center",
      paddingTop: "80px", padding: "80px 16px 16px",
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: C.panel, border: `1px solid ${C.border}`,
        borderRadius: "12px", width: "100%", maxWidth: "512px",
      }}>
        {/* cabecera */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "20px 20px 12px" }}>
          <Download size={16} color={C.gold} />
          <span style={{ fontWeight: 600, fontSize: "0.875rem", flex: 1, color: C.text }}>Descargar eventos</span>
          <button onClick={onClose} style={{ color: C.dim, background: "none", border: "none", padding: 0 }}><X size={16} /></button>
        </div>

        {/* filtros + buscador */}
        <div style={{ padding: "0 20px" }}>
          <div style={{ display: "flex", gap: "4px", marginBottom: "12px", flexWrap: "wrap" }}>
            {[{ v: "todos", l: "Todos" }, { v: "proximos", l: "Próximos" }, { v: "finalizados", l: "Finalizados" }].map(({ v, l }) => (
              <button key={v} onClick={() => setFiltro(v)}
                style={{ fontSize: "0.75rem", padding: "4px 10px", borderRadius: "9999px", background: filtro === v ? C.gold : C.panel2, color: filtro === v ? C.onGold : C.dim, border: `1px solid ${filtro === v ? C.gold : C.border}` }}>
                {l}
              </button>
            ))}
          </div>
          <div style={{ position: "relative", marginBottom: "12px" }}>
            <Search size={13} color={C.dim} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar evento…"
              style={{ width: "100%", fontSize: "0.875rem", padding: "8px 12px 8px 32px", borderRadius: "6px", background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark", boxSizing: "border-box" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "0.75rem", color: C.dim }}>{seleccionados.size} de {eventos.length} seleccionados</span>
            <button onClick={toggleTodos} style={{ fontSize: "0.75rem", padding: "4px 8px", borderRadius: "4px", color: C.gold, border: `1px solid ${C.gold}40`, background: "none" }}>
              {todosVisiblesSeleccionados ? "Deseleccionar visibles" : "Seleccionar visibles"}
            </button>
          </div>
        </div>

        {/* lista con scroll interno */}
        <div style={{ overflowY: "auto", maxHeight: "260px", padding: "0 20px 8px" }}>
          <div style={{ display: "grid", gap: "4px" }}>
            {filtrados.map((ev) => (
              <label key={ev.id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", borderRadius: "8px", background: C.panel2, border: `1px solid ${seleccionados.has(ev.id) ? C.gold + "40" : C.border}`, cursor: "pointer" }}>
                <input type="checkbox" checked={seleccionados.has(ev.id)} onChange={() => toggle(ev.id)}
                  style={{ width: "14px", height: "14px", accentColor: C.gold, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.875rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: C.text }}>{ev.nombre || "Sin nombre"}</div>
                  <div style={{ fontSize: "0.6875rem", color: C.dim }}>{fmtFecha(ev.fecha)} · {ev.categoria || "Sin categoría"}</div>
                </div>
              </label>
            ))}
            {filtrados.length === 0 && <p style={{ fontSize: "0.875rem", textAlign: "center", padding: "16px 0", color: C.dim }}>Sin resultados.</p>}
          </div>
        </div>

        {/* botones */}
        <div style={{ display: "flex", gap: "8px", padding: "16px 20px", borderTop: `1px solid ${C.border}` }}>
          <button onClick={onClose} style={{ flex: 1, fontSize: "0.875rem", padding: "8px 12px", borderRadius: "6px", background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
            Cancelar
          </button>
          <button onClick={exportar} style={{ flex: 1, fontSize: "0.875rem", fontWeight: 600, padding: "8px 12px", borderRadius: "6px", background: C.gold, color: C.onGold, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
            <Download size={13} /> Guardar como…
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ====================== ASISTENTE IA ====================== */
function AsistenteModal({ eventos, onClose, onVer }) {
  const [pregunta, setPregunta] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const ejemplos = [
    "¿Cuánto facturamos en USD este mes?",
    "Facturación por proyecto este mes",
    "¿Cuántos días trabajó Pablo este mes?",
    "¿Cuánto se demoró la facturación en promedio?",
    "Eventos confirmados sin facturar",
    "Pagos vencidos",
  ];

  const erroresMsg = {
    no_configurado: "El asistente todavía no está activado. Falta cargar la API key de Anthropic (ANTHROPIC_API_KEY) en las variables de entorno de Vercel.",
    sin_conexion: "No se pudo conectar con el servidor.",
    error_servidor: "El servidor devolvió un error.",
    error_anthropic: "Error al consultar la IA. Puede ser saldo agotado o límite de gasto alcanzado.",
    no_entendido: "No pude interpretar la pregunta. Probá reformularla más simple.",
    respuesta_invalida: "Respuesta inesperada del servidor.",
  };

  const preguntar = async (texto) => {
    const q = (texto ?? pregunta).trim();
    if (!q || cargando) return;
    setCargando(true); setError(""); setResultado(null);
    const resp = await consultarAsistente(q);
    setCargando(false);
    if (resp.error) { setError(erroresMsg[resp.error] || "Ocurrió un error."); return; }
    if (!resp.spec) { setError("No pude interpretar la pregunta."); return; }
    setResultado(aplicarSpecAsistente(resp.spec, eventos));
  };

  const hoyISO = new Date().toISOString().slice(0, 10);

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 sm:pt-20"
      style={{ background: "rgba(0,0,0,0.6)" }} onMouseDown={onClose}>
      <div className="w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl"
        style={{ background: C.panel, border: `1px solid ${C.border}` }}
        onMouseDown={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="flex items-center gap-2">
            <Sparkles size={16} color={C.gold} />
            <span className="text-sm font-semibold" style={{ color: C.text }}>Asistente de consultas</span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:opacity-80" style={{ color: C.dim }}><X size={16} /></button>
        </div>

        {/* input */}
        <div className="p-4">
          <div className="flex gap-2">
            <input ref={inputRef} value={pregunta}
              onChange={(e) => setPregunta(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") preguntar(); }}
              placeholder="Preguntá algo sobre tus eventos…"
              className="flex-1 text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
            <button onClick={() => preguntar()} disabled={cargando || !pregunta.trim()}
              className="px-3 py-2 rounded-md flex items-center gap-1.5 text-sm font-medium disabled:opacity-40"
              style={{ background: C.gold, color: C.onGold }}>
              {cargando ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>

          {/* ejemplos */}
          {!resultado && !error && !cargando && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {ejemplos.map((ej) => (
                <button key={ej} onClick={() => { setPregunta(ej); preguntar(ej); }}
                  className="text-[11px] px-2 py-1 rounded-full hover:opacity-80"
                  style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                  {ej}
                </button>
              ))}
            </div>
          )}

          {/* error */}
          {error && (
            <div className="mt-3 text-xs rounded-lg px-3 py-2 flex items-start gap-2"
              style={{ background: `${C.amber}14`, border: `1px solid ${C.amber}40`, color: C.amber }}>
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span>{error}</span>
            </div>
          )}

          {/* resultado */}
          {resultado && (
            <div className="mt-4">
              {resultado.explicacion && (
                <p className="text-[11px] mb-2" style={{ color: C.dim }}>{resultado.explicacion}</p>
              )}

              {/* Headline según intención */}
              {resultado.intencion === "sumar" && (
                <div className="grid gap-2 mb-3">
                  {resultado.sumaARS != null && (
                    <div className="rounded-xl p-3 flex items-center justify-between" style={{ background: C.panel2, border: `1px solid ${C.gold}40` }}>
                      <span className="text-[10px] font-semibold uppercase" style={{ color: C.gold }}>Total facturable ARS</span>
                      <span className="font-mono font-extrabold text-sm" style={{ color: C.gold }}>{fmtMoneda(resultado.sumaARS, "ARS")}</span>
                    </div>
                  )}
                  {resultado.sumaUSD != null && (
                    <div className="rounded-xl p-3 flex items-center justify-between" style={{ background: C.panel2, border: `1px solid ${C.cyan}40` }}>
                      <span className="text-[10px] font-semibold uppercase" style={{ color: C.cyan }}>Total facturable USD</span>
                      <span className="font-mono font-extrabold text-sm" style={{ color: C.cyan }}>{fmtMoneda(resultado.sumaUSD, "USD")}</span>
                    </div>
                  )}
                </div>
              )}

              {resultado.intencion === "contar" && (
                <div className="rounded-xl p-3 mb-3 flex items-center justify-between" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                  <span className="text-[10px] font-semibold uppercase" style={{ color: C.dim }}>Cantidad de eventos</span>
                  <span className="font-mono font-extrabold text-lg" style={{ color: C.gold }}>{resultado.valor}</span>
                </div>
              )}

              {resultado.intencion === "dias_persona" && (
                <div className="rounded-xl p-3 mb-3 flex items-center justify-between" style={{ background: C.panel2, border: `1px solid ${C.gold}40` }}>
                  <span className="text-[10px] font-semibold uppercase" style={{ color: C.gold }}>Días trabajados</span>
                  <span className="font-mono font-extrabold text-lg" style={{ color: C.gold }}>{resultado.valor} día{resultado.valor === 1 ? "" : "s"}</span>
                </div>
              )}

              {resultado.intencion === "demora" && (
                <div className="rounded-xl p-3 mb-3" style={{ background: C.panel2, border: `1px solid ${C.gold}40` }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase" style={{ color: C.gold }}>
                      Demora promedio {resultado.metricaDemora === "comprobante" ? "de comprobante" : "de facturación"}
                    </span>
                    <span className="font-mono font-extrabold text-lg" style={{ color: C.gold }}>
                      {resultado.demoraProm == null ? "—" : `${resultado.demoraProm} día${resultado.demoraProm === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  {resultado.demoraSinDato > 0 && (
                    <p className="text-[10px] mt-1" style={{ color: C.dim }}>
                      {resultado.demoraSinDato} evento{resultado.demoraSinDato === 1 ? "" : "s"} sin datos de fecha para calcular la demora.
                    </p>
                  )}
                </div>
              )}

              {/* Desglose por grupo */}
              {resultado.grupos && resultado.grupos.length > 0 && (
                <div className="mb-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: C.dim }}>Desglose</div>
                  <div className="max-h-56 overflow-auto grid gap-1">
                    {resultado.grupos.map((g) => (
                      <div key={g.clave} className="rounded-lg px-3 py-1.5 flex items-center justify-between gap-2"
                        style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                        <span className="text-xs truncate" style={{ color: C.text }}>{g.clave}</span>
                        <span className="text-[11px] font-mono shrink-0" style={{ color: C.gold }}>
                          {resultado.intencion === "dias_persona" ? `${g.dias} día${g.dias === 1 ? "" : "s"}`
                            : resultado.intencion === "sumar"
                              ? [g.sumaARS ? fmtMoneda(g.sumaARS, "ARS") : null, g.sumaUSD ? fmtMoneda(g.sumaUSD, "USD") : null].filter(Boolean).join(" · ") || "$ 0"
                              : `${g.cantidad} ev.`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* lista de eventos */}
              {resultado.intencion === "demora" ? (
                <>
                  <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: C.dim }}>
                    Detalle por evento
                  </div>
                  <div className="max-h-64 overflow-auto grid gap-1.5">
                    {resultado.demoraDetalle.length === 0 ? (
                      <p className="text-xs py-4 text-center" style={{ color: C.dim }}>Sin datos suficientes para calcular demoras.</p>
                    ) : (
                      resultado.demoraDetalle.map(({ ev, dias }) => (
                        <button key={ev.id} onClick={() => onVer(ev.id)}
                          className="w-full text-left rounded-lg px-3 py-2 flex items-center justify-between gap-2 hover:opacity-80"
                          style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate" style={{ color: C.text }}>{ev.nombre}</div>
                            <div className="text-[10px] font-mono" style={{ color: C.dim }}>{fmtFecha(ev.fecha)}</div>
                          </div>
                          <span className="text-[11px] font-mono shrink-0" style={{ color: dias > 30 ? C.rose : C.gold }}>
                            {dias} día{dias === 1 ? "" : "s"}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: C.dim }}>
                    {resultado.resultados.length} evento{resultado.resultados.length === 1 ? "" : "s"}
                  </div>
                  <div className="max-h-64 overflow-auto grid gap-1.5">
                    {resultado.resultados.length === 0 ? (
                      <p className="text-xs py-4 text-center" style={{ color: C.dim }}>Ningún evento coincide.</p>
                    ) : (
                      resultado.resultados.map((e) => {
                        const finalizado = e.fecha && e.fecha < hoyISO;
                        return (
                          <button key={e.id} onClick={() => onVer(e.id)}
                            className="w-full text-left rounded-lg px-3 py-2 flex items-center justify-between gap-2 hover:opacity-80"
                            style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate" style={{ color: C.text }}>{e.nombre}</div>
                              <div className="text-[10px] font-mono" style={{ color: C.dim }}>
                                {fmtFecha(e.fecha)}{e.categoria ? ` · ${e.categoria}` : ""}{finalizado ? " · finalizado" : ""}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono shrink-0" style={{ color: e.moneda === "USD" ? C.cyan : C.gold }}>
                              {fmtMoneda(totalFacturable(e), e.moneda)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              <button onClick={() => { setResultado(null); setPregunta(""); inputRef.current?.focus(); }}
                className="mt-3 text-[11px] hover:opacity-80" style={{ color: C.gold }}>
                Nueva consulta
              </button>
            </div>
          )}

          <p className="text-[10px] mt-4" style={{ color: C.dim }}>
            El asistente interpreta tu pregunta y filtra los eventos localmente. Los montos no salen de tu navegador.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ====================== FILTROS LISTA ====================== */
function FiltrosLista({ busqueda, setBusqueda, filtroCats, setFiltroCats, filtroEmps, setFiltroEmps, filtroMods, setFiltroMods }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const activeCount = filtroCats.length + filtroEmps.length + filtroMods.length;

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const toggle = (arr, setArr, val) => {
    setArr(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);
  };

  const limpiar = () => { setFiltroCats([]); setFiltroEmps([]); setFiltroMods([]); };

  const CheckItem = ({ checked, label, onChange }) => (
    <label className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:opacity-80 transition-opacity">
      <input type="checkbox" checked={checked} onChange={onChange}
        className="accent-[#D4AF37] rounded" style={{ width: 14, height: 14 }} />
      <span style={{ color: checked ? C.text : C.dim }}>{label}</span>
    </label>
  );

  const GroupLabel = ({ children }) => (
    <div className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.gold }}>{children}</div>
  );

  return (
    <div className="flex flex-wrap gap-2 mb-4 items-center">
      <div className="relative flex-1 min-w-[180px]">
        <Search size={15} color={C.dim} className="absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar evento, director, razón social, integrante…"
          className="w-full text-sm pl-9 pr-3 py-2 rounded-md"
          style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text }}
        />
      </div>
      <div className="relative" ref={ref}>
        <button onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-md transition-colors"
          style={{ background: activeCount > 0 ? C.panel2 : C.panel, border: `1px solid ${activeCount > 0 ? C.gold : C.border}`, color: activeCount > 0 ? C.gold : C.dim }}>
          <Layers size={14} />
          Filtros
          {activeCount > 0 && (
            <span className="text-[10px] font-mono px-1.5 rounded-full" style={{ background: C.gold, color: C.onGold }}>{activeCount}</span>
          )}
        </button>
        {open && (
          <div className="absolute right-0 top-full mt-1 z-50 rounded-xl shadow-2xl overflow-hidden"
            style={{ background: C.panel, border: `1px solid ${C.border}`, minWidth: 220 }}>
            <GroupLabel>Categoría</GroupLabel>
            {CATEGORIAS.map((cat) => (
              <CheckItem key={cat} label={cat} checked={filtroCats.includes(cat)} onChange={() => toggle(filtroCats, setFiltroCats, cat)} />
            ))}
            <div style={{ borderTop: `1px solid ${C.border}` }} />
            <GroupLabel>Modalidad de rodaje</GroupLabel>
            {MODALIDAD_RODAJE.map((mod) => (
              <CheckItem key={mod} label={mod} checked={filtroMods.includes(mod)} onChange={() => toggle(filtroMods, setFiltroMods, mod)} />
            ))}
            <div style={{ borderTop: `1px solid ${C.border}` }} />
            <GroupLabel>Empresa</GroupLabel>
            {DISTRIBUCION_FILTRO.map((d) => (
              <CheckItem key={d.value} label={d.label} checked={filtroEmps.includes(d.value)} onChange={() => toggle(filtroEmps, setFiltroEmps, d.value)} />
            ))}
            {activeCount > 0 && (
              <>
                <div style={{ borderTop: `1px solid ${C.border}` }} />
                <button onClick={limpiar} className="w-full text-center text-[11px] py-2 hover:opacity-80" style={{ color: C.amber }}>
                  Limpiar filtros
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ====================== LISTA ====================== */
function Lista({ eventos, total, busqueda, setBusqueda, filtroCats, setFiltroCats, filtroEmps, setFiltroEmps, filtroMods, setFiltroMods, filtroTiempo, setFiltroTiempo, conteosTiempo, onVer, onEdit, onDelete, onNuevo, onExportar, todosEventos = [], perms = {}, usuario = {} }) {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const [exportModal, setExportModal] = useState(false);
  const tabs = [
    { value: "proximos", label: "Próximos", count: conteosTiempo.proximos },
    { value: "finalizados", label: "Finalizados", count: conteosTiempo.finalizados },
    { value: "todos", label: "Todos", count: conteosTiempo.todos },
  ];
  return (
    <div className="fade">
      {exportModal && <ExportEventosModal eventos={todosEventos} onClose={() => setExportModal(false)} />}
      {/* pestañas por fecha + acciones */}
      <div className="flex flex-wrap gap-1.5 mb-3 items-center">
        {tabs.map((t) => {
          const active = filtroTiempo === t.value;
          return (
            <button
              key={t.value}
              onClick={() => setFiltroTiempo(t.value)}
              className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md transition-colors"
              style={{
                background: active ? C.panel2 : "transparent",
                color: active ? C.text : C.dim,
                border: `1px solid ${active ? C.gold : C.border}`,
              }}
            >
              <Calendar size={13} />
              {t.label}
              <span className="font-mono text-[10px] px-1.5 rounded-full"
                style={{ background: active ? C.gold : C.panel2, color: active ? C.onGold : C.dim }}>
                {t.count}
              </span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-1.5">
          {perms.importarExportar && (
            <button
              onClick={() => setExportModal(true)}
              title="Descargar eventos (JSON)"
              className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}
            >
              <Download size={15} /> <span className="hidden sm:inline">Descargar eventos</span>
            </button>
          )}
          {perms.eventoCrear && (
            <button
              onClick={onNuevo}
              className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-md transition-colors"
              style={{ background: C.gold, color: C.onGold }}
            >
              <Plus size={16} /> <span className="hidden sm:inline">Nuevo evento</span>
            </button>
          )}
        </div>
      </div>

      {/* filtros */}
      <FiltrosLista
        busqueda={busqueda} setBusqueda={setBusqueda}
        filtroCats={filtroCats} setFiltroCats={setFiltroCats}
        filtroEmps={filtroEmps} setFiltroEmps={setFiltroEmps}
        filtroMods={filtroMods} setFiltroMods={setFiltroMods}
      />

      {eventos.length === 0 ? (
        <div className="rounded-xl text-center py-16 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Film size={28} color={C.dim} className="mx-auto mb-3" />
          <p className="text-sm" style={{ color: C.dim }}>
            {total === 0 ? "Todavía no cargaste eventos." : "Ningún evento coincide con el filtro."}
          </p>
          {total === 0 && perms.eventoCrear && (
            <button onClick={onNuevo} className="mt-4 text-sm font-medium px-4 py-2 rounded-md inline-flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold }}>
              <Plus size={15} /> Cargar el primero
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-2.5">
          {eventos.map((e) => {
            const finalizado = e.fecha && e.fecha < hoyISO;
            return (
            <div key={e.id} onClick={() => onVer(e.id)}
              className="group rounded-xl p-3.5 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center gap-3"
              style={{
                background: C.panel,
                border: `1px solid ${C.border}`,
                opacity: finalizado ? 0.78 : 1,
              }}
              onMouseEnter={(ev) => ev.currentTarget.style.borderColor = C.gold + "80"}
              onMouseLeave={(ev) => ev.currentTarget.style.borderColor = C.border}
            >
              <div className="font-mono text-xs w-20 shrink-0 flex items-center gap-1.5" style={{ color: finalizado ? C.dim : C.gold }}>
                <Calendar size={13} /> {fmtFecha(e.fecha)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{e.nombre || <span style={{ color: C.dim }}>Sin nombre</span>}</div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {e.categoria && <Badge color={C.gold}><Film size={11} />{e.categoria}</Badge>}
                  {e.modalidadRodaje && <Badge color="#64B5F6">{e.modalidadRodaje}</Badge>}
                  {normEstudio(e.estudio).length > 0 && <Badge color={C.amber}><Building2 size={11} />{estudioLabel(e.estudio)}</Badge>}
                  {e.tipoProd && <Badge color="#9b8cff">{e.tipoProd}</Badge>}
                  {e.trackeo && <Badge color={e.trackeo === "Con trackeo" ? C.green : C.dim}><Crosshair size={11} />{e.trackeo.replace(" trackeo", "")}</Badge>}
                  <Badge color={C.dim}><Building2 size={11} />{empresaLabel(e.distribucion)}</Badge>
                  {totalDias(e.partes, e.modalidadRodaje) > 0 && <Badge color={C.amber}><Clock size={11} />{totalDias(e.partes, e.modalidadRodaje)}d</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {/* Badge de mensajes no leídos */}
                {(() => {
                  const noLeidos = mensajesNoLeidos(e.mensajes, e.id, usuario?.id);
                  return noLeidos > 0 ? (
                    <button
                      onClick={(ev) => { ev.stopPropagation(); onVer(e.id); }}
                      title={`${noLeidos} observación${noLeidos > 1 ? "es" : ""} sin leer`}
                      className="flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full shrink-0"
                      style={{ background: C.amber, color: "#1a1200" }}
                    >
                      <MessageSquare size={11} /> {noLeidos}
                    </button>
                  ) : null;
                })()}
                <div className="text-right">
                  <div className="font-mono text-sm">{fmtMoneda(totalFacturable(e), e.moneda)}</div>
                  <div className="flex gap-1 justify-end mt-1 flex-wrap">
                    {finalizado && <Badge color={C.dim}>Finalizado</Badge>}
                    {!e.confirmado && <Badge color={C.dim}>Borrador</Badge>}
                    {e.confirmado && !e.facturado && <Badge color={C.amber}>Listo p/ facturar</Badge>}
                    {e.facturado && <Badge solid color={C.green}>Facturado</Badge>}
                    {e.facturado && !e.comprobantePago && <Badge color={C.rose}>S/ comprob.</Badge>}
                    {(() => {
                      const est = estadoCobro(e);
                      if (est === "cobrado") return <Badge solid color={C.green}>Cobrado</Badge>;
                      if (est === "parcial") return <Badge color={C.amber}>Cobro parcial</Badge>;
                      return null;
                    })()}
                    {(() => {
                      const d = diasVencimientoPago(e);
                      if (d === null) return null;
                      if (d < 0) return <Badge color={C.rose}>Pago vencido ({Math.abs(d)}d)</Badge>;
                      if (d <= 7) return <Badge color={C.amber}>Vence en {d}d</Badge>;
                      return null;
                    })()}
                  </div>
                </div>
                <div className="flex gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                  {perms.eventoEditar && (
                    <IconBtn onClick={(ev) => { ev.stopPropagation(); onEdit(e.id); }} title="Editar"><Pencil size={15} /></IconBtn>
                  )}
                  {perms.eventoBorrar && (
                    <IconBtn onClick={(ev) => { ev.stopPropagation(); if (confirm("¿Borrar evento?")) onDelete(e.id); }} title="Borrar" danger><Trash2 size={15} /></IconBtn>
                  )}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ====================== DASHBOARD ====================== */
function Dashboard({ pendFact, pendComp, pagosVencidos, onVer }) {
  return (
    <div className="fade grid gap-5">
      {pagosVencidos.length > 0 && (
        <TablaPend
          titulo="Pagos vencidos"
          icon={<AlertTriangle size={16} color={C.rose} />}
          color={C.rose}
          rows={pagosVencidos}
          onVer={onVer}
          vacio=""
          extraCol={{ header: "Vencimiento", render: (e) => {
            const d = diasVencimientoPago(e);
            return d !== null && d < 0 ? `Hace ${Math.abs(d)} días` : "—";
          }}}
        />
      )}
      <TablaPend
        titulo="Pendientes de facturación"
        icon={<AlertTriangle size={16} color={C.amber} />}
        color={C.amber}
        rows={pendFact}
        onVer={onVer}
        vacio="Nada pendiente de facturar."
      />
      <TablaPend
        titulo="Pendientes de comprobante de pago"
        icon={<Clock size={16} color={C.rose} />}
        color={C.rose}
        rows={pendComp}
        onVer={onVer}
        vacio="Todos los comprobantes cargados."
      />
    </div>
  );
}

function TablaPend({ titulo, icon, color, rows, onVer, vacio, extraCol }) {
  const headers = ["Fecha", "Evento", "Estudio", "Distrib.", "Monto M1", "Monto M2", "Total"];
  if (extraCol) headers.push(extraCol.header);
  return (
    <section className="rounded-xl overflow-hidden" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: `1px solid ${C.border}` }}>
        {icon}<h2 className="font-semibold text-sm">{titulo}</h2>
        <span className="ml-auto font-mono text-xs px-2 py-0.5 rounded-full" style={{ background: `${color}1a`, color }}>{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm px-4 py-8 text-center" style={{ color: C.dim }}>{vacio}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ color: C.dim }} className="text-[11px] uppercase tracking-wide">
                {headers.map((h) => (
                  <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} onClick={() => onVer(e.id)} className="cursor-pointer transition-colors"
                  style={{ borderTop: `1px solid ${C.border}` }}
                  onMouseEnter={(ev) => ev.currentTarget.style.background = C.panel2}
                  onMouseLeave={(ev) => ev.currentTarget.style.background = "transparent"}>
                  <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap" style={{ color: C.dim }}>{fmtFecha(e.fecha)}</td>
                  <td className="px-4 py-2.5 font-medium">{e.nombre}</td>
                  <td className="px-4 py-2.5">{estudioLabel(e.estudio)}</td>
                  <td className="px-4 py-2.5 text-xs">{empresaLabel(e.distribucion)}</td>
                  <td className="px-4 py-2.5 font-mono whitespace-nowrap text-xs">
                    {fmtMoneda(montoM1(e) * 1.21, e.moneda)}
                  </td>
                  <td className="px-4 py-2.5 font-mono whitespace-nowrap text-xs">
                    {fmtMoneda(montoM2(e), e.moneda)}
                  </td>
                  <td className="px-4 py-2.5 font-mono whitespace-nowrap" style={{ color: C.gold }}>
                    {fmtMoneda(totalFacturable(e), e.moneda)}
                  </td>
                  {extraCol && (
                    <td className="px-4 py-2.5 text-xs font-semibold" style={{ color: C.rose }}>
                      {extraCol.render(e)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ====================== CALENDARIO MES ====================== */
function CalendarioMes({ anio, mes, eventos, onVer, mostrarFiltroEstudio = true, leyendaPartes = [...PARTES_PROD, ...PARTES_RENTAL] }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const [filtroEstudio, setFiltroEstudio] = useState("");
  const prefix = `${anio}-${String(mes + 1).padStart(2, "0")}`;
  const firstDow = new Date(anio, mes, 1).getDay();
  const daysInMonth = new Date(anio, mes + 1, 0).getDate();
  const startOffset = (firstDow + 6) % 7;
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const estudios = mostrarFiltroEstudio ? ESTUDIOS : [];

  const eventosFiltrados = useMemo(() =>
    filtroEstudio ? eventos.filter((e) => normEstudio(e.estudio).includes(filtroEstudio)) : eventos,
  [eventos, filtroEstudio]);

  const getEventosDelDia = (day) => {
    if (!day) return [];
    const dateStr = `${prefix}-${String(day).padStart(2, "0")}`;
    return eventosFiltrados
      .filter((ev) => getFechasEvento(ev).has(dateStr))
      .map((ev) => ({
        ...ev,
        partesDelDia: (ev.partes || []).filter((p) => (p.fechas || []).includes(dateStr)).map((p) => p.tipo),
      }));
  };

  const DIAS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

  return (
    <div className="rounded-xl p-4 mb-6" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <Calendar size={15} color={C.amber} />
        <h2 className="text-sm font-semibold">Calendario — {MESES_ES[mes]} {anio}</h2>
        {estudios.length > 0 && (
          <div className="flex items-center gap-1 ml-2">
            <button
              onClick={() => setFiltroEstudio("")}
              className="text-[10px] px-2 py-0.5 rounded-full"
              style={{ background: !filtroEstudio ? C.gold : C.panel2, color: !filtroEstudio ? C.onGold : C.dim, border: `1px solid ${!filtroEstudio ? C.gold : C.border}` }}>
              Todos
            </button>
            {estudios.map((est) => (
              <button key={est}
                onClick={() => setFiltroEstudio(filtroEstudio === est ? "" : est)}
                className="text-[10px] px-2 py-0.5 rounded-full"
                style={{ background: filtroEstudio === est ? C.gold : C.panel2, color: filtroEstudio === est ? C.onGold : C.dim, border: `1px solid ${filtroEstudio === est ? C.gold : C.border}` }}>
                Est. {est}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {leyendaPartes.map((p) => (
            <span key={p} className="flex items-center gap-1 text-[10px]" style={{ color: C.dim }}>
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: PARTES_COLORS[p] }} />
              {p}
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-0.5 mb-0.5">
        {DIAS.map((d) => (
          <div key={d} className="text-center text-[10px] font-semibold uppercase tracking-wide py-1.5" style={{ color: C.dim }}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, idx) => {
          if (!day) return <div key={`e-${idx}`} className="rounded-lg" style={{ minHeight: 56 }} />;
          const dateStr = `${prefix}-${String(day).padStart(2, "0")}`;
          const isHoy = dateStr === hoy;
          const evsDia = getEventosDelDia(day);
          const tieneCosas = evsDia.length > 0;
          return (
            <div key={day} className="rounded-lg p-1 flex flex-col" style={{
              minHeight: 56,
              background: isHoy ? `${C.gold}18` : tieneCosas ? `${C.panel2}` : "transparent",
              border: `1px solid ${isHoy ? C.gold + "60" : tieneCosas ? C.border : "transparent"}`,
            }}>
              <span className="text-[10px] font-mono text-right leading-none mb-0.5"
                style={{ color: isHoy ? C.gold : tieneCosas ? C.text : C.dim }}>
                {day}
              </span>
              <div className="flex flex-col gap-0.5 mt-0.5">
                {evsDia.slice(0, 3).map((ev) => (
                  <button key={ev.id}
                    onClick={() => onVer(ev.id)}
                    title={`${ev.nombre || "Sin nombre"}${ev.partesDelDia.length ? ` — ${ev.partesDelDia.join(", ")}` : ""}`}
                    className="text-left rounded px-1 py-0.5 text-[8px] leading-tight truncate transition-opacity hover:opacity-75"
                    style={{ background: getColorPartes(ev.partesDelDia), color: "#fff" }}>
                    {ev.nombre || "Sin nombre"}{normEstudio(ev.estudio).length > 0 ? ` · ${normEstudio(ev.estudio).map(s=>`E${s}`).join("+")}` : ""}
                  </button>
                ))}
                {evsDia.length > 3 && (
                  <span className="text-[8px] text-center" style={{ color: C.dim }}>+{evsDia.length - 3} más</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ====================== BARCHART 12 MESES ====================== */
function BarChart6Meses({ eventos, mesActual, anioActual, onMesClick }) {
  const meses = useMemo(() => {
    const arr = [];
    for (let i = 4; i >= -1; i--) {
      let m = mesActual - i, a = anioActual;
      while (m < 0) { m += 12; a--; }
      while (m > 11) { m -= 12; a++; }
      const pref = `${a}-${String(m + 1).padStart(2, "0")}`;
      const evs = eventos.filter((e) => e.fecha?.startsWith(pref));
      const totalARS = evs.filter((e) => e.moneda !== "USD").reduce((s, e) => s + totalFacturable(e), 0);
      const totalUSD = evs.filter((e) => e.moneda === "USD").reduce((s, e) => s + totalFacturable(e), 0);
      const equivARS = totalARS + evs.filter((e) => e.moneda === "USD").reduce((s, e) => {
        const tc = tipoCambio(e);
        return s + totalFacturable(e) * (tc || 0);
      }, 0);
      arr.push({ mes: m, anio: a, totalARS, totalUSD, equivARS, label: MESES_ES[m].slice(0, 3), count: evs.length });
    }
    return arr;
  }, [eventos, mesActual, anioActual]);

  const tieneUSD = meses.some((m) => m.totalUSD > 0);
  const barVal = (m) => {
    const eq = tieneUSD ? m.equivARS : m.totalARS;
    return eq > 0 ? eq : m.totalARS + m.totalUSD;
  };
  const maxVal = Math.max(...meses.map((m) => barVal(m)), 1);

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide mb-3" style={{ color: C.dim }}>
        Últimos 6 meses
      </p>
      <div className="flex gap-3">
        {meses.map((m, i) => {
          const val = barVal(m);
          const hasData = m.totalARS > 0 || m.totalUSD > 0;
          const pct = val / maxVal;
          const isActual = m.mes === mesActual && m.anio === anioActual;
          const barColor = isActual ? C.gold : C.dim;
          const clickable = !isActual && onMesClick;
          return (
            <div key={i} className={`flex-1 flex flex-col items-center gap-1 ${clickable ? "cursor-pointer" : ""}`}
              onClick={() => clickable && onMesClick(m.mes, m.anio)}>
              <div className="text-center leading-snug" style={{ minHeight: 28 }}>
                {hasData && (
                  tieneUSD ? (
                    <>
                      <span className="text-[8px] uppercase font-bold block" style={{ color: barColor }}>Total equiv. en ARS</span>
                      <span className="text-[11px] font-mono font-extrabold block" style={{ color: barColor }}>{fmtMoneda(m.equivARS, "ARS")}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[8px] uppercase font-bold block" style={{ color: barColor }}>Total</span>
                      <span className="text-[11px] font-mono font-extrabold block" style={{ color: barColor }}>{fmtMoneda(m.totalARS, "ARS")}</span>
                    </>
                  )
                )}
              </div>
              <div className="w-full flex items-end" style={{ height: 120 }}>
                <div className={`w-full rounded-t transition-all duration-700 ${clickable ? "hover:opacity-80" : ""}`}
                  style={{
                    height: `${Math.max(pct * 100, hasData ? 4 : 0)}%`,
                    background: isActual ? C.gold : `${C.gold}40`,
                    minHeight: hasData ? 4 : 0,
                  }} />
              </div>
              <span className="text-[11px] font-semibold w-full text-center"
                style={{ color: isActual ? C.gold : C.dim }}>
                {m.label}
              </span>
              <div className="text-center leading-snug mt-0.5" style={{ minHeight: 24 }}>
                {hasData && (
                  <>
                    {m.totalARS > 0 && (
                      <span className="text-[9px] block" style={{ color: C.gold }}>Total ARS: <span className="font-mono font-bold">{fmtMoneda(m.totalARS, "ARS")}</span></span>
                    )}
                    {m.totalUSD > 0 && (
                      <span className="text-[9px] block" style={{ color: C.cyan }}>Total USD: <span className="font-mono font-bold">{fmtMoneda(m.totalUSD, "USD")}</span></span>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ====================== PDF MODAL ====================== */
function generarHtmlPdf(ev, sel) {
  const esc = escHtml;
  const fmtD = (f) => { if (!f) return "—"; const [y,m,d] = f.split("-"); return `${d}/${m}/${y}`; };
  const fmtM = (n, mon) => new Intl.NumberFormat("es-AR", { style: "currency", currency: mon === "USD" ? "USD" : "ARS", maximumFractionDigits: 0 }).format(Number(n) || 0);

  const secciones = [];

  if (sel.produccion) {
    let rows = "";
    const campos = [
      ["Fecha", fmtD(ev.fecha)],
      ["Categoría", ev.categoria || "—"],
      ["Estudio", (() => { const a = Array.isArray(ev.estudio) ? ev.estudio : ev.estudio ? [ev.estudio] : []; return a.length ? a.map(s => `Estudio ${s}`).join(", ") : "—"; })()],
      ["Modalidad", ev.modalidadRodaje || "—"],
      ["Tipo producción", ev.tipoProd || "—"],
      ["Trackeo", ev.trackeo || "—"],
      ["Equipamiento", ev.equipamiento ? `Sí — ${esc(ev.equipamientoDetalle || "")}` : "No"],
    ];
    campos.forEach(([l, v]) => { rows += `<tr><td class="lbl">${l}</td><td>${v}</td></tr>`; });
    secciones.push(`<div class="sec"><div class="sec-hdr">Producción</div><div class="sec-body"><table>${rows}</table></div></div>`);
  }

  if (sel.facturacion) {
    const dist = ev.distribucion === "MIXTO" ? "M1 + M2" : ev.distribucion === "M2" ? "MG M2" : "MG M1";
    let rows = "";
    const m1 = Number(ev.montoM1) || 0;
    const m2 = Number(ev.montoM2) || 0;
    const campos = [
      ["Empresa", dist],
      ["Razón social", esc(ev.razonSocial) || "—"],
      ["Moneda", ev.moneda || "ARS"],
      ...(m1 ? [["Monto M1 (c/IVA)", fmtM(m1 * 1.21, ev.moneda)]] : []),
      ...(m2 ? [["Monto M2 (efectivo)", fmtM(m2, ev.moneda)]] : []),
      ["Total facturable", fmtM((m1 * 1.21) + m2, ev.moneda)],
      ["Medio de pago", esc(ev.medioPago) || "—"],
      ["Forma de pago", esc(ev.formaPago) || "—"],
      ["Cant. facturas", ev.cantFacturas || "—"],
      ["Estado", ev.facturado ? "Facturado" : ev.confirmado ? "Listo p/ facturar" : "Borrador"],
      ["Comprobante de pago", ev.comprobantePago ? "Adjunto" : "Pendiente"],
    ];
    campos.forEach(([l, v]) => { rows += `<tr><td class="lbl">${l}</td><td>${v}</td></tr>`; });
    secciones.push(`<div class="sec"><div class="sec-hdr">Facturación</div><div class="sec-body"><table>${rows}</table></div></div>`);
  }

  if (sel.equipo && ev.integrantes?.length) {
    let rows = `<tr><th>Nombre</th><th>Rol</th><th>Fases</th></tr>`;
    ev.integrantes.forEach((i) => {
      const fases = i.partes?.length ? esc(i.partes.join(", ")) : "Todas";
      rows += `<tr><td>${esc(i.nombre) || "—"}</td><td>${esc(i.rol) || "—"}</td><td style="font-size:11px;color:#666">${fases}</td></tr>`;
    });
    secciones.push(`<div class="sec"><div class="sec-hdr">Equipo</div><div class="sec-body"><table class="data">${rows}</table></div></div>`);
  }

  if (sel.partes && ev.partes?.length) {
    const COLS = { "Armado": "#4FD18B", "Armado + Prelight": "#e6a800", "Prelighting": "#9b8cff", "Rodaje": "#e8335a", "Desarme": "#64B5F6", "Prueba de cámara": "#7DD3FC", "Salida de equipos": "#FB923C", "Devolución": "#F472B6" };
    let inner = "";
    ev.partes.filter(p => p.fechas?.length).forEach((p) => {
      const fechasStr = (p.fechas || []).map(fmtD).join(" · ");
      const color = COLS[p.tipo] || "#888";
      inner += `<div class="fase-row"><span class="fase-dot" style="background:${color}"></span><strong>${p.tipo}</strong><span class="fase-fechas">${fechasStr}</span></div>`;
    });
    if (!inner) inner = `<p style="color:#888;font-size:12px">Sin fechas cargadas.</p>`;
    secciones.push(`<div class="sec"><div class="sec-hdr">Partes del proyecto</div><div class="sec-body">${inner}</div></div>`);
  }

  if (sel.direccion && ev.director) {
    const d = ev.director;
    let rows = "";
    [["Nombre", esc(d.nombre) || "—"], ["Teléfono", esc(d.telefono) || "—"], ["Email", esc(d.email) || "—"]].forEach(([l,v]) => {
      rows += `<tr><td class="lbl">${l}</td><td>${v}</td></tr>`;
    });
    secciones.push(`<div class="sec"><div class="sec-hdr">Dirección</div><div class="sec-body"><table>${rows}</table></div></div>`);
  }

  if (sel.externo && ev.equipoExterno?.length) {
    let rows = `<tr><th>Nombre</th><th>Rol</th></tr>`;
    ev.equipoExterno.forEach((x) => { rows += `<tr><td>${esc(x.nombre) || "—"}</td><td>${esc(x.rol) || "—"}</td></tr>`; });
    secciones.push(`<div class="sec"><div class="sec-hdr">Equipo técnico externo</div><div class="sec-body"><table class="data">${rows}</table></div></div>`);
  }

  if (sel.observaciones && ev.observaciones) {
    secciones.push(`<div class="sec"><div class="sec-hdr">Observaciones</div><div class="sec-body"><p style="white-space:pre-wrap;line-height:1.6">${esc(ev.observaciones)}</p></div></div>`);
  }

  const fecha = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${esc(ev.nombre) || "Evento"}</title><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:Arial,Helvetica,sans-serif;background:#fff;color:#1a1a1a;padding:24px 28px;max-width:800px;margin:0 auto;font-size:13px}
    h1{font-size:22px;font-weight:700;margin-bottom:2px;color:#1a1400}
    .meta{color:#888;font-size:11px;margin-bottom:20px;border-bottom:2px solid #D4AF37;padding-bottom:10px}
    .meta strong{color:#D4AF37}
    .sec{margin-bottom:14px;border:1px solid #e0d9cc;border-radius:6px;overflow:hidden;page-break-inside:avoid}
    .sec-hdr{background:#f8f5ef;padding:7px 12px;font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#6b5f3e;border-bottom:1px solid #e0d9cc}
    .sec-body{padding:12px}
    table{width:100%;border-collapse:collapse}
    th{text-align:left;font-size:11px;color:#888;padding:4px 8px;border-bottom:1px solid #eee}
    td{padding:5px 8px;font-size:12px;vertical-align:top}
    table.data tr:nth-child(even) td{background:#faf8f4}
    .lbl{color:#999;width:140px;font-size:11px}
    .fase-row{display:flex;align-items:baseline;gap:8px;margin-bottom:7px;flex-wrap:wrap}
    .fase-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex-shrink:0;margin-top:3px}
    .fase-fechas{color:#666;font-size:11px}
    @media print{body{padding:0}@page{margin:1.5cm}}
  </style></head><body>
    <h1>${esc(ev.nombre) || "Sin nombre"}</h1>
    <div class="meta">Fecha: <strong>${new Date(ev.fecha + "T12:00:00").toLocaleDateString("es-AR", {day:"2-digit",month:"long",year:"numeric"}) || "—"}</strong> &nbsp;·&nbsp; ${esc(ev.categoria) || ""} ${ev.estudio ? "· Estudio " + esc(String(ev.estudio)) : ""} &nbsp;·&nbsp; Generado el ${fecha}</div>
    ${secciones.join("")}
  </body></html>`;
}

function PdfModal({ ev, onClose }) {
  const SECCIONES = [
    { id: "produccion", label: "Producción" },
    { id: "facturacion", label: "Facturación" },
    { id: "equipo", label: "Equipo" },
    { id: "partes", label: "Partes del proyecto" },
    { id: "direccion", label: "Dirección" },
    { id: "externo", label: "Equipo técnico externo" },
    { id: "observaciones", label: "Observaciones" },
  ];
  const [sel, setSel] = useState(() => SECCIONES.reduce((a, s) => ({ ...a, [s.id]: true }), {}));
  const toggle = (id) => setSel((p) => ({ ...p, [id]: !p[id] }));

  const generar = async () => {
    const html = generarHtmlPdf(ev, sel);
    const nombreLimpio = (ev.nombre || "evento").replace(/[^a-zA-Z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
    const defaultName = `${nombreLimpio}${ev.fecha ? "-" + ev.fecha : ""}.html`;

    if (typeof window.showSaveFilePicker === "function") {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: defaultName,
          types: [{ description: "Documento HTML", accept: { "text/html": [".html"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(html);
        await writable.close();
        onClose();
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-6 overflow-y-auto"
      style={{ background: "rgba(0,0,0,0.85)" }}
      onClick={onClose}>
      <div className="rounded-xl p-5 w-full max-w-sm"
        style={{ background: C.panel, border: `1px solid ${C.border}` }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-3">
          <Printer size={16} color={C.gold} />
          <h2 className="font-semibold text-sm flex-1">Exportar PDF — {ev.nombre || "Sin nombre"}</h2>
          <button onClick={onClose} style={{ color: C.dim }}><X size={16} /></button>
        </div>
        <p className="text-xs mb-3" style={{ color: C.dim }}>Elegí qué secciones incluir:</p>
        <div className="grid gap-1.5 mb-4">
          {SECCIONES.map((s) => (
            <label key={s.id}
              className="flex items-center gap-2.5 cursor-pointer px-3 py-2 rounded-lg"
              style={{ background: C.panel2, border: `1px solid ${sel[s.id] ? C.gold + "50" : C.border}` }}>
              <input type="checkbox" checked={sel[s.id]} onChange={() => toggle(s.id)}
                className="w-3.5 h-3.5 rounded" style={{ accentColor: C.gold }} />
              <span className="text-sm">{s.label}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 text-sm px-3 py-2 rounded-md"
            style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
            Cancelar
          </button>
          <button onClick={generar}
            className="flex-1 text-sm font-semibold px-3 py-2 rounded-md flex items-center justify-center gap-1.5"
            style={{ background: C.gold, color: C.onGold }}>
            <Printer size={13} /> Imprimir / PDF
          </button>
        </div>
      </div>
    </div>
  );
}

/* ====================== HOME / RESUMEN ====================== */
function AnimNum({ value }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = value;
    if (from === to) return;
    let start = null;
    const duration = 550;
    const step = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);
  return <>{display}</>;
}

function StatCard({ label, value, color, icon, fullRow }) {
  return (
    <div
      className={`rounded-xl p-4 flex flex-col gap-2${fullRow ? " col-span-2 sm:col-span-1" : ""}`}
      style={{ background: C.panel, border: `1px solid ${C.border}` }}
    >
      <div className="flex items-center gap-1.5" style={{ color }}>
        {icon}
        <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-4xl font-bold font-mono leading-none" style={{ color }}>
        <AnimNum value={value} />
      </div>
    </div>
  );
}


/* ====================== LED ====================== */
const LED_MODULO_VACIO = {
  codigo: "", nombre: "", pitch: "", anchoMm: "", altoMm: "",
  pitchAnchoPx: "", pitchAltoPx: "", ancho1mPx: "", alto1mPx: "",
  carpeta: "", tipoEquipo: "",
};
const LED_EQUIPO_VACIO = {
  codigo: "", nombre: "", carpeta: "", tipoEquipo: "",
  puertosEthernet: "", puertosFibra: "", capacidadMaxPixeles: "",
  resolucion: "", maximoAltoAncho: "",
  inputHdmi: "", inputDisplayport: "", inputDvi: "", inputSdi: "",
  contenidoInterno: false, observaciones: "",
};

function LedModulo({ perms }) {
  const editable = !!perms?.ledEditar;
  const [tab, setTab] = useState("modulos"); // modulos | equipos
  const [modulos, setModulos] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    const [ms, es] = await Promise.all([listLedModulos(), listLedEquipos()]);
    setModulos(ms);
    setEquipos(es);
  }, []);

  useEffect(() => {
    (async () => {
      setCargando(true);
      try {
        await seedLedModulosIniciales();
        await seedLedEquiposIniciales();
        await cargar();
      } catch (e) {
        console.error(e);
        setError("No se pudo cargar el catálogo LED: " + e.message);
      }
      setCargando(false);
    })();
  }, [cargar]);

  useEffect(() => {
    const u1 = subscribeLedModulos(cargar);
    const u2 = subscribeLedEquipos(cargar);
    return () => { u1(); u2(); };
  }, [cargar]);

  const guardarModulo = async (m) => { await upsertLedModulo(m); await cargar(); };
  const borrarModulo = async (id) => { await deleteLedModulo(id); await cargar(); };
  const guardarEquipo = async (e) => { await upsertLedEquipo(e); await cargar(); };
  const borrarEquipo = async (id) => { await deleteLedEquipo(id); await cargar(); };

  return (
    <div className="fade">
      <div className="flex items-center gap-2 mb-1">
        <Grid3x3 size={18} color={C.gold} />
        <h1 className="text-lg font-semibold">Módulo LED</h1>
      </div>
      <p className="text-xs mb-4" style={{ color: C.dim }}>
        Catálogo de módulos de pantalla LED y equipos de video (senders, escaladores, media servers,
        procesadores) para venta y alquiler.
        {!editable && " Tenés acceso de solo lectura a este módulo."}
      </p>

      {error && (
        <div className="rounded-md px-3 py-2 mb-3 text-xs" style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}40`, color: C.rose }}>
          {error}
        </div>
      )}

      <div className="flex items-center gap-0.5 p-0.5 rounded-lg mb-4 w-fit" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
        {[
          { value: "modulos", label: `Módulos LED (${modulos.length})` },
          { value: "equipos", label: `Senders / Video (${equipos.length})` },
        ].map((o) => (
          <button key={o.value} onClick={() => setTab(o.value)}
            className="text-xs font-medium px-3 py-1.5 rounded-md transition-all"
            style={{
              background: tab === o.value ? C.panel : "transparent",
              color: tab === o.value ? C.text : C.dim,
              border: tab === o.value ? `1px solid ${C.border}` : "1px solid transparent",
            }}>
            {o.label}
          </button>
        ))}
      </div>

      {cargando ? (
        <div style={{ color: C.dim }} className="font-mono text-sm py-16 text-center">cargando…</div>
      ) : tab === "modulos" ? (
        <LedModulosTabla items={modulos} onSave={guardarModulo} onDelete={borrarModulo} editable={editable} />
      ) : (
        <LedEquiposTabla items={equipos} onSave={guardarEquipo} onDelete={borrarEquipo} editable={editable} />
      )}
    </div>
  );
}

function LedModulosTabla({ items, onSave, onDelete, editable }) {
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState(null); // "new" | id | null
  const [f, setF] = useState(LED_MODULO_VACIO);
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return items;
    return items.filter((m) => (m.codigo + " " + m.nombre).toLowerCase().includes(q));
  }, [items, busqueda]);

  const empezarNuevo = () => { setF(LED_MODULO_VACIO); setEditando("new"); };
  const empezarEditar = (m) => { setF({ ...LED_MODULO_VACIO, ...m }); setEditando(m.id); };
  const cancelar = () => { setEditando(null); setF(LED_MODULO_VACIO); };

  // Recalcula los campos derivados a partir de pitch + medidas físicas.
  const recalcular = () => {
    const pitch = Number(f.pitch);
    if (!pitch) return;
    const anchoMm = Number(f.anchoMm) || 0;
    const altoMm = Number(f.altoMm) || 0;
    setF((p) => ({
      ...p,
      pitchAnchoPx: anchoMm ? Math.round((anchoMm / pitch) * 10) / 10 : p.pitchAnchoPx,
      pitchAltoPx: altoMm ? Math.round((altoMm / pitch) * 10) / 10 : p.pitchAltoPx,
      ancho1mPx: Math.round((1000 / pitch) * 10) / 10,
      alto1mPx: Math.round((1000 / pitch) * 10) / 10,
    }));
  };

  const guardar = async () => {
    if (!f.nombre.trim()) { alert("Poné el nombre del módulo."); return; }
    setGuardando(true);
    try {
      await onSave(editando === "new" ? { ...f } : { ...f, id: editando });
      cancelar();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar el módulo: " + e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} color={C.dim} className="absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por código o nombre…"
            className="w-full text-sm pl-9 pr-3 py-2 rounded-md"
            style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text }} />
        </div>
        {editable && !editando && (
          <button onClick={empezarNuevo}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-md"
            style={{ background: C.gold, color: C.onGold }}>
            <Plus size={16} /> Nuevo módulo
          </button>
        )}
      </div>

      {editando && (
        <div className="rounded-xl p-4 mb-4" style={{ background: C.panel, border: `1px solid ${C.gold}55` }}>
          <h3 className="text-sm font-semibold mb-3">{editando === "new" ? "Nuevo módulo LED" : "Editar módulo LED"}</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Código"><Input value={f.codigo} onChange={(v) => set("codigo", v)} placeholder="RPMO0001" /></Field>
            <Field label="Nombre *" full><Input value={f.nombre} onChange={(v) => set("nombre", v)} placeholder="Nombre del módulo" /></Field>
            <Field label="Pitch (mm)"><Input type="number" value={f.pitch} onChange={(v) => set("pitch", v)} placeholder="6" /></Field>
            <Field label="Ancho (mm)"><Input type="number" value={f.anchoMm} onChange={(v) => set("anchoMm", v)} placeholder="500" /></Field>
            <Field label="Alto (mm)"><Input type="number" value={f.altoMm} onChange={(v) => set("altoMm", v)} placeholder="500" /></Field>
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Resolución (calculada)</span>
              <button type="button" onClick={recalcular} className="text-[11px] flex items-center gap-1 hover:opacity-80" style={{ color: C.gold }}>
                <RefreshCw size={12} /> Recalcular desde pitch/medidas
              </button>
            </div>
            <div className="grid sm:grid-cols-4 gap-2">
              <Field label="Píx. ancho (módulo)"><Input type="number" value={f.pitchAnchoPx} onChange={(v) => set("pitchAnchoPx", v)} placeholder="0" /></Field>
              <Field label="Píx. alto (módulo)"><Input type="number" value={f.pitchAltoPx} onChange={(v) => set("pitchAltoPx", v)} placeholder="0" /></Field>
              <Field label="Píx./m ancho"><Input type="number" value={f.ancho1mPx} onChange={(v) => set("ancho1mPx", v)} placeholder="0" /></Field>
              <Field label="Píx./m alto"><Input type="number" value={f.alto1mPx} onChange={(v) => set("alto1mPx", v)} placeholder="0" /></Field>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <Field label="Categoría / carpeta"><Input value={f.carpeta} onChange={(v) => set("carpeta", v)} placeholder="JUPITERLED/PANTALLAS LED/MODULOS" /></Field>
            <Field label="Tipo de equipo"><Input value={f.tipoEquipo} onChange={(v) => set("tipoEquipo", v)} placeholder="Artículo físico" /></Field>
          </div>

          <div className="flex gap-2 mt-3">
            <button onClick={guardar} disabled={guardando}
              className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.gold, color: C.onGold }}>
              <Check size={15} /> {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button onClick={cancelar} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl overflow-hidden" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                {["Código", "Nombre", "Pitch", "Ancho×Alto (mm)", "Píx. módulo", "Píx./m", ""].map((h) => (
                  <th key={h} className="text-left px-3 py-2 font-medium" style={{ color: C.dim }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map((m) => (
                <tr key={m.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td className="px-3 py-2 font-mono" style={{ color: C.dim }}>{m.codigo || "—"}</td>
                  <td className="px-3 py-2">{m.nombre}</td>
                  <td className="px-3 py-2 font-mono">{m.pitch || "—"}</td>
                  <td className="px-3 py-2 font-mono">{m.anchoMm && m.altoMm ? `${m.anchoMm}×${m.altoMm}` : "—"}</td>
                  <td className="px-3 py-2 font-mono">{m.pitchAnchoPx && m.pitchAltoPx ? `${m.pitchAnchoPx}×${m.pitchAltoPx}` : "—"}</td>
                  <td className="px-3 py-2 font-mono">{m.ancho1mPx || "—"}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {editable && (
                      <div className="flex justify-end gap-1">
                        <IconBtn onClick={() => empezarEditar(m)} title="Editar"><Pencil size={13} /></IconBtn>
                        <IconBtn onClick={() => { if (confirm(`¿Borrar "${m.nombre}"?`)) onDelete(m.id); }} title="Borrar" danger><Trash2 size={13} /></IconBtn>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-8 text-center" style={{ color: C.dim }}>Sin resultados.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function LedEquiposTabla({ items, onSave, onDelete, editable }) {
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState(null);
  const [f, setF] = useState(LED_EQUIPO_VACIO);
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return items;
    return items.filter((e) => (e.codigo + " " + e.nombre + " " + e.carpeta).toLowerCase().includes(q));
  }, [items, busqueda]);

  const empezarNuevo = () => { setF(LED_EQUIPO_VACIO); setEditando("new"); };
  const empezarEditar = (e) => { setF({ ...LED_EQUIPO_VACIO, ...e }); setEditando(e.id); };
  const cancelar = () => { setEditando(null); setF(LED_EQUIPO_VACIO); };

  const guardar = async () => {
    if (!f.nombre.trim()) { alert("Poné el nombre del equipo."); return; }
    setGuardando(true);
    try {
      await onSave(editando === "new" ? { ...f } : { ...f, id: editando });
      cancelar();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar el equipo: " + e.message);
    } finally {
      setGuardando(false);
    }
  };

  // Última parte de la carpeta (ej: "JUPITERLED/VIDEO/SENDERS" -> "SENDERS")
  const categoria = (carpeta) => (carpeta || "").split("/").filter(Boolean).pop() || "—";

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} color={C.dim} className="absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por código, nombre o categoría…"
            className="w-full text-sm pl-9 pr-3 py-2 rounded-md"
            style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text }} />
        </div>
        {editable && !editando && (
          <button onClick={empezarNuevo}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-md"
            style={{ background: C.gold, color: C.onGold }}>
            <Plus size={16} /> Nuevo equipo
          </button>
        )}
      </div>

      {editando && (
        <div className="rounded-xl p-4 mb-4" style={{ background: C.panel, border: `1px solid ${C.gold}55` }}>
          <h3 className="text-sm font-semibold mb-3">{editando === "new" ? "Nuevo equipo de video" : "Editar equipo de video"}</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Código"><Input value={f.codigo} onChange={(v) => set("codigo", v)} placeholder="RVSE0001" /></Field>
            <Field label="Nombre *" full><Input value={f.nombre} onChange={(v) => set("nombre", v)} placeholder="Nombre del equipo" /></Field>
            <Field label="Categoría / carpeta"><Input value={f.carpeta} onChange={(v) => set("carpeta", v)} placeholder="JUPITERLED/VIDEO/SENDERS" /></Field>
            <Field label="Tipo de equipo"><Input value={f.tipoEquipo} onChange={(v) => set("tipoEquipo", v)} placeholder="Artículo físico" /></Field>
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <span className="text-[11px] font-semibold uppercase tracking-wide block mb-2" style={{ color: C.dim }}>Conectividad y capacidad</span>
            <div className="grid sm:grid-cols-3 gap-2">
              <Field label="Puertos ethernet"><Input type="number" value={f.puertosEthernet} onChange={(v) => set("puertosEthernet", v)} placeholder="0" /></Field>
              <Field label="Puertos fibra"><Input type="number" value={f.puertosFibra} onChange={(v) => set("puertosFibra", v)} placeholder="0" /></Field>
              <Field label="Capacidad máx. píxeles"><Input type="number" value={f.capacidadMaxPixeles} onChange={(v) => set("capacidadMaxPixeles", v)} placeholder="0" /></Field>
              <Field label="Resolución máxima"><Input value={f.resolucion} onChange={(v) => set("resolucion", v)} placeholder="1920×1200 a 60 Hz" /></Field>
              <Field label="Máximo alto/ancho" full><Input value={f.maximoAltoAncho} onChange={(v) => set("maximoAltoAncho", v)} placeholder="ej: 4096 píxeles de ancho o 1920 de alto" /></Field>
            </div>
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <span className="text-[11px] font-semibold uppercase tracking-wide block mb-2" style={{ color: C.dim }}>Inputs</span>
            <div className="grid sm:grid-cols-4 gap-2">
              <Field label="HDMI"><Input type="number" value={f.inputHdmi} onChange={(v) => set("inputHdmi", v)} placeholder="0" /></Field>
              <Field label="DisplayPort"><Input type="number" value={f.inputDisplayport} onChange={(v) => set("inputDisplayport", v)} placeholder="0" /></Field>
              <Field label="DVI"><Input type="number" value={f.inputDvi} onChange={(v) => set("inputDvi", v)} placeholder="0" /></Field>
              <Field label="SDI"><Input type="number" value={f.inputSdi} onChange={(v) => set("inputSdi", v)} placeholder="0" /></Field>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 mt-3 items-end">
            <label className="flex items-center gap-2 text-sm px-3 py-2 rounded-md cursor-pointer" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <input type="checkbox" checked={f.contenidoInterno} onChange={(e) => set("contenidoInterno", e.target.checked)} />
              Tiene contenido/reproductor interno
            </label>
          </div>
          <Field label="Observaciones" full><Input value={f.observaciones} onChange={(v) => set("observaciones", v)} placeholder="Requerimientos u observaciones específicas" /></Field>

          <div className="flex gap-2 mt-3">
            <button onClick={guardar} disabled={guardando}
              className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.gold, color: C.onGold }}>
              <Check size={15} /> {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button onClick={cancelar} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl overflow-hidden" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                {["Código", "Nombre", "Categoría", "Eth.", "Fibra", "Cap. máx. píx.", "Resolución", "Máx. alto/ancho", ""].map((h) => (
                  <th key={h} className="text-left px-3 py-2 font-medium whitespace-nowrap" style={{ color: C.dim }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map((e) => (
                <tr key={e.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td className="px-3 py-2 font-mono" style={{ color: C.dim }}>{e.codigo || "—"}</td>
                  <td className="px-3 py-2">{e.nombre}</td>
                  <td className="px-3 py-2">{categoria(e.carpeta)}</td>
                  <td className="px-3 py-2 font-mono">{e.puertosEthernet || "—"}</td>
                  <td className="px-3 py-2 font-mono">{e.puertosFibra || "—"}</td>
                  <td className="px-3 py-2 font-mono">{e.capacidadMaxPixeles ? Number(e.capacidadMaxPixeles).toLocaleString("es-AR") : "—"}</td>
                  <td className="px-3 py-2">{e.resolucion || "—"}</td>
                  <td className="px-3 py-2">{e.maximoAltoAncho || "—"}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {editable && (
                      <div className="flex justify-end gap-1">
                        <IconBtn onClick={() => empezarEditar(e)} title="Editar"><Pencil size={13} /></IconBtn>
                        <IconBtn onClick={() => { if (confirm(`¿Borrar "${e.nombre}"?`)) onDelete(e.id); }} title="Borrar" danger><Trash2 size={13} /></IconBtn>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr><td colSpan={9} className="px-3 py-8 text-center" style={{ color: C.dim }}>Sin resultados.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ====================== LED: RESUMEN ====================== */
function ResumenLed({ eventosLed, onVer }) {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());

  const prefijo = `${anio}-${String(mes + 1).padStart(2, "0")}`;
  const eventosMes = useMemo(() => eventosLed.filter((e) => (e.fecha || "").startsWith(prefijo)), [eventosLed, prefijo]);

  const navMes = (dir) => {
    let m = mes + dir, a = anio;
    if (m < 0) { m = 11; a--; }
    if (m > 11) { m = 0; a++; }
    setMes(m); setAnio(a);
  };

  const finStats = useMemo(() => {
    let totalARS = 0, facturadoARS = 0, totalUSD = 0, facturadoUSD = 0;
    eventosMes.forEach((e) => {
      const tot = totalFacturable(e);
      if ((e.moneda || "ARS") === "USD") { totalUSD += tot; if (e.facturado) facturadoUSD += tot; }
      else { totalARS += tot; if (e.facturado) facturadoARS += tot; }
    });
    return { totalARS, facturadoARS, pendienteARS: totalARS - facturadoARS, totalUSD, facturadoUSD, pendienteUSD: totalUSD - facturadoUSD, tieneUSD: totalUSD > 0 };
  }, [eventosMes]);

  const contarPor = useCallback((campo) => {
    const map = {};
    eventosMes.forEach((e) => { const k = e[campo] || "Sin definir"; map[k] = (map[k] || 0) + 1; });
    return Object.entries(map);
  }, [eventosMes]);
  const porTipo = useMemo(() => contarPor("tipoInstalacion"), [contarPor]);
  const porUbicacion = useMemo(() => contarPor("ubicacion"), [contarPor]);

  const eventosCalendario = useMemo(
    () => eventosLed.map((e) => ({ ...e, partes: partesEventoLed(e) })),
    [eventosLed]
  );

  return (
    <div className="fade">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <Grid3x3 size={18} color={C.gold} />
            <h1 className="text-xl font-bold tracking-tight">Resumen LED</h1>
          </div>
          <p className="text-xs mt-0.5" style={{ color: C.dim }}>Vista general de instalaciones y facturación LED.</p>
        </div>
        <div
          className="ml-auto flex items-center gap-1 rounded-xl px-3 py-1.5"
          style={{ background: C.panel, border: `1px solid ${C.border}` }}
        >
          <button
            onClick={() => navMes(-1)}
            className="p-1 rounded transition-colors"
            style={{ color: C.dim }}
            onMouseEnter={(e) => e.currentTarget.style.color = C.text}
            onMouseLeave={(e) => e.currentTarget.style.color = C.dim}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="font-semibold text-sm w-40 text-center select-none">
            {MESES_ES[mes]} {anio}
          </span>
          <button
            onClick={() => navMes(1)}
            className="p-1 rounded transition-colors"
            style={{ color: C.dim }}
            onMouseEnter={(e) => e.currentTarget.style.color = C.text}
            onMouseLeave={(e) => e.currentTarget.style.color = C.dim}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <CalendarioMes anio={anio} mes={mes} eventos={eventosCalendario} onVer={onVer} mostrarFiltroEstudio={false} leyendaPartes={PARTES_LED} />

      <div className="rounded-xl p-4 mb-5" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <h2 className="text-sm font-semibold mb-3">Facturación — {MESES_ES[mes]} {anio}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
          {[
            { label: "Total ARS", val: finStats.totalARS, color: C.gold },
            { label: "Facturado ARS", val: finStats.facturadoARS, color: C.amber },
            { label: "Sin facturar ARS", val: finStats.pendienteARS, color: C.gold, bold: true },
          ].map(({ label, val, color, bold }) => (
            <div key={label} className="rounded-xl p-3 flex flex-col gap-1" style={{ background: C.panel2, border: `1px solid ${bold ? color + "60" : C.border}` }}>
              <span className={`text-[10px] font-semibold uppercase tracking-wide ${bold ? "font-extrabold" : ""}`} style={{ color }}>{label}</span>
              <span className={`font-mono text-sm ${bold ? "font-extrabold text-base" : "font-bold"}`} style={{ color }}>{fmtMoneda(val, "ARS")}</span>
            </div>
          ))}
        </div>
        {finStats.tieneUSD && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: "Total USD", val: finStats.totalUSD, color: C.cyan },
              { label: "Facturado USD", val: finStats.facturadoUSD, color: C.cyanMid },
              { label: "Sin facturar USD", val: finStats.pendienteUSD, color: C.cyan, bold: true },
            ].map(({ label, val, color, bold }) => (
              <div key={label} className="rounded-xl p-3 flex flex-col gap-1" style={{ background: C.panel2, border: `1px solid ${bold ? color + "60" : C.border}` }}>
                <span className={`text-[10px] font-semibold uppercase tracking-wide ${bold ? "font-extrabold" : ""}`} style={{ color }}>{label}</span>
                <span className={`font-mono text-sm ${bold ? "font-extrabold text-base" : "font-bold"}`} style={{ color }}>{fmtMoneda(val, "USD")}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        <div className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <h2 className="text-sm font-semibold mb-3">Tipo de instalación</h2>
          {porTipo.length === 0 ? (
            <p className="text-xs" style={{ color: C.dim }}>Sin trabajos este mes.</p>
          ) : (
            <div className="flex flex-wrap gap-2">{porTipo.map(([k, v]) => <Badge key={k} color={C.gold}>{k} ×{v}</Badge>)}</div>
          )}
        </div>
        <div className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <h2 className="text-sm font-semibold mb-3">Ubicación</h2>
          {porUbicacion.length === 0 ? (
            <p className="text-xs" style={{ color: C.dim }}>Sin trabajos este mes.</p>
          ) : (
            <div className="flex flex-wrap gap-2">{porUbicacion.map(([k, v]) => <Badge key={k} color={C.cyan}>{k} ×{v}</Badge>)}</div>
          )}
        </div>
      </div>

      <div className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <h2 className="text-sm font-semibold mb-3">Trabajos del mes ({eventosMes.length})</h2>
        {eventosMes.length === 0 ? (
          <p className="text-xs" style={{ color: C.dim }}>Sin trabajos cargados este mes.</p>
        ) : (
          <div className="grid gap-2">
            {eventosMes.map((e) => (
              <button key={e.id} onClick={() => onVer(e.id)} className="text-left rounded-lg p-3 flex items-center justify-between gap-2"
                style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{e.nombre || "Sin nombre"}</div>
                  <div className="text-[11px]" style={{ color: C.dim }}>{fmtFecha(e.fecha)} · {e.tipoInstalacion || "—"} · {e.ubicacion || "—"}</div>
                </div>
                <span className="font-mono text-xs shrink-0" style={{ color: C.gold }}>{fmtMoneda(totalFacturable(e), e.moneda)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ====================== LED: LISTA DE EVENTOS ====================== */
function ListaEventosLed({ eventosLed, busqueda, setBusqueda, perms, onNuevo, onVer }) {
  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return eventosLed;
    return eventosLed.filter((e) => (e.nombre + " " + e.razonSocial).toLowerCase().includes(q));
  }, [eventosLed, busqueda]);

  const estadoInfo = (e) => {
    if (!e.confirmado) return { label: "Borrador", color: C.amber };
    if (!e.facturado) return { label: "Listo p/ facturar", color: C.cyan };
    if (!e.comprobantePago) return { label: "S/comprob.", color: C.rose };
    return { label: "Facturado", color: C.green };
  };

  return (
    <div className="fade">
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} color={C.dim} className="absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar trabajo, cliente…"
            className="w-full text-sm pl-9 pr-3 py-2 rounded-md" style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text }} />
        </div>
        {perms.eventoLedCrear && (
          <button onClick={onNuevo} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-md" style={{ background: C.gold, color: C.onGold }}>
            <Plus size={16} /> Nuevo trabajo
          </button>
        )}
      </div>

      {filtrados.length === 0 ? (
        <div className="rounded-xl text-center py-16 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Grid3x3 size={28} color={C.dim} className="mx-auto mb-3" />
          <p className="text-sm mb-3" style={{ color: C.dim }}>Todavía no cargaste trabajos LED.</p>
          {perms.eventoLedCrear && (
            <button onClick={onNuevo} className="text-sm font-medium px-4 py-2 rounded-md" style={{ background: C.gold, color: C.onGold }}>Cargar el primero</button>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          {filtrados.map((e) => {
            const info = estadoInfo(e);
            return (
              <button key={e.id} onClick={() => onVer(e.id)} className="text-left rounded-xl p-3.5 flex items-center gap-3 w-full"
                style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{e.nombre || "Sin nombre"}</div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5 text-xs items-center" style={{ color: C.dim }}>
                    <span className="font-mono">{fmtFecha(e.fecha)}</span>
                    {e.tipoInstalacion && <Badge color={C.gold}>{e.tipoInstalacion}</Badge>}
                    {e.ubicacion && <Badge color={C.cyan}>{e.ubicacion}</Badge>}
                    {e.razonSocial && <span>{e.razonSocial}</span>}
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0" style={{ background: `${info.color}1e`, color: info.color, border: `1px solid ${info.color}55` }}>{info.label}</span>
                <span className="font-mono text-sm shrink-0" style={{ color: C.gold }}>{fmtMoneda(totalFacturable(e), e.moneda)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ====================== LED: FORMULARIO ====================== */
function FormEventoLed({ base, onCancel, onSave, guardando, clientesLed = [], onSaveClienteLed, personas = [], categorias = [], sectores = [], onIrAPersonal, perms = {} }) {
  const [f, setF] = useState(() => ({ ...base }));
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const [fechaArmadoInput, setFechaArmadoInput] = useState("");
  const [fechaDesarmeInput, setFechaDesarmeInput] = useState("");
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const personasFiltradas = filtrarPersonasPorSectorCat(personas, filtroSectorId, filtroCatId);

  const seleccionarClienteLed = (id) => {
    if (id === "__nuevo") { set("clienteId", ""); return; }
    const c = clientesLed.find((x) => x.id === id);
    if (!c) { set("clienteId", ""); return; }
    setF((p) => ({ ...p, clienteId: c.id, razonSocial: c.razonSocial || "", cuit: c.cuit || "" }));
  };

  const agregarFechaArmado = () => {
    if (!fechaArmadoInput) return;
    setF((p) => ({ ...p, armadoFechas: [...new Set([...(p.armadoFechas || []), fechaArmadoInput])].sort() }));
    setFechaArmadoInput("");
  };
  const quitarFechaArmado = (fecha) => setF((p) => ({ ...p, armadoFechas: p.armadoFechas.filter((x) => x !== fecha) }));
  const agregarFechaDesarme = () => {
    if (!fechaDesarmeInput) return;
    setF((p) => ({ ...p, desarmeFechas: [...new Set([...(p.desarmeFechas || []), fechaDesarmeInput])].sort() }));
    setFechaDesarmeInput("");
  };
  const quitarFechaDesarme = (fecha) => setF((p) => ({ ...p, desarmeFechas: p.desarmeFechas.filter((x) => x !== fecha) }));

  const agregarIntegrante = () => setF((p) => ({ ...p, integrantes: [...(p.integrantes || []), { personaId: "", nombre: "", rol: "", partes: [] }] }));
  const elegirPersonaIntegrante = (idx, personaId) => {
    const persona = personas.find((x) => x.id === personaId);
    setF((p) => {
      const arr = [...(p.integrantes || [])];
      arr[idx] = { ...arr[idx], personaId, nombre: persona?.nombre || "" };
      return { ...p, integrantes: arr };
    });
  };
  const setIntegranteRol = (idx, rol) => setF((p) => {
    const arr = [...(p.integrantes || [])];
    arr[idx] = { ...arr[idx], rol };
    return { ...p, integrantes: arr };
  });
  const toggleIntegranteParte = (idx, tipo) => setF((p) => {
    const arr = [...(p.integrantes || [])];
    const partes = arr[idx].partes || [];
    arr[idx] = { ...arr[idx], partes: partes.includes(tipo) ? partes.filter((t) => t !== tipo) : [...partes, tipo] };
    return { ...p, integrantes: arr };
  });
  const quitarIntegrante = (idx) => setF((p) => ({ ...p, integrantes: p.integrantes.filter((_, i) => i !== idx) }));

  const agregarCuota = () => setF((p) => ({ ...p, cuotasPago: [...(p.cuotasPago || []), { id: crypto.randomUUID(), label: "", dias: "", fecha: "", monto: "" }] }));
  const setCuota = (idx, campo, val) => setF((p) => {
    const arr = [...(p.cuotasPago || [])];
    arr[idx] = { ...arr[idx], [campo]: val };
    if (campo === "fecha" && val) arr[idx].dias = "";
    if (campo === "dias" && val) arr[idx].fecha = "";
    return { ...p, cuotasPago: arr };
  });
  const quitarCuota = (idx) => setF((p) => ({ ...p, cuotasPago: p.cuotasPago.filter((_, i) => i !== idx) }));

  const onCantFacturasChange = (v) => {
    const n = Number(v) || 0;
    set("cantFacturas", v);
    if (n > 1) {
      setF((p) => {
        const prev = p.facturasDesglose || [];
        const arr = Array.from({ length: n }, (_, i) => prev[i] || { montoM1: "", montoM2: "" });
        return { ...p, facturasDesglose: arr };
      });
    } else set("facturasDesglose", []);
  };
  const setDesglose = (idx, campo, val) => setF((p) => {
    const arr = [...(p.facturasDesglose || [])];
    arr[idx] = { ...arr[idx], [campo]: val };
    return { ...p, facturasDesglose: arr };
  });

  const guardar = async () => {
    if (!f.nombre.trim()) { alert("Poné el nombre del trabajo."); return; }
    const datos = { ...f };
    datos.fecha = fechaEventoLed(datos);
    const cant = Number(datos.cantFacturas) || 0;
    if (cant > 1 && datos.facturasDesglose?.length > 0) {
      datos.montoM1 = String(datos.facturasDesglose.reduce((s, d) => s + (Number(d.montoM1) || 0), 0));
      datos.montoM2 = String(datos.facturasDesglose.reduce((s, d) => s + (Number(d.montoM2) || 0), 0));
    } else {
      datos.facturasDesglose = [];
    }
    datos.cuotasPago = (datos.cuotasPago || []).filter((c) => c.label?.trim() || c.dias || c.fecha);
    if (!datos.clienteId && datos.razonSocial?.trim() && onSaveClienteLed && perms.clienteLedCrear) {
      try {
        const nuevo = await onSaveClienteLed({ razonSocial: datos.razonSocial.trim(), cuit: datos.cuit || "" });
        if (nuevo?.id) datos.clienteId = nuevo.id;
      } catch (e) {
        console.error("No se pudo guardar el cliente LED nuevo:", e);
      }
    }
    onSave(datos);
  };

  const cantNum = Number(f.cantFacturas) || 0;
  const usaDesglose = cantNum > 1;

  return (
    <div className="fade max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <IconBtn onClick={onCancel} title="Volver"><ChevronLeft size={18} /></IconBtn>
        <h1 className="text-lg font-semibold">{f.nombre ? "Editar trabajo LED" : "Nuevo trabajo LED"}</h1>
      </div>

      <div className="grid gap-4">
        <Seccion titulo="Datos generales" icon={<Grid3x3 size={15} color={C.gold} />}>
          <Field label="Nombre del trabajo" full>
            <Input value={f.nombre} onChange={(v) => set("nombre", v)} placeholder="Ej: Instalación fachada Cliente X" />
          </Field>
          <Field label="Tipo de instalación">
            <Select value={f.tipoInstalacion} onChange={(v) => set("tipoInstalacion", v)} options={TIPO_INSTALACION_LED} placeholder="Elegir" />
          </Field>
          <Field label="Ubicación">
            <Select value={f.ubicacion} onChange={(v) => set("ubicacion", v)} options={UBICACION_LED} placeholder="Elegir" />
          </Field>
          <Field label="Ancho pantalla (m)">
            <Input type="number" value={f.anchoPantallaM} onChange={(v) => set("anchoPantallaM", v)} placeholder="0" />
          </Field>
          <Field label="Alto pantalla (m)">
            <Input type="number" value={f.altoPantallaM} onChange={(v) => set("altoPantallaM", v)} placeholder="0" />
          </Field>
        </Seccion>

        <Seccion titulo="Partes del trabajo" icon={<Calendar size={15} color={C.amber} />}>
          <Field label="Armado (fechas)" full>
            {(f.armadoFechas || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {f.armadoFechas.map((fe) => (
                  <span key={fe} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                    {fmtFecha(fe)} <button type="button" onClick={() => quitarFechaArmado(fe)} style={{ color: C.dim }}><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input type="date" value={fechaArmadoInput} onChange={(e) => setFechaArmadoInput(e.target.value)}
                className="text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
              <button type="button" onClick={agregarFechaArmado} className="px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}><Plus size={15} /></button>
            </div>
          </Field>
          <Field label="Servicio — inicio">
            <Input type="date" value={f.servicioInicio} onChange={(v) => set("servicioInicio", v)} />
          </Field>
          <Field label="Servicio — fin">
            <Input type="date" value={f.servicioFin} onChange={(v) => set("servicioFin", v)} />
          </Field>
          <Field label="Desarme (fechas)" full>
            {(f.desarmeFechas || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {f.desarmeFechas.map((fe) => (
                  <span key={fe} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                    {fmtFecha(fe)} <button type="button" onClick={() => quitarFechaDesarme(fe)} style={{ color: C.dim }}><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input type="date" value={fechaDesarmeInput} onChange={(e) => setFechaDesarmeInput(e.target.value)}
                className="text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
              <button type="button" onClick={agregarFechaDesarme} className="px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}><Plus size={15} /></button>
            </div>
          </Field>
        </Seccion>

        <Seccion titulo="Integrantes y roles" icon={<Users size={15} color={C.gold} />}>
          <div className="sm:col-span-2 grid gap-2">
            {personas.length === 0 && (
              <p className="text-xs px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                Todavía no hay personal cargado.{" "}
                {onIrAPersonal && (
                  <button type="button" onClick={onIrAPersonal} className="underline" style={{ color: C.gold }}>
                    Cargalo en la sección Personal
                  </button>
                )}
              </p>
            )}
            {personas.length > 0 && (sectores.length > 0 || categorias.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px]" style={{ color: C.dim }}>Filtrar por:</span>
                {sectores.length > 0 && (
                  <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
                    options={[{ value: "", label: "Todos los sectores" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
                )}
                {categorias.length > 0 && (
                  <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
                    options={[{ value: "", label: "Todas las categorías" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
                )}
                <span className="text-[11px]" style={{ color: C.dim }}>({personasFiltradas.length} de {personas.length})</span>
              </div>
            )}
            {(f.integrantes || []).map((integ, idx) => {
              const opcionesPersona = personasFiltradas.some((p) => p.id === integ.personaId)
                ? personasFiltradas
                : [...personasFiltradas, personas.find((p) => p.id === integ.personaId)].filter(Boolean);
              return (
              <div key={idx} className="grid gap-1.5">
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <PersonaCombobox personas={opcionesPersona} value={integ.personaId || ""}
                    onChange={(v) => elegirPersonaIntegrante(idx, v)} />
                  <div className="w-full sm:flex-1 min-w-0">
                    <Input value={integ.rol} onChange={(v) => setIntegranteRol(idx, v)} placeholder="Rol en este trabajo" />
                  </div>
                  <IconBtn onClick={() => quitarIntegrante(idx)} title="Quitar" danger><X size={16} /></IconBtn>
                </div>
                {integ.personaId && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-1">
                    <span className="text-[10px]" style={{ color: C.dim }}>Etapas donde participa:</span>
                    {PARTES_LED.map((tipo) => {
                      const sel = (integ.partes || []).includes(tipo);
                      return (
                        <button key={tipo} type="button" onClick={() => toggleIntegranteParte(idx, tipo)}
                          className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                          style={{ background: sel ? `${C.amber}22` : C.panel, color: sel ? C.amber : C.dim, border: `1px solid ${sel ? C.amber + "60" : C.border}` }}>
                          {tipo}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })}
            <button type="button" onClick={agregarIntegrante} className="self-start text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md mt-1"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
              <Plus size={14} /> Agregar integrante
            </button>
          </div>
        </Seccion>

        <Seccion titulo="Facturación" icon={<DollarSign size={15} color={C.green} />}>
          <Field label="Cliente" full>
            <select value={f.clienteId || "__nuevo"} onChange={(e) => seleccionarClienteLed(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: f.clienteId ? C.text : C.dim, colorScheme: "dark" }}>
              <option value="__nuevo" style={{ background: C.panel2, color: C.dim }}>➕ Otro / nuevo cliente (escribir a mano)</option>
              {clientesLed.map((c) => (
                <option key={c.id} value={c.id} style={{ background: C.panel2, color: C.text }}>{c.razonSocial}{c.cuit ? ` — CUIT ${c.cuit}` : ""}</option>
              ))}
            </select>
          </Field>
          <Field label="Razón social">
            <Input value={f.razonSocial} onChange={(v) => set("razonSocial", v)} placeholder="Razón social" />
          </Field>
          <Field label="CUIT">
            <Input value={f.cuit} onChange={(v) => set("cuit", v)} placeholder="30-12345678-9" />
          </Field>
          <Field label="Distribución" full>
            <div className="grid sm:grid-cols-3 gap-2">
              {DISTRIBUCION_OPCIONES.map((o) => {
                const active = (f.distribucion || "M1") === o.value;
                return (
                  <button type="button" key={o.value} onClick={() => set("distribucion", o.value)}
                    className="text-left rounded-md px-3 py-2 transition-colors"
                    style={{ background: active ? C.gold : C.panel2, color: active ? C.onGold : C.text, border: `1px solid ${active ? C.gold : C.border}` }}>
                    <span className="text-sm font-medium block">{o.label}</span>
                    <span className="text-[11px] block" style={{ color: active ? C.onGold : C.dim }}>{o.help}</span>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Moneda">
            <Select value={f.moneda} onChange={(v) => set("moneda", v)} options={MONEDAS} />
          </Field>
          {f.moneda === "USD" && (
            <Field label="Tipo de cambio USD → ARS">
              <Input type="number" value={f.tipoCambio} onChange={(v) => set("tipoCambio", v)} placeholder="Ej: 1200" />
            </Field>
          )}
          <Field label="Cant. facturas a emitir">
            <Input type="number" value={f.cantFacturas} onChange={onCantFacturasChange} placeholder="1" min="1" />
          </Field>
          {usaDesglose ? (
            <Field label="Montos por factura" full>
              <div className="grid gap-2">
                {(f.facturasDesglose || []).map((d, idx) => (
                  <div key={idx} className="rounded-lg p-2.5" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                    <span className="text-[11px] font-semibold block mb-1.5" style={{ color: C.amber }}>Factura {idx + 1}</span>
                    <div className="grid gap-1.5">
                      {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                        <div className="flex items-center gap-2"><span className="text-[11px] w-20 shrink-0" style={{ color: C.dim }}>M1 (neto)</span><Input type="number" value={d.montoM1} onChange={(v) => setDesglose(idx, "montoM1", v)} placeholder="0" /></div>
                      )}
                      {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                        <div className="flex items-center gap-2"><span className="text-[11px] w-20 shrink-0" style={{ color: C.dim }}>M2 (efect.)</span><Input type="number" value={d.montoM2} onChange={(v) => setDesglose(idx, "montoM2", v)} placeholder="0" /></div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Field>
          ) : (
            <>
              {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                <Field label="Monto M1 (neto)"><Input type="number" value={f.montoM1} onChange={(v) => set("montoM1", v)} placeholder="0" /></Field>
              )}
              {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                <Field label="Monto M2 (efectivo)"><Input type="number" value={f.montoM2} onChange={(v) => set("montoM2", v)} placeholder="0" /></Field>
              )}
            </>
          )}
          <Field label="Medio de pago">
            <Input value={f.medioPago} onChange={(v) => set("medioPago", v)} placeholder="Transferencia, efectivo…" />
          </Field>
          <Field label="Forma de pago">
            <Input value={f.formaPago} onChange={(v) => set("formaPago", v)} placeholder="Contado, 30 días, 2 semanas…" />
          </Field>
          <Field label="Cronograma de pagos / facturación" full>
            <div className="rounded-lg p-2.5" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <div className="grid gap-2">
                {(f.cuotasPago || []).map((c, idx) => (
                  <div key={c.id || idx} className="rounded-md p-2" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Input value={c.label} onChange={(v) => setCuota(idx, "label", v)} placeholder="Ej: Anticipo, Saldo…" />
                      <IconBtn onClick={() => quitarCuota(idx)} title="Quitar" danger><X size={14} /></IconBtn>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div><label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Días desde el evento</label><Input type="number" value={c.dias} onChange={(v) => setCuota(idx, "dias", v)} placeholder="Ej: 0, 30…" /></div>
                      <div><label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>o fecha fija</label><Input type="date" value={c.fecha} onChange={(v) => setCuota(idx, "fecha", v)} /></div>
                    </div>
                    <div className="mt-1.5"><label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Monto (opcional)</label><Input type="number" value={c.monto} onChange={(v) => setCuota(idx, "monto", v)} placeholder="0" /></div>
                  </div>
                ))}
              </div>
              <button type="button" onClick={agregarCuota} className="w-full mt-2 text-xs font-medium px-3 py-1.5 rounded-md flex items-center justify-center gap-1.5" style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.gold }}>
                <Plus size={13} /> Agregar cuota
              </button>
            </div>
          </Field>
        </Seccion>

        <Seccion titulo="Observaciones" icon={<FileText size={15} color={C.dim} />}>
          <Field label="Observaciones" full>
            <textarea value={f.observaciones} onChange={(e) => set("observaciones", e.target.value)} placeholder="Notas, pendientes, detalles del trabajo…"
              rows={3} className="w-full text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
          </Field>
        </Seccion>

        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
          <button onClick={guardar} disabled={guardando} className="text-sm font-medium px-5 py-2 rounded-md flex items-center gap-1.5 disabled:opacity-50" style={{ background: C.gold, color: C.onGold }}>
            <Check size={16} /> {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ====================== LED: DETALLE ====================== */
function DatosLedCard({ ev, onUpdate, perms }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({});
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const startEdit = () => {
    setF({ tipoInstalacion: ev.tipoInstalacion || "", ubicacion: ev.ubicacion || "", anchoPantallaM: ev.anchoPantallaM ?? "", altoPantallaM: ev.altoPantallaM ?? "" });
    setEditando(true);
  };
  const guardar = () => { onUpdate(f); setEditando(false); };

  return (
    <Card titulo="Datos del trabajo" icon={<Grid3x3 size={15} color={C.gold} />}
      action={perms?.eventoLedEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Tipo de instalación</label>
            <Select value={f.tipoInstalacion} onChange={(v) => set("tipoInstalacion", v)} options={TIPO_INSTALACION_LED} placeholder="Elegir" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Ubicación</label>
            <Select value={f.ubicacion} onChange={(v) => set("ubicacion", v)} options={UBICACION_LED} placeholder="Elegir" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Ancho pantalla (m)</label>
            <Input type="number" value={f.anchoPantallaM} onChange={(v) => set("anchoPantallaM", v)} placeholder="0" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Alto pantalla (m)</label>
            <Input type="number" value={f.altoPantallaM} onChange={(v) => set("altoPantallaM", v)} placeholder="0" /></div>
          <EditCardFooter onSave={guardar} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          <Dato k="Tipo de instalación" v={ev.tipoInstalacion || "—"} />
          <Dato k="Ubicación" v={ev.ubicacion || "—"} />
          <Dato k="Tamaño pantalla" v={ev.anchoPantallaM && ev.altoPantallaM ? `${ev.anchoPantallaM} × ${ev.altoPantallaM} m` : "—"} />
        </>
      )}
    </Card>
  );
}

function PartesLedCard({ ev, onUpdate, perms }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({});
  const [fechaArmadoInput, setFechaArmadoInput] = useState("");
  const [fechaDesarmeInput, setFechaDesarmeInput] = useState("");

  const startEdit = () => {
    setF({
      armadoFechas: [...(ev.armadoFechas || [])],
      servicioInicio: ev.servicioInicio || "",
      servicioFin: ev.servicioFin || "",
      desarmeFechas: [...(ev.desarmeFechas || [])],
    });
    setEditando(true);
  };
  const agregarFechaArmado = () => {
    if (!fechaArmadoInput) return;
    setF((p) => ({ ...p, armadoFechas: [...new Set([...(p.armadoFechas || []), fechaArmadoInput])].sort() }));
    setFechaArmadoInput("");
  };
  const quitarFechaArmado = (fecha) => setF((p) => ({ ...p, armadoFechas: p.armadoFechas.filter((x) => x !== fecha) }));
  const agregarFechaDesarme = () => {
    if (!fechaDesarmeInput) return;
    setF((p) => ({ ...p, desarmeFechas: [...new Set([...(p.desarmeFechas || []), fechaDesarmeInput])].sort() }));
    setFechaDesarmeInput("");
  };
  const quitarFechaDesarme = (fecha) => setF((p) => ({ ...p, desarmeFechas: p.desarmeFechas.filter((x) => x !== fecha) }));
  const guardar = () => {
    onUpdate({ ...f, fecha: fechaEventoLed(f) });
    setEditando(false);
  };

  return (
    <Card titulo="Partes del trabajo" icon={<Calendar size={15} color={C.amber} />}
      action={perms?.eventoLedEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <div>
            <label className="text-[11px] block mb-1" style={{ color: C.dim }}>Armado (fechas)</label>
            {(f.armadoFechas || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {f.armadoFechas.map((fe) => (
                  <span key={fe} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                    {fmtFecha(fe)} <button type="button" onClick={() => quitarFechaArmado(fe)} style={{ color: C.dim }}><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input type="date" value={fechaArmadoInput} onChange={(e) => setFechaArmadoInput(e.target.value)}
                className="text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
              <button type="button" onClick={agregarFechaArmado} className="px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}><Plus size={15} /></button>
            </div>
          </div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Servicio — inicio</label>
            <Input type="date" value={f.servicioInicio} onChange={(v) => setF((p) => ({ ...p, servicioInicio: v }))} /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Servicio — fin</label>
            <Input type="date" value={f.servicioFin} onChange={(v) => setF((p) => ({ ...p, servicioFin: v }))} /></div>
          <div>
            <label className="text-[11px] block mb-1" style={{ color: C.dim }}>Desarme (fechas)</label>
            {(f.desarmeFechas || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {f.desarmeFechas.map((fe) => (
                  <span key={fe} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                    {fmtFecha(fe)} <button type="button" onClick={() => quitarFechaDesarme(fe)} style={{ color: C.dim }}><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input type="date" value={fechaDesarmeInput} onChange={(e) => setFechaDesarmeInput(e.target.value)}
                className="text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
              <button type="button" onClick={agregarFechaDesarme} className="px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}><Plus size={15} /></button>
            </div>
          </div>
          <EditCardFooter onSave={guardar} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          <Dato k="Armado" v={(ev.armadoFechas || []).length > 0 ? ev.armadoFechas.map(fmtFecha).join(", ") : "Sin fechas"} />
          <Dato k="Servicio" v={ev.servicioInicio && ev.servicioFin ? `${fmtFecha(ev.servicioInicio)} → ${fmtFecha(ev.servicioFin)}` : "Sin definir"} />
          <Dato k="Desarme" v={(ev.desarmeFechas || []).length > 0 ? ev.desarmeFechas.map(fmtFecha).join(", ") : "Sin fechas"} />
        </>
      )}
    </Card>
  );
}

function EquipoLedCard({ ev, onUpdate, perms, personas = [], categorias = [], sectores = [] }) {
  const [editando, setEditando] = useState(false);
  const [integrantes, setIntegrantes] = useState([]);
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const personasFiltradas = filtrarPersonasPorSectorCat(personas, filtroSectorId, filtroCatId);

  const startEdit = () => {
    setIntegrantes((ev.integrantes || []).map((i) => ({ ...i, partes: i.partes || [] })));
    setEditando(true);
  };
  const agregar = () => setIntegrantes((prev) => [...prev, { personaId: "", nombre: "", rol: "", partes: [] }]);
  const elegirPersona = (idx, personaId) => {
    const persona = personas.find((p) => p.id === personaId);
    setIntegrantes((prev) => prev.map((x, i) => i === idx ? { ...x, personaId, nombre: persona?.nombre || "" } : x));
  };
  const setRol = (idx, rol) => setIntegrantes((prev) => prev.map((x, i) => i === idx ? { ...x, rol } : x));
  const toggleParte = (idx, tipo) => setIntegrantes((prev) => prev.map((x, i) => {
    if (i !== idx) return x;
    const p = x.partes || [];
    return { ...x, partes: p.includes(tipo) ? p.filter((t) => t !== tipo) : [...p, tipo] };
  }));
  const quitar = (idx) => setIntegrantes((prev) => prev.filter((_, i) => i !== idx));
  const guardar = () => { onUpdate({ integrantes }); setEditando(false); };

  return (
    <Card titulo="Equipo" icon={<Users size={15} color={C.gold} />}
      action={perms?.eventoLedEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-3">
          {(sectores.length > 0 || categorias.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px]" style={{ color: C.dim }}>Filtrar por:</span>
              {sectores.length > 0 && (
                <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
                  options={[{ value: "", label: "Todos los sectores" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
              )}
              {categorias.length > 0 && (
                <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
                  options={[{ value: "", label: "Todas las categorías" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
              )}
              <span className="text-[11px]" style={{ color: C.dim }}>({personasFiltradas.length} de {personas.length})</span>
            </div>
          )}
          {integrantes.map((integ, idx) => {
            const opcionesPersona = personasFiltradas.some((p) => p.id === integ.personaId)
              ? personasFiltradas
              : [...personasFiltradas, personas.find((p) => p.id === integ.personaId)].filter(Boolean);
            return (
            <div key={idx} className="grid gap-1.5 pb-2.5" style={{ borderBottom: `1px solid ${C.border}` }}>
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <PersonaCombobox personas={opcionesPersona} value={integ.personaId || ""}
                  onChange={(v) => elegirPersona(idx, v)} />
                <div className="w-full sm:flex-1 min-w-0">
                  <Input value={integ.rol} onChange={(v) => setRol(idx, v)} placeholder="Rol" />
                </div>
                <IconBtn onClick={() => quitar(idx)} title="Quitar" danger><X size={16} /></IconBtn>
              </div>
              {integ.personaId && (
                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                  <span className="text-[10px]" style={{ color: C.dim }}>Etapas donde participa:</span>
                  {PARTES_LED.map((tipo) => {
                    const sel = (integ.partes || []).includes(tipo);
                    return (
                      <button key={tipo} type="button" onClick={() => toggleParte(idx, tipo)}
                        className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                        style={{ background: sel ? `${C.amber}22` : C.panel, color: sel ? C.amber : C.dim, border: `1px solid ${sel ? C.amber + "60" : C.border}` }}>
                        {tipo}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })}
          <button type="button" onClick={agregar} className="self-start text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
            <Plus size={14} /> Agregar integrante
          </button>
          <EditCardFooter onSave={guardar} onCancel={() => setEditando(false)} />
        </div>
      ) : (ev.integrantes || []).length === 0 ? (
        <p className="text-xs" style={{ color: C.dim }}>Sin integrantes cargados.</p>
      ) : (
        <div className="grid gap-1.5">
          {ev.integrantes.map((integ, idx) => (
            <div key={idx} className="text-sm">
              <span className="font-medium">{integ.nombre}</span>
              {integ.rol && <span style={{ color: C.dim }}> — {integ.rol}</span>}
              {(integ.partes || []).length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {integ.partes.map((p) => <Badge key={p} color={C.amber}>{p}</Badge>)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ObservacionesLedCard({ ev, onUpdate, perms }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");

  const startEdit = () => { setTexto(ev.observaciones || ""); setEditando(true); };
  const guardar = () => { onUpdate({ observaciones: texto }); setEditando(false); };

  return (
    <Card titulo="Observaciones" icon={<FileText size={15} color={C.dim} />}
      action={perms?.eventoLedEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Notas, pendientes, detalles del trabajo…"
            rows={3} className="w-full text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
          <EditCardFooter onSave={guardar} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <p className="text-sm" style={{ color: ev.observaciones ? C.text : C.dim }}>{ev.observaciones || "Sin observaciones."}</p>
      )}
    </Card>
  );
}

function DetalleLed({ ev, onBack, onEdit, onDelete, onUpdate, perms = {}, usuario = {}, clientesLed = [], onSaveClienteLed, eventosLed = [], onUpdateEventoLed, personas = [], categorias = [], sectores = [] }) {
  useEffect(() => {
    if (usuario?.id && ev?.id) marcarLeido(ev.id, usuario.id);
  }, [ev?.id, ev?.mensajes?.length, usuario?.id]);

  const permsFact = { ...perms, facturacionEditar: perms.facturacionLedEditar, eventoFacturar: perms.eventoLedFacturar, clienteCrear: perms.clienteLedCrear };

  return (
    <div className="fade">
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <IconBtn onClick={onBack} title="Volver"><ChevronLeft size={18} /></IconBtn>
        <h1 className="text-lg font-semibold flex-1 truncate">{ev.nombre || "Sin nombre"}</h1>
        {perms.eventoLedEditar && (
          <button onClick={onEdit} className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}` }}><Pencil size={14} /> Editar</button>
        )}
        {perms.eventoLedBorrar && (
          <IconBtn onClick={() => { if (confirm("¿Borrar trabajo?")) onDelete(); }} title="Borrar" danger><Trash2 size={16} /></IconBtn>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {ev.tipoInstalacion && <Badge color={C.gold}>{ev.tipoInstalacion}</Badge>}
        {ev.ubicacion && <Badge color={C.cyan}>{ev.ubicacion}</Badge>}
      </div>

      {!ev.confirmado && (
        <div className="rounded-xl p-4 mb-4 flex items-center gap-3 flex-wrap" style={{ background: `${C.amber}10`, border: `1px dashed ${C.amber}50` }}>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold flex items-center gap-1.5" style={{ color: C.amber }}><Pencil size={14} /> Borrador</div>
            <p className="text-xs mt-0.5" style={{ color: C.dim }}>Este trabajo está en modo borrador. Confirmalo cuando esté listo para facturar.</p>
          </div>
          {perms.eventoLedConfirmar && (
            <button onClick={() => onUpdate({ confirmado: true, confirmadoAt: new Date().toISOString() })}
              className="text-sm font-semibold px-4 py-2 rounded-md flex items-center gap-1.5 shrink-0" style={{ background: C.green, color: "#000" }}>
              <Check size={15} /> Confirmar listo para facturar
            </button>
          )}
        </div>
      )}
      {ev.confirmado && !ev.facturado && (
        <div className="rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2 justify-between flex-wrap" style={{ background: `${C.green}12`, border: `1px solid ${C.green}40` }}>
          <div className="flex items-center gap-2 text-sm" style={{ color: C.green }}><CheckCircle size={15} /><span className="font-medium">Confirmado</span><span className="text-xs" style={{ color: C.dim }}>— pendiente de facturación</span></div>
          {perms.eventoLedConfirmar && (
            <button onClick={() => { if (confirm("¿Volver a modo borrador?")) onUpdate({ confirmado: false, confirmadoAt: null }); }}
              className="text-[11px] px-2 py-1 rounded hover:opacity-80" style={{ color: C.dim, border: `1px solid ${C.border}` }}>
              Deshacer confirmación
            </button>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <MensajesEquipo ev={ev} usuario={usuario} onUpdate={onUpdate} />

        <DatosLedCard ev={ev} onUpdate={onUpdate} perms={perms} />

        <FacturacionCard ev={ev} onUpdate={onUpdate} perms={permsFact} clientes={clientesLed} onSaveCliente={onSaveClienteLed} />

        <PagosCard ev={ev} onUpdate={onUpdate} onUpdateEvento={onUpdateEventoLed} perms={permsFact} eventos={eventosLed} />

        <Card titulo="Estado administrativo" icon={<DollarSign size={15} color={C.gold} />}>
          <p className="text-xs mb-1" style={{ color: C.dim }}>
            {perms.eventoLedFacturar ? "Editable solo por administración una vez creado el trabajo." : "Solo administración / contabilidad puede modificar este estado."}
          </p>
          <Toggle checked={ev.facturado} onChange={(v) => onUpdate({ facturado: v, ...(v ? { facturadoAt: new Date().toISOString() } : { facturadoAt: null }) })} label="Facturado" disabled={!perms.eventoLedFacturar} />
          <Toggle checked={ev.comprobantePago} onChange={(v) => onUpdate({ comprobantePago: v, ...(v ? { comprobantePagoAt: new Date().toISOString() } : { comprobantePagoAt: null }) })} label="Comprobante de pago adjunto" disabled={!perms.eventoLedFacturar} />
          <Toggle checked={ev.facturadoTotal} onChange={(v) => onUpdate({ facturadoTotal: v })} label="Facturado total" disabled={!perms.eventoLedFacturar} />
        </Card>

        <PartesLedCard ev={ev} onUpdate={onUpdate} perms={perms} />

        <EquipoLedCard ev={ev} onUpdate={onUpdate} perms={perms} personas={personas} categorias={categorias} sectores={sectores} />

        <ObservacionesLedCard ev={ev} onUpdate={onUpdate} perms={perms} />
      </div>
    </div>
  );
}

/* ====================== CLIENTES ====================== */
function ClientesSection({ clientes, eventos, onSave, onDelete, perms = {}, onVer }) {
  const vacio = { razonSocial: "", cuit: "", telefono: "", email: "", domicilio: "", director: { nombre: "", telefono: "", email: "" }, equipoExterno: [], contactos: [], notas: "", activo: true };
  const [editando, setEditando] = useState(null); // "new" | id | null
  const [f, setF] = useState(vacio);
  const [busqueda, setBusqueda] = useState("");
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setDir = (k, v) => setF((p) => ({ ...p, director: { ...p.director, [k]: v } }));

  const [expandido, setExpandido] = useState(null);

  const eventosPorCliente = useMemo(() => {
    const map = {};
    eventos.forEach((e) => { if (e.clienteId) map[e.clienteId] = (map[e.clienteId] || 0) + 1; });
    return map;
  }, [eventos]);

  // Cuenta corriente por cliente: facturado, cobrado y saldo, separado por moneda.
  const ctaCorriente = useMemo(() => {
    const map = {};
    eventos.forEach((e) => {
      if (!e.clienteId) return;
      if (!map[e.clienteId]) map[e.clienteId] = { eventos: [], ars: { fact: 0, cob: 0, debe: 0, aFavor: 0, sinFacturar: 0 }, usd: { fact: 0, cob: 0, debe: 0, aFavor: 0, sinFacturar: 0 } };
      const g = map[e.clienteId];
      g.eventos.push(e);
      const mon = e.moneda === "USD" ? "usd" : "ars";
      g[mon].fact += totalFacturable(e);
      g[mon].cob += montoCobrado(e);
      if (!e.facturado) g[mon].sinFacturar += totalFacturable(e);
      const s = saldoEvento(e);
      if (s > 0.005) g[mon].debe += s;
      else if (s < -0.005) g[mon].aFavor += -s;
    });
    return map;
  }, [eventos]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) =>
      (c.razonSocial + " " + c.cuit + " " + c.email + " " + (c.director?.nombre || "")).toLowerCase().includes(q));
  }, [clientes, busqueda]);

  const empezarNuevo = () => { setF(vacio); setEditando("new"); };
  const empezarEditar = (c) => { setF({ ...vacio, ...c, director: { ...vacio.director, ...(c.director || {}) }, equipoExterno: c.equipoExterno || [], contactos: c.contactos || [] }); setEditando(c.id); };
  const cancelar = () => { setEditando(null); setF(vacio); };

  const guardar = async () => {
    if (!f.razonSocial.trim()) { alert("Poné la razón social del cliente."); return; }
    setGuardando(true);
    try {
      const payload = editando === "new" ? { ...f } : { ...f, id: editando };
      await onSave(payload);
      cancelar();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar el cliente: " + e.message);
    } finally {
      setGuardando(false);
    }
  };

  const addExterno = () => setF((p) => ({ ...p, equipoExterno: [...(p.equipoExterno || []), { nombre: "", rol: "" }] }));
  const setExterno = (i, k, v) => setF((p) => ({ ...p, equipoExterno: p.equipoExterno.map((x, idx) => idx === i ? { ...x, [k]: v } : x) }));
  const delExterno = (i) => setF((p) => ({ ...p, equipoExterno: p.equipoExterno.filter((_, idx) => idx !== i) }));

  const addContacto = () => setF((p) => ({ ...p, contactos: [...(p.contactos || []), { nombre: "", email: "" }] }));
  const setContacto = (i, k, v) => setF((p) => ({ ...p, contactos: p.contactos.map((x, idx) => idx === i ? { ...x, [k]: v } : x) }));
  const delContacto = (i) => setF((p) => ({ ...p, contactos: p.contactos.filter((_, idx) => idx !== i) }));

  return (
    <div className="fade">
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} color={C.dim} className="absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar cliente, CUIT, email…"
            className="w-full text-sm pl-9 pr-3 py-2 rounded-md"
            style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text }} />
        </div>
        {perms.clienteCrear && !editando && (
          <button onClick={empezarNuevo}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-md"
            style={{ background: C.gold, color: C.onGold }}>
            <Plus size={16} /> Nuevo cliente
          </button>
        )}
      </div>

      {editando && (
        <div className="rounded-xl p-4 mb-4" style={{ background: C.panel, border: `1px solid ${C.gold}55` }}>
          <h3 className="text-sm font-semibold mb-3">{editando === "new" ? "Nuevo cliente" : "Editar cliente"}</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Razón social *"><Input value={f.razonSocial} onChange={(v) => set("razonSocial", v)} placeholder="Razón social" /></Field>
            <Field label="CUIT"><Input value={f.cuit} onChange={(v) => set("cuit", v)} placeholder="30-12345678-9" /></Field>
            <Field label="Teléfono"><Input value={f.telefono} onChange={(v) => set("telefono", v)} placeholder="Teléfono" /></Field>
            <Field label="Email"><Input value={f.email} onChange={(v) => set("email", v)} placeholder="Email" /></Field>
            <Field label="Domicilio" full><Input value={f.domicilio} onChange={(v) => set("domicilio", v)} placeholder="Domicilio fiscal" /></Field>
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Dirección / contacto por defecto</span>
            <div className="grid sm:grid-cols-3 gap-2 mt-2">
              <Input value={f.director.nombre} onChange={(v) => setDir("nombre", v)} placeholder="Nombre" />
              <Input value={f.director.telefono} onChange={(v) => setDir("telefono", v)} placeholder="Teléfono" />
              <Input value={f.director.email} onChange={(v) => setDir("email", v)} placeholder="Email" />
            </div>
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Contactos / emails de reclamo</span>
              <button onClick={addContacto} className="text-[11px] flex items-center gap-1 hover:opacity-80" style={{ color: C.gold }}><Plus size={12} /> Agregar</button>
            </div>
            {(f.contactos || []).length === 0 ? (
              <p className="text-[11px]" style={{ color: C.dim }}>Sin contactos adicionales. Agregá los emails de las personas con quien hablar o reclamar.</p>
            ) : (
              <div className="grid gap-1.5">
                {f.contactos.map((x, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input value={x.nombre} onChange={(v) => setContacto(i, "nombre", v)} placeholder="Nombre / referencia" />
                    <Input type="email" value={x.email} onChange={(v) => setContacto(i, "email", v)} placeholder="email@…" />
                    <IconBtn onClick={() => delContacto(i)} title="Quitar" danger><X size={14} /></IconBtn>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Equipo externo por defecto</span>
              <button onClick={addExterno} className="text-[11px] flex items-center gap-1 hover:opacity-80" style={{ color: C.gold }}><Plus size={12} /> Agregar</button>
            </div>
            {(f.equipoExterno || []).length === 0 ? (
              <p className="text-[11px]" style={{ color: C.dim }}>Sin equipo externo cargado.</p>
            ) : (
              <div className="grid gap-1.5">
                {f.equipoExterno.map((x, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input value={x.nombre} onChange={(v) => setExterno(i, "nombre", v)} placeholder="Nombre" />
                    <Input value={x.rol} onChange={(v) => setExterno(i, "rol", v)} placeholder="Rol" />
                    <IconBtn onClick={() => delExterno(i)} title="Quitar" danger><X size={14} /></IconBtn>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Field label="Notas" full><Input value={f.notas} onChange={(v) => set("notas", v)} placeholder="Notas internas" /></Field>

          <div className="flex gap-2 mt-3">
            <button onClick={guardar} disabled={guardando}
              className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.gold, color: C.onGold }}>
              <Check size={15} /> {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button onClick={cancelar} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
          </div>
        </div>
      )}

      {filtrados.length === 0 ? (
        <div className="rounded-xl text-center py-16 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Building2 size={28} color={C.dim} className="mx-auto mb-3" />
          <p className="text-sm" style={{ color: C.dim }}>{clientes.length === 0 ? "Todavía no cargaste clientes." : "Ningún cliente coincide."}</p>
        </div>
      ) : (
        <div className="grid gap-2">
          {filtrados.map((c) => {
            const cta = ctaCorriente[c.id];
            const abierto = expandido === c.id;
            const saldoARS = cta ? cta.ars.fact - cta.ars.cob : 0;
            const saldoUSD = cta ? cta.usd.fact - cta.usd.cob : 0;
            const saldoChip = (saldo, mon) => {
              if (Math.abs(saldo) < 0.005) return null;
              const debe = saldo > 0;
              const color = debe ? C.amber : C.green;
              return (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: `${color}18`, color, border: `1px solid ${color}55` }}>
                  {debe ? "Debe" : "A favor"} {fmtMoneda(Math.abs(saldo), mon)}
                </span>
              );
            };
            return (
            <div key={c.id} className="rounded-xl" style={{ background: C.panel, border: `1px solid ${abierto ? C.gold + "55" : C.border}` }}>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <button onClick={() => cta && setExpandido(abierto ? null : c.id)} className="min-w-0 flex-1 text-left" style={{ cursor: cta ? "pointer" : "default" }}>
                  <div className="text-sm font-semibold truncate flex items-center gap-1.5" style={{ color: C.text }}>
                    {cta && <ChevronRight size={14} color={C.dim} style={{ transform: abierto ? "rotate(90deg)" : "none", transition: "transform .15s" }} />}
                    {c.razonSocial}
                  </div>
                  <div className="text-[11px] font-mono" style={{ color: C.dim }}>
                    {c.cuit ? `CUIT ${c.cuit}` : "Sin CUIT"}
                    {c.email ? ` · ${c.email}` : ""}
                    {eventosPorCliente[c.id] ? ` · ${eventosPorCliente[c.id]} evento(s)` : ""}
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(() => {
                    const sf = (cta?.ars.sinFacturar || 0) + (cta?.usd.sinFacturar || 0);
                    if (sf < 0.005) return null;
                    const partes = [];
                    if (cta.ars.sinFacturar > 0.005) partes.push(fmtMoneda(cta.ars.sinFacturar, "ARS"));
                    if (cta.usd.sinFacturar > 0.005) partes.push(fmtMoneda(cta.usd.sinFacturar, "USD"));
                    return (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: `${C.rose}18`, color: C.rose, border: `1px solid ${C.rose}55` }}>
                        Sin facturar {partes.join(" + ")}
                      </span>
                    );
                  })()}
                  {saldoChip(saldoARS, "ARS")}
                  {saldoChip(saldoUSD, "USD")}
                  {perms.clienteCrear && <IconBtn onClick={() => empezarEditar(c)} title="Editar"><Pencil size={15} /></IconBtn>}
                  {perms.clienteBorrar && (
                    <IconBtn onClick={() => { if (confirm(`¿Borrar cliente "${c.razonSocial}"?`)) onDelete(c.id); }} title="Borrar" danger><Trash2 size={15} /></IconBtn>
                  )}
                </div>
              </div>

              {abierto && cta && (
                <div className="px-4 pb-3">
                  {/* Resumen cuenta corriente */}
                  <div className="grid sm:grid-cols-2 gap-2 mb-3">
                    {["ars", "usd"].map((mon) => {
                      const g = cta[mon];
                      if (g.fact === 0 && g.cob === 0) return null;
                      const label = mon === "usd" ? "USD" : "ARS";
                      const saldo = g.fact - g.cob;
                      const col = mon === "usd" ? C.cyan : C.gold;
                      return (
                        <div key={mon} className="rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                          <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: col }}>Cuenta corriente {label}</div>
                          <div className="flex items-center justify-between text-xs"><span style={{ color: C.dim }}>Total facturable</span><span className="font-mono" style={{ color: C.text }}>{fmtMoneda(g.fact, label)}</span></div>
                          {g.sinFacturar > 0.005 && (
                            <div className="flex items-center justify-between text-xs"><span style={{ color: C.rose }}>Pendiente de facturación</span><span className="font-mono" style={{ color: C.rose }}>{fmtMoneda(g.sinFacturar, label)}</span></div>
                          )}
                          <div className="flex items-center justify-between text-xs"><span style={{ color: C.dim }}>Cobrado</span><span className="font-mono" style={{ color: C.green }}>{fmtMoneda(g.cob, label)}</span></div>
                          <div className="flex items-center justify-between text-xs mt-1 pt-1" style={{ borderTop: `1px solid ${C.border}` }}>
                            <span className="font-semibold" style={{ color: saldo > 0.005 ? C.amber : C.green }}>{saldo > 0.005 ? "Saldo (debe)" : saldo < -0.005 ? "A favor" : "Saldado"}</span>
                            <span className="font-mono font-bold" style={{ color: saldo > 0.005 ? C.amber : C.green }}>{fmtMoneda(Math.abs(saldo), label)}</span>
                          </div>
                          {g.aFavor > 0.005 && g.debe > 0.005 && (
                            <p className="text-[10px] mt-1.5 leading-snug" style={{ color: C.dim }}>
                              Incluye <span style={{ color: C.green }}>{fmtMoneda(g.aFavor, label)} a favor</span> en un proyecto, imputado a <span style={{ color: C.amber }}>{fmtMoneda(g.debe, label)} pendiente</span> en otro.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {/* Contactos / emails */}
                  {(c.contactos?.length > 0 || c.email) && (
                    <div className="rounded-lg p-3 mb-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                      <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: C.dim }}>Contactos</div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.email && (
                          <a href={`mailto:${c.email}`} className="text-[11px] px-2 py-1 rounded-md hover:opacity-80" style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.gold }}>
                            {c.email}
                          </a>
                        )}
                        {(c.contactos || []).filter((x) => x.email).map((x, i) => (
                          <a key={i} href={`mailto:${x.email}`} className="text-[11px] px-2 py-1 rounded-md hover:opacity-80" style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.gold }}>
                            {x.nombre ? `${x.nombre}: ` : ""}{x.email}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Eventos del cliente */}
                  <div className="grid gap-1.5">
                    {cta.eventos.slice().sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "")).map((e) => {
                      const saldoEv = saldoEvento(e);
                      let etiqueta, col;
                      if (saldoEv > 0.005) { etiqueta = `Debe ${fmtMoneda(saldoEv, e.moneda)}`; col = montoCobrado(e) > 0 ? C.amber : C.rose; }
                      else if (saldoEv < -0.005) { etiqueta = `A favor ${fmtMoneda(-saldoEv, e.moneda)}`; col = C.cyan; }
                      else { etiqueta = "Saldado"; col = C.green; }
                      return (
                        <button key={e.id} onClick={() => onVer(e.id)}
                          className="w-full text-left rounded-lg px-3 py-2 flex items-center justify-between gap-2 hover:opacity-80"
                          style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate" style={{ color: C.text }}>{e.nombre}</div>
                            <div className="text-[10px] font-mono" style={{ color: C.dim }}>{fmtFecha(e.fecha)} · Cobrado {fmtMoneda(montoCobrado(e), e.moneda)} de {fmtMoneda(totalFacturable(e), e.moneda)}</div>
                          </div>
                          <span className="text-[11px] font-mono shrink-0" style={{ color: col }}>
                            {etiqueta}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Home({ eventos, onVer }) {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [scope, setScope] = useState("mes");

  // Max month that has any event (to cap the "next" button)
  const maxEvento = useMemo(() => {
    const fechas = eventos.map((e) => e.fecha).filter(Boolean);
    if (!fechas.length) return { mes: hoy.getMonth(), anio: hoy.getFullYear() };
    const max = fechas.sort().at(-1);
    const [ay, am] = max.split("-").map(Number);
    return { mes: am - 1, anio: ay };
  }, [eventos]);

  const esTope = anio > maxEvento.anio || (anio === maxEvento.anio && mes >= maxEvento.mes);

  const navMes = (dir) => {
    if (dir > 0 && esTope) return;
    let m = mes + dir, a = anio;
    if (m < 0) { m = 11; a--; }
    if (m > 11) { m = 0; a++; }
    setMes(m); setAnio(a);
  };

  const go = (dir) => {
    if (dir > 0 && esTope) return;
    navMes(dir);
  };

  const prefixMes = `${anio}-${String(mes + 1).padStart(2, "0")}`;

  const eventosMes = useMemo(
    () => eventos.filter((e) => e.fecha?.startsWith(prefixMes)),
    [eventos, prefixMes]
  );

  const estStats = ESTUDIOS.map((s) => ({
    estudio: s,
    count: eventosMes.filter((e) => normEstudio(e.estudio).includes(s)).length,
    color: EST_COLORS[s],
  }));

  const categoriaStats = useMemo(() => {
    const map = {};
    eventosMes.forEach((e) => { if (e.categoria) map[e.categoria] = (map[e.categoria] || 0) + 1; });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [eventosMes]);

  const finStats = useMemo(() => {
    const evsARS = eventosMes.filter((e) => e.moneda !== "USD");
    const evsUSD = eventosMes.filter((e) => e.moneda === "USD");

    const totalARS = evsARS.reduce((s, e) => s + totalFacturable(e), 0);
    const totalUSD = evsUSD.reduce((s, e) => s + totalFacturable(e), 0);

    const facturadoARS = evsARS.filter((e) => e.facturado).reduce((s, e) => s + totalFacturable(e), 0);
    const facturadoUSD = evsUSD.filter((e) => e.facturado).reduce((s, e) => s + totalFacturable(e), 0);

    const pendienteARS = evsARS.filter((e) => !e.facturado).reduce((s, e) => s + totalFacturable(e), 0);
    const pendienteUSD = evsUSD.filter((e) => !e.facturado).reduce((s, e) => s + totalFacturable(e), 0);

    const m1Mes = eventosMes.reduce((s, e) => s + montoM1(e) * 1.21, 0);
    const m2Mes = eventosMes.reduce((s, e) => s + montoM2(e), 0);
    const tieneUSD = evsUSD.length > 0;

    // Equivalente total en ARS usando tipo de cambio de cada evento
    const totalEquivARS = totalARS + evsUSD.reduce((s, e) => {
      const tc = tipoCambio(e);
      return s + totalFacturable(e) * (tc || 0);
    }, 0);

    return { totalARS, totalUSD, facturadoARS, facturadoUSD, pendienteARS, pendienteUSD, m1Mes, m2Mes, tieneUSD, totalEquivARS };
  }, [eventosMes]);

  // Cobrado en el mes: suma de pagos cuya fecha cae en el mes (por fecha de cobro,
  // no de evento), separado por la moneda del evento.
  const cobradoMes = useMemo(() => {
    let ars = 0, usd = 0;
    eventos.forEach((e) => {
      const mon = e.moneda || "ARS";
      (Array.isArray(e.pagos) ? e.pagos : []).forEach((p) => {
        if ((p.fecha || "").startsWith(prefixMes)) {
          if (mon === "USD") usd += Number(p.monto) || 0;
          else ars += Number(p.monto) || 0;
        }
      });
    });
    return { ars, usd };
  }, [eventos, prefixMes]);

  const teamStats = useMemo(() => {
    const evs = scope === "mes" ? eventosMes : eventos;
    const map = new Map();
    evs.forEach((ev) => {
      (ev.integrantes || []).forEach((i) => {
        if (!i.nombre) return;
        const key = i.personaId || i.nombre;
        if (!map.has(key)) map.set(key, { nombre: i.nombre, count: 0, roles: {} });
        const s = map.get(key);
        s.count++;
        if (i.rol) s.roles[i.rol] = (s.roles[i.rol] || 0) + 1;
      });
    });
    return [...map.values()]
      .sort((a, b) => b.count - a.count)
      .map((s) => {
        const sorted = Object.entries(s.roles).sort((a, b) => b[1] - a[1]);
        return { ...s, rolPrincipal: sorted[0]?.[0] || "—", secundarios: sorted.slice(1).map((r) => r[0]) };
      });
  }, [scope, eventosMes, eventos]);

  const maxTeam = teamStats[0]?.count || 1;

  const rankColors = ["#D4AF37", "#A8A8A8", "#cd7f32"];

  return (
    <div className="fade">
      {/* Header + month nav */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Resumen</h1>
          <p className="text-xs mt-0.5" style={{ color: C.dim }}>Vista general de proyectos e integrantes</p>
        </div>
        <div
          className="ml-auto flex items-center gap-1 rounded-xl px-3 py-1.5"
          style={{ background: C.panel, border: `1px solid ${C.border}` }}
        >
          <button
            onClick={() => go(-1)}
            className="p-1 rounded transition-colors"
            style={{ color: C.dim }}
            onMouseEnter={(e) => e.currentTarget.style.color = C.text}
            onMouseLeave={(e) => e.currentTarget.style.color = C.dim}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="font-semibold text-sm w-40 text-center select-none">
            {MESES_ES[mes]} {anio}
          </span>
          <button
            onClick={() => go(1)}
            className="p-1 rounded transition-colors"
            style={{ color: esTope ? C.border : C.dim, cursor: esTope ? "default" : "pointer" }}
            onMouseEnter={(e) => { if (!esTope) e.currentTarget.style.color = C.text; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = esTope ? C.border : C.dim; }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Calendario */}
      <CalendarioMes anio={anio} mes={mes} eventos={eventos} onVer={onVer} />

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <StatCard
          label="Proyectos en el mes"
          value={eventosMes.length}
          color={C.gold}
          icon={<Film size={15} />}
          fullRow
        />
        {estStats.map((s) => (
          <StatCard
            key={s.estudio}
            label={`Estudio ${s.estudio}`}
            value={s.count}
            color={s.color}
            icon={<Building2 size={15} />}
          />
        ))}
      </div>

      {/* Estadísticas financieras */}
      {(
        <div className="rounded-xl p-4 mb-6" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <div className="flex items-center gap-2 mb-4">
            <DollarSign size={15} color={C.green} />
            <h2 className="text-sm font-semibold">Facturación — {MESES_ES[mes]} {anio}</h2>
          </div>
          {/* Totales en ARS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
            {[
              { label: "Total ARS", val: finStats.totalARS, color: C.gold },
              { label: "Facturado ARS", val: finStats.facturadoARS, color: C.amber },
              { label: "Sin facturar ARS", val: finStats.pendienteARS, color: C.gold, bold: true },
            ].map(({ label, val, color, bold }) => (
              <div key={label} className="rounded-xl p-3 flex flex-col gap-1"
                style={{ background: C.panel2, border: `1px solid ${bold ? color + "60" : C.border}` }}>
                <span className={`text-[10px] font-semibold uppercase tracking-wide ${bold ? "font-extrabold" : ""}`} style={{ color }}>{label}</span>
                <span className={`font-mono text-sm ${bold ? "font-extrabold text-base" : "font-bold"}`} style={{ color }}>
                  {fmtMoneda(val, "ARS")}
                </span>
              </div>
            ))}
          </div>
          {/* Totales en USD */}
          {finStats.tieneUSD && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
              {[
                { label: "Total USD", val: finStats.totalUSD, color: C.cyan },
                { label: "Facturado USD", val: finStats.facturadoUSD, color: C.cyanMid },
                { label: "Sin facturar USD", val: finStats.pendienteUSD, color: C.cyan, bold: true },
              ].map(({ label, val, color, bold }) => (
                <div key={label} className="rounded-xl p-3 flex flex-col gap-1"
                  style={{ background: C.panel2, border: `1px solid ${bold ? color + "60" : C.border}` }}>
                  <span className={`text-[10px] font-semibold uppercase tracking-wide ${bold ? "font-extrabold" : ""}`} style={{ color }}>{label}</span>
                  <span className={`font-mono text-sm ${bold ? "font-extrabold text-base" : "font-bold"}`} style={{ color }}>
                    {fmtMoneda(val, "USD")}
                  </span>
                </div>
              ))}
            </div>
          )}
          {/* Cobrado en el mes (por fecha de pago) */}
          {(cobradoMes.ars > 0 || cobradoMes.usd > 0) && (
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="rounded-xl p-3 flex flex-col gap-1" style={{ background: C.panel2, border: `1px solid ${C.green}55` }}>
                <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.green }}>Cobrado en el mes (ARS)</span>
                <span className="font-mono font-extrabold text-base" style={{ color: C.green }}>{fmtMoneda(cobradoMes.ars, "ARS")}</span>
              </div>
              {cobradoMes.usd > 0 && (
                <div className="rounded-xl p-3 flex flex-col gap-1" style={{ background: C.panel2, border: `1px solid ${C.cyan}55` }}>
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.cyan }}>Cobrado en el mes (USD)</span>
                  <span className="font-mono font-extrabold text-base" style={{ color: C.cyan }}>{fmtMoneda(cobradoMes.usd, "USD")}</span>
                </div>
              )}
            </div>
          )}
          <div className="mb-5" />
          <BarChart6Meses eventos={eventos} mesActual={mes} anioActual={anio} onMesClick={(m, a) => { setMes(m); setAnio(a); }} />
        </div>
      )}

      {/* Categorías del mes */}
      {categoriaStats.length > 0 && (
        <div className="rounded-xl p-4 mb-6" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <div className="flex items-center gap-2 mb-3">
            <Film size={15} color={C.amber} />
            <h2 className="text-sm font-semibold">Categorías</h2>
            <span className="text-xs" style={{ color: C.dim }}>— {MESES_ES[mes]} {anio}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {categoriaStats.map(([cat, count]) => {
              const pct = eventosMes.length > 0 ? (count / eventosMes.length) * 100 : 0;
              return (
                <div
                  key={cat}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg"
                  style={{ background: C.panel2, border: `1px solid ${C.border}` }}
                >
                  <span className="text-sm">{cat}</span>
                  <span className="font-mono font-bold text-sm" style={{ color: C.amber }}>{count}</span>
                  <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ background: C.border }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: C.amber,
                        transition: "width 0.5s ease",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Integrantes */}
      <div className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Users size={15} color={C.gold} />
          <h2 className="text-sm font-semibold">Integrantes</h2>
          {/* Toggle scope */}
          <div
            className="ml-auto flex items-center gap-0.5 p-0.5 rounded-lg"
            style={{ background: C.panel2, border: `1px solid ${C.border}` }}
          >
            {[
              { value: "mes", label: MESES_ES[mes] },
              { value: "todo", label: "Todo el tiempo" },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => setScope(opt.value)}
                className="text-xs font-medium px-3 py-1.5 rounded-md transition-all"
                style={{
                  background: scope === opt.value ? C.panel : "transparent",
                  color: scope === opt.value ? C.text : C.dim,
                  border: scope === opt.value ? `1px solid ${C.border}` : "1px solid transparent",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {teamStats.length === 0 ? (
          <div className="text-center py-12" style={{ color: C.dim }}>
            <Users size={28} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">
              {scope === "mes"
                ? `Sin proyectos con integrantes en ${MESES_ES[mes]} ${anio}.`
                : "Sin datos de integrantes."}
            </p>
          </div>
        ) : (
          <div className="grid gap-2">
            {teamStats.map((persona, idx) => (
              <div
                key={persona.nombre}
                className="flex items-center gap-3 rounded-xl p-3 transition-colors"
                style={{
                  background: C.panel2,
                  border: `1px solid ${idx === 0 ? `${C.gold}40` : C.border}`,
                  boxShadow: idx === 0 ? `0 0 16px ${C.gold}10` : "none",
                }}
              >
                {/* Rank */}
                <span
                  className="font-mono text-lg w-7 text-center shrink-0 select-none"
                  style={{ color: rankColors[idx] || C.border }}
                >
                  {idx < 3 ? ["❶","❷","❸"][idx] : idx + 1}
                </span>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm">{persona.nombre}</span>
                    {persona.rolPrincipal !== "—" && (
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                        style={{
                          background: `${C.gold}18`,
                          color: C.gold,
                          border: `1px solid ${C.gold}35`,
                        }}
                      >
                        {persona.rolPrincipal}
                      </span>
                    )}
                    {persona.secundarios.slice(0, 3).map((r) => (
                      <span
                        key={r}
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{ background: C.panel, color: C.dim, border: `1px solid ${C.border}` }}
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                  {/* Progress bar */}
                  <div
                    className="mt-2 rounded-full overflow-hidden"
                    style={{ height: 3, background: `${C.border}80` }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(persona.count / maxTeam) * 100}%`,
                        background: idx === 0 ? C.gold : idx === 1 ? "#A8A8A8" : idx === 2 ? "#cd7f32" : `${C.gold}45`,
                        transition: "width 0.7s cubic-bezier(0.34,1.56,0.64,1)",
                      }}
                    />
                  </div>
                </div>

                {/* Count */}
                <div className="text-right shrink-0">
                  <div
                    className="text-2xl font-bold font-mono leading-none"
                    style={{ color: idx === 0 ? C.gold : C.text }}
                  >
                    <AnimNum value={persona.count} />
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: C.dim }}>
                    {persona.count === 1 ? "proyecto" : "proyectos"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* Formulario de alta/edición de una persona — se usa tanto para "nueva persona" (arriba
   de la lista) como inline, desplegado sobre la tarjeta de la persona que se edita. */
function PersonaEditForm({ f, setF, categorias, sectores, nuevoRol, setNuevoRol, agregarRol, agregarCategoria, quitarCategoria, onGuardar, onCancelar }) {
  return (
    <div className="rounded-xl p-4 grid sm:grid-cols-2 gap-3.5" style={{ background: C.panel, border: `1px solid ${C.gold}50` }}>
      <Field label="Nombre" full>
        <Input value={f.nombre} onChange={(v) => setF({ ...f, nombre: v })}
          onKeyDown={(e) => { if (e.key === "Enter") onGuardar(); }}
          placeholder="Nombre y apellido" />
      </Field>
      <Field label="Sector">
        <select value={f.sectorId} onChange={(e) => setF({ ...f, sectorId: e.target.value })}
          className="w-full text-sm px-3 py-2 rounded-md"
          style={{ background: C.panel2, border: `1px solid ${C.border}`, color: f.sectorId ? C.text : C.dim, colorScheme: "dark" }}>
          <option value="" style={{ background: C.panel2, color: C.dim }}>Sin sector</option>
          {sectores.map((s) => (
            <option key={s.id} value={s.id} style={{ background: C.panel2, color: C.text }}>{s.nombre}</option>
          ))}
        </select>
      </Field>
      <Field label="Categorías">
        <div>
          {f.categoriaIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {f.categoriaIds.map((cid) => {
                const cat = categorias.find((c) => c.id === cid);
                return cat ? (
                  <span key={cid} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full"
                    style={{ background: C.panel2, border: `1px solid ${C.gold}50`, color: C.text }}>
                    {cat.nombre}
                    <button type="button" onClick={() => quitarCategoria(cid)} style={{ color: C.dim }}><X size={11} /></button>
                  </span>
                ) : null;
              })}
            </div>
          )}
          <select value="" onChange={(e) => agregarCategoria(e.target.value)}
            className="w-full text-sm px-3 py-2 rounded-md"
            style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim, colorScheme: "dark" }}>
            <option value="">Agregar categoría…</option>
            {categorias.filter((c) => !f.categoriaIds.includes(c.id)).map((c) => (
              <option key={c.id} value={c.id} style={{ background: C.panel2, color: C.text }}>{c.nombre}</option>
            ))}
          </select>
        </div>
      </Field>
      <Field label="Roles" full>
        <div>
          {f.roles.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {f.roles.map((r) => (
                <span key={r} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full"
                  style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }}>
                  {r}
                  <button type="button" onClick={() => setF((prev) => ({ ...prev, roles: prev.roles.filter((x) => x !== r) }))}
                    style={{ color: C.dim }}><X size={11} /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              value={nuevoRol}
              onChange={(e) => setNuevoRol(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarRol(); } }}
              placeholder="Agregar rol (ej: DF, gaffer…) — Enter para agregar"
              className="flex-1 text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}
            />
            <button type="button" onClick={agregarRol}
              className="px-3 py-2 rounded-md flex items-center"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
              <Plus size={15} />
            </button>
          </div>
        </div>
      </Field>
      <div className="sm:col-span-2 flex gap-2 justify-end">
        <button onClick={onCancelar} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
        <button onClick={onGuardar} className="text-sm font-medium px-5 py-2 rounded-md flex items-center gap-1.5" style={{ background: C.gold, color: C.onGold }}>
          <Check size={16} /> Guardar
        </button>
      </div>
    </div>
  );
}

/* Unificar fichas duplicadas de una misma persona (vista previa + confirmación). */
function UnificarDuplicadosModal({ grupos, sectores, onClose, onUnificar }) {
  const [estado, setEstado] = useState(() => grupos.map((g) => {
    const keep = fichaPrincipal(g.miembros);
    return { keepId: keep.id, unir: Object.fromEntries(g.miembros.filter((m) => m.id !== keep.id).map((m) => [m.id, g.claro])) };
  }));
  const [trabajando, setTrabajando] = useState(false);
  const nombreSector = (id) => sectores.find((s) => s.id === id)?.nombre || "sin sector";
  const setKeep = (gi, keepId) => setEstado((prev) => prev.map((e, i) => i !== gi ? e : {
    keepId, unir: Object.fromEntries(grupos[gi].miembros.filter((m) => m.id !== keepId).map((m) => [m.id, e.unir[m.id] ?? grupos[gi].claro])),
  }));
  const toggle = (gi, id) => setEstado((prev) => prev.map((e, i) => i !== gi ? e : { ...e, unir: { ...e.unir, [id]: !e.unir[id] } }));

  const unificaciones = grupos.map((g, gi) => {
    const e = estado[gi];
    const keep = g.miembros.find((m) => m.id === e.keepId);
    const otras = g.miembros.filter((m) => m.id !== e.keepId && e.unir[m.id]);
    return otras.length ? { keep: combinarFichas(keep, otras), dropIds: otras.map((o) => o.id) } : null;
  }).filter(Boolean);
  const totalBorrar = unificaciones.reduce((s, u) => s + u.dropIds.length, 0);

  const confirmar = async () => {
    if (!unificaciones.length) return;
    setTrabajando(true);
    await onUnificar(unificaciones);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "#000000b0" }}>
      <div className="rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="p-4 flex items-start gap-3" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="flex-1">
            <h3 className="text-sm font-semibold">Unificar personas duplicadas</h3>
            <p className="text-xs mt-0.5" style={{ color: C.dim }}>
              Queda la ficha con el nombre completo; sus eventos, asistencias y vacaciones se pasan a esa antes de borrar las otras.
              Las marcadas "revisar" podrían ser personas distintas: tildalas solo si son la misma.
            </p>
          </div>
          <IconBtn onClick={onClose} title="Cerrar"><X size={16} /></IconBtn>
        </div>
        <div className="overflow-y-auto p-4 grid gap-2">
          {grupos.map((g, gi) => (
            <div key={gi} className="rounded-lg p-3 grid gap-1.5" style={{ background: C.panel2, border: `1px solid ${g.claro ? C.border : C.amber + "60"}` }}>
              {!g.claro && <div className="text-[11px] font-semibold" style={{ color: C.amber }}>Revisar: no está claro que sean todos la misma persona</div>}
              {g.miembros.map((m) => {
                const esKeep = estado[gi].keepId === m.id;
                return (
                  <div key={m.id} className="flex items-center gap-2 text-sm">
                    <input type="radio" checked={esKeep} onChange={() => setKeep(gi, m.id)} title="Esta ficha queda" />
                    <span className="flex-1 min-w-0 truncate" style={{ color: esKeep ? C.text : C.dim, fontWeight: esKeep ? 600 : 400 }}>
                      {m.nombre} <span className="text-[11px] font-normal" style={{ color: C.dim }}>· {nombreSector(m.sectorId)}</span>
                    </span>
                    {esKeep ? (
                      <Badge color={C.green}>Queda</Badge>
                    ) : (
                      <label className="flex items-center gap-1 text-xs cursor-pointer" style={{ color: estado[gi].unir[m.id] ? C.rose : C.dim }}>
                        <input type="checkbox" checked={!!estado[gi].unir[m.id]} onChange={() => toggle(gi, m.id)} />
                        {estado[gi].unir[m.id] ? "Se une y se borra" : "No tocar"}
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="p-4 flex flex-wrap items-center gap-3" style={{ borderTop: `1px solid ${C.border}` }}>
          <span className="text-xs flex-1" style={{ color: C.dim }}>{totalBorrar} fichas duplicadas se van a unir en {unificaciones.length} personas.</span>
          <button type="button" onClick={onClose} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
          <button type="button" onClick={confirmar} disabled={trabajando || !unificaciones.length}
            className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5"
            style={{ background: C.gold, color: C.onGold, opacity: trabajando || !unificaciones.length ? 0.5 : 1 }}>
            <Check size={14} /> {trabajando ? "Unificando…" : "Unificar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ====================== PERSONAL ====================== */
function Personal({ personas, categorias, sectores = [], onSave, onDelete, onSaveCategoria, onDeleteCategoria, onSaveSector, onDeleteSector, onUnificar, perms = {}, eventos = [] }) {
  const [unificando, setUnificando] = useState(false);
  const duplicados = useMemo(() => gruposDuplicados(personas), [personas]);
  // El aviso solo cuenta los duplicados claros: los dudosos (ej. personas distintas con
  // nombres parecidos) se ven en el modal pero no insisten si se decidió dejarlos.
  const duplicadosClaros = duplicados.filter((g) => g.claro).length;
  const vacio = { nombre: "", roles: [], categoriaIds: [], sectorId: "", activo: true };
  const [editando, setEditando] = useState(null);
  const [f, setF] = useState(vacio);
  const [nuevoRol, setNuevoRol] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [catAbierto, setCatAbierto] = useState(false);
  const [sectorAbierto, setSectorAbierto] = useState(false);
  const [tabPersonal, setTabPersonal] = useState("lista");

  const parseRoles = (p) => p.rolHabitual ? p.rolHabitual.split(",").map((r) => r.trim()).filter(Boolean) : [];
  const parseCategorias = (p) => p.categoriaId ? p.categoriaId.split(",").map((s) => s.trim()).filter(Boolean) : [];

  const empezarNuevo = () => { setF(vacio); setNuevoRol(""); setEditando("new"); };
  const empezarEditar = (p) => { setF({ ...vacio, ...p, roles: parseRoles(p), categoriaIds: parseCategorias(p) }); setNuevoRol(""); setEditando(p.id); };
  const cancelar = () => { setEditando(null); setF(vacio); setNuevoRol(""); };
  const guardar = async () => {
    if (!f.nombre.trim()) { alert("Poné el nombre de la persona."); return; }
    await onSave({ ...f, nombre: f.nombre.trim().toUpperCase(), rolHabitual: f.roles.join(", "), categoriaId: f.categoriaIds.join(",") });
    cancelar();
  };
  const agregarRol = () => {
    const r = nuevoRol.trim();
    if (!r || f.roles.includes(r)) return;
    setF((prev) => ({ ...prev, roles: [...prev.roles, r] }));
    setNuevoRol("");
  };
  const agregarCategoria = (cid) => {
    if (!cid || f.categoriaIds.includes(cid)) return;
    setF((prev) => ({ ...prev, categoriaIds: [...prev.categoriaIds, cid] }));
  };
  const quitarCategoria = (cid) => setF((prev) => ({ ...prev, categoriaIds: prev.categoriaIds.filter((x) => x !== cid) }));

  const nombreCategoria = (id) => categorias.find((c) => c.id === id)?.nombre || "";
  const nombreSector = (id) => sectores.find((s) => s.id === id)?.nombre || "";

  const filtradas = useMemo(() => {
    let out = personas;
    if (filtroSectorId) {
      out = filtroSectorId === "__sin"
        ? out.filter((p) => !p.sectorId)
        : out.filter((p) => p.sectorId === filtroSectorId);
    }
    if (filtroCatId) {
      out = filtroCatId === "__sin"
        ? out.filter((p) => !p.categoriaId || p.categoriaId === "")
        : out.filter((p) => parseCategorias(p).includes(filtroCatId));
    }
    return out;
  }, [personas, filtroCatId, filtroSectorId]);

  const grupos = useMemo(() => {
    const map = new Map();
    categorias.forEach((c) => map.set(c.id, { categoria: c, items: [] }));
    map.set("__sin", { categoria: { id: "__sin", nombre: "Sin categoría" }, items: [] });
    filtradas.forEach((p) => {
      const cats = parseCategorias(p);
      if (cats.length === 0) {
        map.get("__sin").items.push(p);
      } else {
        cats.forEach((cid) => {
          if (map.has(cid)) map.get(cid).items.push(p);
          else map.get("__sin").items.push(p);
        });
      }
    });
    return [...map.values()].filter((g) => g.items.length > 0);
  }, [filtradas, categorias]);

  return (
    <div className="fade max-w-3xl mx-auto">
      {/* Header fijo: título + tabs siempre en el mismo lugar */}
      <div className="flex items-center gap-3 mb-3">
        <h1 className="text-lg font-semibold flex-1">Personal</h1>
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
          {[{ v: "lista", l: "Listado" }, { v: "disponibilidad", l: "Disponibilidad" }].map(({ v, l }) => (
            <button key={v} onClick={() => { setTabPersonal(v); setEditando(null); }}
              className="text-xs font-medium px-3 py-1.5 rounded-md transition-all"
              style={{ background: tabPersonal === v ? C.panel : "transparent", color: tabPersonal === v ? C.text : C.dim, border: tabPersonal === v ? `1px solid ${C.border}` : "1px solid transparent" }}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {/* Botones de acción — solo en lista, en fila separada para no mover los tabs */}
      {tabPersonal === "lista" && editando === null && (perms.categoriaAgregar || perms.personalAgregar) && (
        <div className="flex gap-2 justify-end mb-4">
          {perms.categoriaAgregar && (
            <button onClick={() => setSectorAbierto(true)} className="text-sm font-medium px-3 py-1.5 rounded-md flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold }}>
              <Plus size={15} /> Agregar sector
            </button>
          )}
          {perms.categoriaAgregar && (
            <button onClick={() => setCatAbierto(true)} className="text-sm font-medium px-3 py-1.5 rounded-md flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold }}>
              <Plus size={15} /> Agregar categoría
            </button>
          )}
          {perms.personalAgregar && (
            <button onClick={empezarNuevo} className="text-sm font-medium px-3 py-1.5 rounded-md flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold }}>
              <Plus size={15} /> Agregar persona
            </button>
          )}
        </div>
      )}
      {tabPersonal === "lista" && perms.personalBorrar && onUnificar && duplicadosClaros > 0 && (
        <div className="mb-4 text-xs px-3 py-2 rounded-lg flex items-center gap-2" style={{ background: `${C.amber}14`, border: `1px solid ${C.amber}50`, color: C.amber }}>
          <AlertTriangle size={14} className="shrink-0" />
          <span className="flex-1">Hay {duplicadosClaros} {duplicadosClaros === 1 ? "persona cargada" : "personas cargadas"} más de una vez (mismo nombre, o uno más corto).</span>
          <button onClick={() => setUnificando(true)} className="text-xs font-medium px-3 py-1 rounded-md" style={{ background: C.amber, color: C.onGold }}>
            Revisar y unificar
          </button>
        </div>
      )}
      {unificando && (
        <UnificarDuplicadosModal grupos={duplicados} sectores={sectores}
          onClose={() => setUnificando(false)} onUnificar={onUnificar} />
      )}
      {tabPersonal === "lista" && editando === null && !(perms.categoriaAgregar || perms.personalAgregar) && (
        <div className="mb-4" />
      )}

      {tabPersonal === "disponibilidad" && (
        <DisponibilidadPersonal personas={personas} eventos={eventos} />
      )}

      {tabPersonal === "lista" && (<>
      <SectoresPersonal
        sectores={sectores}
        personas={personas}
        onSave={onSaveSector}
        onDelete={onDeleteSector}
        abierto={sectorAbierto}
        setAbierto={setSectorAbierto}
        perms={perms}
      />
      <CategoriasPersonal
        categorias={categorias}
        personas={personas}
        onSave={onSaveCategoria}
        onDelete={onDeleteCategoria}
        abierto={catAbierto}
        setAbierto={setCatAbierto}
        perms={perms}
      />

      {editando === "new" && (
        <div className="mb-4">
          <PersonaEditForm f={f} setF={setF} categorias={categorias} sectores={sectores}
            nuevoRol={nuevoRol} setNuevoRol={setNuevoRol} agregarRol={agregarRol}
            agregarCategoria={agregarCategoria} quitarCategoria={quitarCategoria}
            onGuardar={guardar} onCancelar={cancelar} />
        </div>
      )}

      {personas.length > 0 && sectores.length > 0 && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs shrink-0" style={{ color: C.dim }}>Sector:</span>
          <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
            options={[{ value: "", label: "Todos" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
        </div>
      )}

      {personas.length > 0 && (
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs shrink-0" style={{ color: C.dim }}>Categoría:</span>
          <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
            options={[{ value: "", label: "Todas" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
        </div>
      )}

      {personas.length === 0 ? (
        <div className="rounded-xl text-center py-16 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Users size={28} color={C.dim} className="mx-auto mb-3" />
          <p className="text-sm" style={{ color: C.dim }}>Todavía no cargaste personal.</p>
        </div>
      ) : grupos.length === 0 ? (
        <div className="rounded-xl text-center py-10 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <p className="text-sm" style={{ color: C.dim }}>Ninguna persona en esta categoría.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {grupos.map((g) => (
            <div key={g.categoria.id}>
              <div className="flex items-center gap-2 mb-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide" style={{ color: C.gold }}>
                  {g.categoria.nombre}
                </h2>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: C.panel2, color: C.dim }}>
                  {g.items.length}
                </span>
              </div>
              <div className="grid gap-2">
                {g.items.map((p) => (
                  editando === p.id ? (
                    <PersonaEditForm key={p.id} f={f} setF={setF} categorias={categorias} sectores={sectores}
                      nuevoRol={nuevoRol} setNuevoRol={setNuevoRol} agregarRol={agregarRol}
                      agregarCategoria={agregarCategoria} quitarCategoria={quitarCategoria}
                      onGuardar={guardar} onCancelar={cancelar} />
                  ) : (
                  <div key={p.id} className="rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-2" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{p.nombre}</div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5 text-xs" style={{ color: C.dim }}>
                        {p.sectorId && nombreSector(p.sectorId) && (
                          <Badge color={C.cyan}>{nombreSector(p.sectorId)}</Badge>
                        )}
                        {parseCategorias(p).map((cid) => {
                          const cat = categorias.find((c) => c.id === cid);
                          return cat ? <Badge key={cid} color={C.gold}>{cat.nombre}</Badge> : null;
                        })}
                        {p.rolHabitual && p.rolHabitual.split(",").map((r) => r.trim()).filter(Boolean).map((r) => (
                          <span key={r} className="font-mono px-2 py-0.5 rounded text-xs" style={{ background: C.panel2 }}>{r}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {perms.personalEditar && (
                        <IconBtn onClick={() => empezarEditar(p)} title="Editar"><Pencil size={15} /></IconBtn>
                      )}
                      {perms.personalBorrar && (
                        <IconBtn onClick={() => { if (confirm("¿Borrar de la lista de personal?")) onDelete(p.id); }} title="Borrar" danger><Trash2 size={15} /></IconBtn>
                      )}
                    </div>
                  </div>
                  )
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      </>)}
    </div>
  );
}

/* ====================== DISPONIBILIDAD DEL PERSONAL ====================== */
function DisponibilidadPersonal({ personas, eventos }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const [fecha, setFecha] = useState(hoy);
  const [filtro, setFiltro] = useState("todos"); // "todos" | "libres" | "ocupados"

  const estadoPorPersona = useMemo(() => {
    if (!fecha) return [];
    return personas.map((p) => {
      const eventosOcupado = eventos.filter((ev) => {
        const enEvento = (ev.integrantes || []).find((i) => i.personaId === p.id);
        if (!enEvento) return false;
        const fechasTrabajo = getFechasTrabajo(ev.partes, enEvento.partes || []);
        if (fechasTrabajo.size > 0) return fechasTrabajo.has(fecha);
        return ev.fecha === fecha;
      });
      return { persona: p, eventosOcupado };
    });
  }, [personas, eventos, fecha]);

  const filtrados = useMemo(() => {
    if (filtro === "libres") return estadoPorPersona.filter((e) => e.eventosOcupado.length === 0);
    if (filtro === "ocupados") return estadoPorPersona.filter((e) => e.eventosOcupado.length > 0);
    return estadoPorPersona;
  }, [estadoPorPersona, filtro]);

  const libres = estadoPorPersona.filter((e) => e.eventosOcupado.length === 0).length;
  const ocupados = estadoPorPersona.filter((e) => e.eventosOcupado.length > 0).length;

  return (
    <div>
      <div className="rounded-xl p-4 mb-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold" style={{ color: C.dim }}>Consultar disponibilidad para el día:</label>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}
              className="text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
          </div>
          {fecha && (
            <div className="flex gap-3 mt-4">
              <div className="text-center">
                <div className="text-2xl font-bold font-mono" style={{ color: C.green }}>{libres}</div>
                <div className="text-[11px]" style={{ color: C.dim }}>libres</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold font-mono" style={{ color: C.rose }}>{ocupados}</div>
                <div className="text-[11px]" style={{ color: C.dim }}>ocupados</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold font-mono" style={{ color: C.gold }}>{personas.length}</div>
                <div className="text-[11px]" style={{ color: C.dim }}>total</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {fecha && personas.length > 0 && (
        <>
          <div className="flex gap-1.5 mb-3 flex-wrap">
            {[
              { v: "todos", l: "Todos" },
              { v: "libres", l: `Libres (${libres})` },
              { v: "ocupados", l: `Ocupados (${ocupados})` },
            ].map(({ v, l }) => (
              <button key={v} onClick={() => setFiltro(v)}
                className="text-xs px-3 py-1.5 rounded-full"
                style={{
                  background: filtro === v ? (v === "libres" ? C.green : v === "ocupados" ? C.rose : C.gold) : C.panel2,
                  color: filtro === v ? (v === "todos" ? C.onGold : "#fff") : C.dim,
                  border: `1px solid ${filtro === v ? "transparent" : C.border}`,
                }}>
                {l}
              </button>
            ))}
          </div>

          <div className="grid gap-2">
            {filtrados.map(({ persona, eventosOcupado }) => {
              const libre = eventosOcupado.length === 0;
              return (
                <div key={persona.id} className="rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2"
                  style={{ background: C.panel, border: `1px solid ${libre ? C.green + "30" : C.rose + "30"}` }}>
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: libre ? C.green : C.rose }} />
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{persona.nombre}</div>
                      {persona.rolHabitual && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {persona.rolHabitual.split(",").map((r) => r.trim()).filter(Boolean).map((r) => (
                            <span key={r} className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: C.panel2, color: C.dim }}>{r}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-sm">
                    {libre ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: `${C.green}20`, color: C.green }}>
                        Disponible
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {eventosOcupado.map((ev) => {
                          const integrante = (ev.integrantes || []).find((i) => i.personaId === persona.id);
                          const partes = integrante?.partes?.length ? integrante.partes.join(", ") : "Todas";
                          return (
                            <span key={ev.id}
                              className="text-xs px-2 py-0.5 rounded-full"
                              style={{ background: `${C.rose}20`, color: C.rose, border: `1px solid ${C.rose}30` }}
                              title={`Fases: ${partes}`}>
                              {ev.nombre || "Sin nombre"} — {partes}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {filtrados.length === 0 && (
            <div className="rounded-xl py-10 text-center" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
              <Users size={24} color={C.dim} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm" style={{ color: C.dim }}>Sin resultados para este filtro.</p>
            </div>
          )}
        </>
      )}

      {!fecha && (
        <div className="rounded-xl py-12 text-center" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Calendar size={28} color={C.dim} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm" style={{ color: C.dim }}>Elegí una fecha para ver quién está disponible.</p>
        </div>
      )}
    </div>
  );
}

/* Bloque para gestionar las categorías del personal (crear / renombrar / borrar). */
function SectoresPersonal({ sectores, personas, onSave, onDelete, abierto, setAbierto, perms = {} }) {
  const [nuevo, setNuevo] = useState("");
  const [editId, setEditId] = useState(null);
  const [editNombre, setEditNombre] = useState("");

  const cuenta = (id) => personas.filter((p) => p.sectorId === id).length;

  const agregar = async () => {
    const n = nuevo.trim();
    if (!n) return;
    if (sectores.some((s) => s.nombre.toLowerCase() === n.toLowerCase())) {
      alert("Ya existe un sector con ese nombre.");
      return;
    }
    await onSave({ nombre: n });
    setNuevo("");
  };

  const guardarEdicion = async () => {
    const n = editNombre.trim();
    if (!n) return;
    await onSave({ id: editId, nombre: n });
    setEditId(null);
    setEditNombre("");
  };

  const borrar = async (s) => {
    const usados = cuenta(s.id);
    const msg = usados > 0
      ? `Hay ${usados} persona(s) asignadas al sector "${s.nombre}". Si lo borrás, quedan sin sector. ¿Continuar?`
      : `¿Borrar el sector "${s.nombre}"?`;
    if (confirm(msg)) await onDelete(s.id);
  };

  return (
    <div className="rounded-xl mb-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        className="w-full flex items-center gap-2 px-4 py-3"
      >
        <Building2 size={15} color={C.cyan} />
        <span className="text-sm font-semibold">Sectores (áreas de la empresa)</span>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full" style={{ background: C.panel2, color: C.dim }}>
          {sectores.length}
        </span>
        <span className="ml-auto text-xs" style={{ color: C.dim }}>
          {abierto ? "Ocultar" : "Gestionar"}
        </span>
      </button>

      {abierto && (
        <div className="px-4 pb-4">
          {perms.categoriaAgregar && (
            <div className="flex gap-2 mb-3">
              <Input
                value={nuevo}
                onChange={setNuevo}
                onKeyDown={(e) => { if (e.key === "Enter") agregar(); }}
                placeholder="Nuevo sector (ej: Cacodelphia, LED, Cine…)"
              />
              <button
                onClick={agregar}
                className="text-sm font-medium px-3 py-2 rounded-md flex items-center gap-1.5 shrink-0"
                style={{ background: C.gold, color: C.onGold }}
              >
                <Plus size={14} /> Agregar
              </button>
            </div>
          )}

          {sectores.length === 0 ? (
            <p className="text-xs py-2" style={{ color: C.dim }}>
              Todavía no hay sectores. Creá el primero arriba.
            </p>
          ) : (
            <div className="grid gap-1.5">
              {sectores.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 px-3 py-2 rounded"
                  style={{ background: C.panel2, border: `1px solid ${C.border}` }}
                >
                  {editId === s.id ? (
                    <>
                      <Input value={editNombre} onChange={setEditNombre} placeholder="Nombre" />
                      <IconBtn onClick={guardarEdicion} title="Guardar"><Check size={14} /></IconBtn>
                      <IconBtn onClick={() => { setEditId(null); setEditNombre(""); }} title="Cancelar"><X size={14} /></IconBtn>
                    </>
                  ) : (
                    <>
                      <span className="text-sm flex-1">{s.nombre}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: C.panel, color: C.dim }}>
                        {cuenta(s.id)}
                      </span>
                      {perms.categoriaEditar && (
                        <IconBtn onClick={() => { setEditId(s.id); setEditNombre(s.nombre); }} title="Renombrar"><Pencil size={13} /></IconBtn>
                      )}
                      {perms.categoriaBorrar && (
                        <IconBtn onClick={() => borrar(s)} title="Borrar" danger><Trash2 size={13} /></IconBtn>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CategoriasPersonal({ categorias, personas, onSave, onDelete, abierto, setAbierto, perms = {} }) {
  const [nuevo, setNuevo] = useState("");
  const [editId, setEditId] = useState(null);
  const [editNombre, setEditNombre] = useState("");

  const cuenta = (id) => personas.filter((p) => p.categoriaId === id).length;

  const agregar = async () => {
    const n = nuevo.trim();
    if (!n) return;
    if (categorias.some((c) => c.nombre.toLowerCase() === n.toLowerCase())) {
      alert("Ya existe una categoría con ese nombre.");
      return;
    }
    await onSave({ nombre: n });
    setNuevo("");
  };

  const guardarEdicion = async () => {
    const n = editNombre.trim();
    if (!n) return;
    await onSave({ id: editId, nombre: n });
    setEditId(null);
    setEditNombre("");
  };

  const borrar = async (c) => {
    const usados = cuenta(c.id);
    const msg = usados > 0
      ? `Hay ${usados} persona(s) asignadas a "${c.nombre}". Si la borrás, quedan sin categoría. ¿Continuar?`
      : `¿Borrar la categoría "${c.nombre}"?`;
    if (confirm(msg)) await onDelete(c.id);
  };

  return (
    <div className="rounded-xl mb-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        className="w-full flex items-center gap-2 px-4 py-3"
      >
        <Layers size={15} color={C.gold} />
        <span className="text-sm font-semibold">Categorías del personal</span>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full" style={{ background: C.panel2, color: C.dim }}>
          {categorias.length}
        </span>
        <span className="ml-auto text-xs" style={{ color: C.dim }}>
          {abierto ? "Ocultar" : "Gestionar"}
        </span>
      </button>

      {abierto && (
        <div className="px-4 pb-4">
          {perms.categoriaAgregar && (
            <div className="flex gap-2 mb-3">
              <Input
                value={nuevo}
                onChange={setNuevo}
                onKeyDown={(e) => { if (e.key === "Enter") agregar(); }}
                placeholder="Nueva categoría (ej: Cámara, Iluminación, Producción…)"
              />
              <button
                onClick={agregar}
                className="text-sm font-medium px-3 py-2 rounded-md flex items-center gap-1.5 shrink-0"
                style={{ background: C.gold, color: C.onGold }}
              >
                <Plus size={14} /> Agregar
              </button>
            </div>
          )}

          {categorias.length === 0 ? (
            <p className="text-xs py-2" style={{ color: C.dim }}>
              Todavía no hay categorías. Creá la primera arriba.
            </p>
          ) : (
            <div className="grid gap-1.5">
              {categorias.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center gap-2 px-3 py-2 rounded"
                  style={{ background: C.panel2, border: `1px solid ${C.border}` }}
                >
                  {editId === c.id ? (
                    <>
                      <Input value={editNombre} onChange={setEditNombre} placeholder="Nombre" />
                      <IconBtn onClick={guardarEdicion} title="Guardar"><Check size={14} /></IconBtn>
                      <IconBtn onClick={() => { setEditId(null); setEditNombre(""); }} title="Cancelar"><X size={14} /></IconBtn>
                    </>
                  ) : (
                    <>
                      <span className="text-sm flex-1">{c.nombre}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: C.panel, color: C.dim }}>
                        {cuenta(c.id)}
                      </span>
                      {perms.categoriaEditar && (
                        <IconBtn onClick={() => { setEditId(c.id); setEditNombre(c.nombre); }} title="Renombrar"><Pencil size={13} /></IconBtn>
                      )}
                      {perms.categoriaBorrar && (
                        <IconBtn onClick={() => borrar(c)} title="Borrar" danger><Trash2 size={13} /></IconBtn>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ====================== ASISTENCIA ====================== */
function AsistenciaModulo({ personas, sectores, perms }) {
  const editable = !!perms?.personalEditar;
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth()); // 0-indexado
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [asistencias, setAsistencias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [celda, setCelda] = useState(null); // { personaId, fecha } | null
  const [importando, setImportando] = useState(false);
  const fileInputRef = useRef(null);

  const diasEnMes = new Date(anio, mes + 1, 0).getDate();
  const prefijo = `${anio}-${String(mes + 1).padStart(2, "0")}`;
  const desde = `${prefijo}-01`;
  const hasta = `${prefijo}-${String(diasEnMes).padStart(2, "0")}`;

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await listAsistenciasRango(desde, hasta);
      setAsistencias(data);
    } catch (e) {
      console.error(e);
    }
    setCargando(false);
  }, [desde, hasta]);

  useEffect(() => {
    (async () => {
      setCargando(true);
      try {
        const data = await listAsistenciasRango(desde, hasta);
        setAsistencias(data);
      } catch (e) {
        console.error(e);
      }
      setCargando(false);
    })();
  }, [desde, hasta]);

  useEffect(() => {
    const unsub = subscribeAsistencias(() => cargar());
    return unsub;
  }, [cargar]);

  const mapa = useMemo(() => {
    const m = new Map();
    asistencias.forEach((a) => m.set(`${a.personaId}|${a.fecha}`, a));
    return m;
  }, [asistencias]);

  const personasFiltradas = useMemo(() => {
    if (!filtroSectorId) return personas;
    if (filtroSectorId === "__sin") return personas.filter((p) => !p.sectorId);
    return personas.filter((p) => p.sectorId === filtroSectorId);
  }, [personas, filtroSectorId]);

  const irMes = (delta) => {
    let m = mes + delta, a = anio;
    if (m < 0) { m = 11; a--; }
    if (m > 11) { m = 0; a++; }
    setMes(m); setAnio(a);
  };

  const nombreSector = (id) => sectores.find((s) => s.id === id)?.nombre || "";
  const dias = useMemo(() => Array.from({ length: diasEnMes }, (_, i) => i + 1), [diasEnMes]);

  // Importa una planilla de presentismo (formato Jupiter: una fila por persona, una
  // columna por día del mes) generando/matcheando personas y sectores por nombre.
  const importarCSV = async (file) => {
    const texto = await file.text();
    const filas = parseCSV(texto).filter((f) => f.some((c) => (c || "").trim() !== ""));
    const idxHeader = filas.findIndex((f) => f.some((c) => /nombre/i.test(c || "")));
    if (idxHeader === -1) { alert('No se encontró la fila de encabezados (con "Nombre").'); return; }
    const header = filas[idxHeader];

    let anioImport = anio, mesImport = mes;
    const mMes = (header[0] || "").trim().toLowerCase().match(/^([a-z]{3})-(\d{2})$/);
    if (mMes) {
      const idxM = MESES_ABREV_PRESENTISMO.indexOf(mMes[1]);
      if (idxM >= 0) { mesImport = idxM; anioImport = 2000 + parseInt(mMes[2], 10); }
    }

    // Columnas de días (1, 2, 3…) son opcionales: una planilla con solo Nombre/Sector
    // (sin columnas de días) da de alta el personal sin cargar asistencia.
    let nDias = 0;
    while (/^\d+$/.test((header[3 + nDias] || "").trim())) nDias++;
    const diasEnMesImport = new Date(anioImport, mesImport + 1, 0).getDate();

    // Se salta solo el encabezado: cualquier fila sin nombre (la de días de la semana,
    // separadores en blanco) queda afuera con el filtro de abajo.
    const filasDatos = filas.slice(idxHeader + 1).filter((f) => (f[1] || "").trim() !== "");
    if (filasDatos.length === 0) { alert("No se encontraron filas de datos debajo del encabezado."); return; }
    const mensajeConfirm = nDias > 0
      ? `Se van a importar ${filasDatos.length} personas y su asistencia de ${MESES_ES[mesImport]} ${anioImport}. ¿Continuar?`
      : `Se van a importar ${filasDatos.length} personas con su sector (esta planilla no tiene columnas de días, no se carga asistencia). ¿Continuar?`;
    if (!confirm(mensajeConfirm)) return;

    setImportando(true);
    try {
      const personasPorNombre = new Map(personas.map((p) => [normalizarNombrePersona(p.nombre), p]));
      const sectoresPorNombre = new Map(sectores.map((s) => [normalizarNombrePersona(s.nombre), s]));
      let personasNuevas = 0, sectoresNuevos = 0, marcas = 0;

      for (const f of filasDatos) {
        const nombreRaw = (f[1] || "").trim();
        if (!nombreRaw) continue;
        const sectorRaw = (f[2] || "").trim();

        let sectorId = "";
        if (sectorRaw) {
          const keyS = normalizarNombrePersona(sectorRaw);
          let sector = sectoresPorNombre.get(keyS);
          if (!sector) {
            sector = await upsertSectorPersonal({ nombre: sectorRaw });
            sectoresPorNombre.set(keyS, sector);
            sectoresNuevos++;
          }
          sectorId = sector.id;
        }

        const key = normalizarNombrePersona(nombreRaw);
        let persona = personasPorNombre.get(key);
        if (!persona) {
          persona = await upsertPersona({ nombre: nombreRaw.toUpperCase(), sectorId, activo: true });
          personasPorNombre.set(key, persona);
          personasNuevas++;
        }

        for (let d = 1; d <= Math.min(nDias, diasEnMesImport); d++) {
          const clasif = clasificarCeldaPresentismo(f[3 + d - 1]);
          if (!clasif) continue;
          const fecha = `${anioImport}-${String(mesImport + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          await upsertAsistencia({ personaId: persona.id, fecha, estado: clasif.estado, observacion: clasif.observacion });
          marcas++;
        }
      }
      if (anioImport === anio && mesImport === mes) await cargar();
      const resumenAsistencia = nDias > 0 ? `${marcas} marcas de asistencia, ` : "";
      alert(`Importación completa: ${resumenAsistencia}${personasNuevas} personas nuevas, ${sectoresNuevos} sectores nuevos.`);
    } catch (e) {
      console.error(e);
      alert("Error al importar: " + e.message);
    } finally {
      setImportando(false);
    }
  };

  // Exporta el mes actualmente visible en el mismo formato de planilla (una fila por
  // persona, una columna por día, más las columnas resumen calculadas).
  const exportarCSV = () => {
    const headerRow = [
      `${MESES_ABREV_PRESENTISMO[mes]}-${String(anio).slice(-2)}`, "Nombre", "Área / Sector",
      ...dias.map(String),
      "Francos", "Medias Jornadas", "Total Francos", "Ausencias", "Francos + Ausencias",
      "Feriados", "Francos Ausencias Feriados", "ART", "Dias Trabajados", "Dias sin completar", "Observaciones",
    ];
    const dowRow = [
      "", "", "",
      ...dias.map((d) => DIAS_SEMANA_CORTO[new Date(anio, mes, d).getDay()].toUpperCase()),
      "", "", "", "", "", "", "", "", "", "", "",
    ];
    const filas = [headerRow, dowRow];
    personasFiltradas.forEach((p, idx) => {
      let francos = 0, medias = 0, ausencias = 0, feriados = 0, art = 0, trabajados = 0;
      const diasVal = dias.map((d) => {
        const fecha = `${prefijo}-${String(d).padStart(2, "0")}`;
        const a = mapa.get(`${p.id}|${fecha}`);
        if (a) {
          if (a.estado === "franco") francos++;
          else if (a.estado === "mediodia") medias++;
          else if (a.estado === "ausente") ausencias++;
          else if (a.estado === "feriado") feriados++;
          else if (a.estado === "art") art++;
          else if (a.estado === "presente") trabajados++;
        }
        return celdaPresentismoTexto(a);
      });
      const totalFrancos = francos + medias * 0.5;
      const francosAusencias = totalFrancos + ausencias;
      const faf = francosAusencias + feriados;
      const sinCompletar = diasEnMes - francos - medias - ausencias - feriados - art - trabajados;
      filas.push([
        idx + 1, p.nombre, nombreSector(p.sectorId), ...diasVal,
        francos, medias, totalFrancos, ausencias, francosAusencias, feriados, faf, art, trabajados, sinCompletar, "",
      ]);
    });
    descargarTexto(`presentismo-${prefijo}.csv`, filasACSV(filas), "text/csv");
  };

  return (
    <div className="fade">
      <div className="flex items-center gap-2 mb-1">
        <CalendarCheck size={18} color={C.gold} />
        <h1 className="text-lg font-semibold">Asistencia</h1>
      </div>
      <p className="text-xs mb-4" style={{ color: C.dim }}>
        Marcá día por día quién está presente, ausente, de franco, media jornada, vacaciones, feriado o ART — filtrable por sector.
        {!editable && " Tenés acceso de solo lectura."}
      </p>

      <div className="flex items-center gap-1 mb-4 flex-wrap">
        <IconBtn onClick={() => irMes(-1)} title="Mes anterior"><ChevronLeft size={16} /></IconBtn>
        <span className="text-sm font-semibold w-36 text-center">{MESES_ES[mes]} {anio}</span>
        <IconBtn onClick={() => irMes(1)} title="Mes siguiente"><ChevronRight size={16} /></IconBtn>
        <button type="button" onClick={exportarCSV}
          className="ml-2 text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5"
          style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
          <Download size={13} /> Exportar Excel
        </button>
        {editable && (
          <>
            <button type="button" disabled={importando} onClick={() => fileInputRef.current?.click()}
              className="text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim, opacity: importando ? 0.5 : 1 }}>
              <Upload size={13} /> {importando ? "Importando…" : "Importar Excel"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) importarCSV(file);
              }}
            />
          </>
        )}
      </div>

      {sectores.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs shrink-0" style={{ color: C.dim }}>Sector:</span>
          <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
            options={[{ value: "", label: "Todos" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
        </div>
      )}

      {cargando ? (
        <div className="py-16 text-center font-mono text-sm" style={{ color: C.dim }}>cargando…</div>
      ) : personasFiltradas.length === 0 ? (
        <div className="rounded-xl text-center py-16 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
          <Users size={28} color={C.dim} className="mx-auto mb-3" />
          <p className="text-sm" style={{ color: C.dim }}>No hay personal para este filtro.</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <div className="overflow-x-auto">
            <table className="text-xs border-collapse">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 text-left px-3 py-2 font-medium" style={{ background: C.panel, color: C.dim, minWidth: 160 }}>
                    Persona
                  </th>
                  {dias.map((d) => (
                    <th key={d} className="px-1 py-2 font-mono font-medium text-center" style={{ color: C.dim, minWidth: 28 }}>
                      <div>{d}</div>
                      <div className="text-[9px] font-normal opacity-70">{DIAS_SEMANA_CORTO[new Date(anio, mes, d).getDay()]}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {personasFiltradas.map((p) => (
                  <tr key={p.id} style={{ borderTop: `1px solid ${C.border}` }}>
                    <td className="sticky left-0 z-10 px-3 py-1.5 whitespace-nowrap" style={{ background: C.panel }}>
                      <div className="font-medium">{p.nombre}</div>
                      {p.sectorId && nombreSector(p.sectorId) && (
                        <div className="text-[10px]" style={{ color: C.dim }}>{nombreSector(p.sectorId)}</div>
                      )}
                    </td>
                    {dias.map((d) => {
                      const fecha = `${prefijo}-${String(d).padStart(2, "0")}`;
                      const a = mapa.get(`${p.id}|${fecha}`);
                      const info = ASISTENCIA_ESTADOS.find((e) => e.value === a?.estado);
                      return (
                        <td key={d} className="px-0.5 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => editable && setCelda({ personaId: p.id, fecha })}
                            title={a ? `${info?.label || a.estado}${a.observacion ? " — " + a.observacion : ""}` : "Sin marcar"}
                            className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold mx-auto"
                            style={{
                              background: info ? `${info.color}22` : "transparent",
                              color: info ? info.color : C.border,
                              border: `1px solid ${info ? info.color + "55" : C.border}`,
                              cursor: editable ? "pointer" : "default",
                            }}
                          >
                            {info ? info.short : "·"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 mt-3 text-[11px]" style={{ color: C.dim }}>
        {ASISTENCIA_ESTADOS.map((e) => (
          <span key={e.value} className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded" style={{ background: `${e.color}22`, border: `1px solid ${e.color}55` }} />
            {e.label}
          </span>
        ))}
      </div>

      {celda && (
        <AsistenciaCeldaModal
          persona={personas.find((p) => p.id === celda.personaId)}
          fecha={celda.fecha}
          actual={mapa.get(`${celda.personaId}|${celda.fecha}`)}
          onClose={() => setCelda(null)}
          onGuardar={async (estado, observacion) => {
            const existente = mapa.get(`${celda.personaId}|${celda.fecha}`);
            await upsertAsistencia({
              id: existente?.id,
              personaId: celda.personaId,
              fecha: celda.fecha,
              estado,
              observacion,
            });
            await cargar();
            setCelda(null);
          }}
          onQuitar={async () => {
            const existente = mapa.get(`${celda.personaId}|${celda.fecha}`);
            if (existente) await deleteAsistencia(existente.id);
            await cargar();
            setCelda(null);
          }}
        />
      )}
    </div>
  );
}

/* Vista previa de la importación: cada fila de la planilla con la persona del sistema
   que se detectó (editable) antes de guardar nada. */
function ImportarVacacionesModal({ filas, personas, sectores, categorias = [], vacaciones, incompatibles, onClose, onListo }) {
  const [sel, setSel] = useState(() => filas.map((f) => {
    const c = candidatosPersona(f.nombre, personas);
    return { personaId: c[0]?.id || "__nueva", candidatos: c };
  }));
  const [importando, setImportando] = useState(false);
  const ordenadas = useMemo(() => [...personas].sort((a, b) => a.nombre.localeCompare(b.nombre)), [personas]);
  const yaCargada = (pid, f) => vacaciones.some((v) => v.personaId === pid && v.desde === f.desde && v.hasta === f.hasta);

  // Vacaciones que quedarían cargadas (existentes + las de la planilla con persona conocida)
  // para avisar choques con las reglas; igual se importan, el calendario los marca.
  const simuladas = [...vacaciones, ...filas.map((f, i) => ({ id: `__imp${i}`, personaId: sel[i].personaId, desde: f.desde, hasta: f.hasta }))
    .filter((v) => v.desde && v.hasta && v.personaId !== "__nueva" && !yaCargada(v.personaId, v))];
  const avisos = filas.map((f, i) => {
    const pid = sel[i].personaId;
    if (!f.desde || !f.hasta || pid === "__nueva" || yaCargada(pid, f)) return [];
    return validarVacacion({ id: `__imp${i}`, personaId: pid, desde: f.desde, hasta: f.hasta },
      { vacaciones: simuladas, personas, incompatibles, sectores, categorias });
  });

  const nuevas = new Set(filas.filter((_, i) => sel[i].personaId === "__nueva").map((f) => normTxt(f.nombre)));
  const sectoresNuevos = new Set(filas.filter((f, i) => sel[i].personaId === "__nueva" && f.sector && !matchSector(f.sector, sectores)).map((f) => normTxt(f.sector)));
  const aCargar = filas.filter((f, i) => f.desde && f.hasta && !(sel[i].personaId !== "__nueva" && yaCargada(sel[i].personaId, f))).length;
  const repetidas = filas.filter((f, i) => f.desde && f.hasta && sel[i].personaId !== "__nueva" && yaCargada(sel[i].personaId, f)).length;

  const importar = async () => {
    setImportando(true);
    try {
      const sectoresActuales = [...sectores];
      const creadas = {};
      let nVac = 0;
      for (let i = 0; i < filas.length; i++) {
        const f = filas[i];
        let pid = sel[i].personaId;
        if (pid === "__nueva") {
          const key = normTxt(f.nombre);
          if (!creadas[key]) {
            let sectorId = "";
            if (f.sector) {
              let s = matchSector(f.sector, sectoresActuales);
              if (!s) { s = await upsertSectorPersonal({ nombre: f.sector.trim().toUpperCase() }); sectoresActuales.push(s); }
              sectorId = s.id;
            }
            const p = await upsertPersona({ nombre: f.nombre.trim().toUpperCase(), sectorId, activo: true });
            creadas[key] = p.id;
          }
          pid = creadas[key];
        }
        if (f.desde && f.hasta && !yaCargada(pid, f)) {
          await upsertVacacion({ personaId: pid, desde: f.desde, hasta: f.hasta, nota: f.nota });
          nVac++;
        }
      }
      onListo(`Importación lista: ${nVac} vacaciones, ${Object.keys(creadas).length} personas nuevas, ${sectoresActuales.length - sectores.length} sectores nuevos.`);
    } catch (e) {
      console.error(e);
      alert("Error al importar: " + e.message);
      setImportando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "#000000b0" }}>
      <div className="rounded-xl w-full max-w-5xl max-h-[88vh] flex flex-col" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="p-4 flex items-start gap-3" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="flex-1">
            <h3 className="text-sm font-semibold">Revisar importación de vacaciones</h3>
            <p className="text-xs mt-0.5" style={{ color: C.dim }}>
              Revisá a quién del sistema corresponde cada fila. "Crear nueva" da de alta a la persona con el sector de la planilla.
            </p>
          </div>
          <IconBtn onClick={onClose} title="Cerrar"><X size={16} /></IconBtn>
        </div>
        <div className="overflow-y-auto p-4 grid gap-1.5">
          {filas.map((f, i) => {
            const s = sel[i];
            const sectorMatch = f.sector ? matchSector(f.sector, sectores) : null;
            return (
              <div key={i} className="grid sm:grid-cols-[1.2fr_1.4fr_1fr] gap-2 items-center px-3 py-2 rounded-lg text-xs"
                style={{ background: C.panel2, border: `1px solid ${avisos[i].length ? C.rose + "55" : C.border}` }}>
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{f.nombre}</div>
                  <div style={{ color: C.dim }}>{f.sector || "Sin sector"}</div>
                </div>
                <div className="min-w-0">
                  <select value={s.personaId}
                    onChange={(e) => setSel((prev) => prev.map((x, j) => j === i ? { ...x, personaId: e.target.value } : x))}
                    className="w-full text-xs px-2 py-1.5 rounded-md"
                    style={{ background: C.panel, border: `1px solid ${s.personaId === "__nueva" ? C.gold + "80" : C.border}`, color: C.text, colorScheme: "dark" }}>
                    <option value="__nueva">➕ Crear nueva persona</option>
                    {s.candidatos.length > 0 && <optgroup label="Coincidencias">{s.candidatos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>}
                    <optgroup label="Todo el personal">{ordenadas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>
                  </select>
                  {s.personaId === "__nueva" && f.sector && (
                    <div className="mt-0.5" style={{ color: C.gold }}>
                      Sector: {sectorMatch ? sectorMatch.nombre : `${f.sector.toUpperCase()} (nuevo)`}
                    </div>
                  )}
                  {s.candidatos.length > 1 && s.personaId !== "__nueva" && (
                    <div className="mt-0.5" style={{ color: C.amber }}>Hay {s.candidatos.length} posibles, revisá</div>
                  )}
                </div>
                <div className="min-w-0">
                  {f.desde && f.hasta ? (
                    <div>{fmtFecha(f.desde)} al {fmtFecha(f.hasta)}
                      {s.personaId !== "__nueva" && yaCargada(s.personaId, f) && <span style={{ color: C.dim }}> · ya cargada</span>}
                    </div>
                  ) : <div style={{ color: C.dim }}>Sin fechas (solo alta)</div>}
                  {avisos[i].map((a, k) => <div key={k} style={{ color: C.rose }}>⚠ {a}</div>)}
                </div>
              </div>
            );
          })}
        </div>
        <div className="p-4 flex flex-wrap items-center gap-3" style={{ borderTop: `1px solid ${C.border}` }}>
          <span className="text-xs flex-1" style={{ color: C.dim }}>
            {aCargar} vacaciones a cargar · {nuevas.size} personas nuevas · {sectoresNuevos.size} sectores nuevos
            {repetidas > 0 && ` · ${repetidas} ya estaban (se saltean)`}
            {avisos.some((a) => a.length) && " · las marcadas en rojo rompen alguna regla pero se cargan igual"}
          </span>
          <button type="button" onClick={onClose} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
          <button type="button" onClick={importar} disabled={importando}
            className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5"
            style={{ background: C.gold, color: C.onGold, opacity: importando ? 0.5 : 1 }}>
            <Upload size={14} /> {importando ? "Importando…" : "Importar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ====================== VACACIONES ====================== */
const FORM_VAC_VACIO = { id: "", personaId: "", desde: "", hasta: "", nota: "" };
function VacacionesModulo({ personas, sectores, categorias = [], perms }) {
  const editable = !!perms?.vacacionesEditar;
  const hoy = new Date();
  const hoyISO = isoLocal(hoy);
  const [vacaciones, setVacaciones] = useState([]);
  const [incompatibles, setIncompatibles] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(FORM_VAC_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [par, setPar] = useState({ a: "", b: "" });
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const formRef = useRef(null);
  const [verPasadas, setVerPasadas] = useState(false);
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [filasImport, setFilasImport] = useState(null);
  const fileRef = useRef(null);
  const leerPlanilla = async (file) => {
    const filas = parsearPlanillaVacaciones(await file.text());
    if (!filas || filas.length === 0) { alert('No encontré la fila de encabezados ("Apellido y Nombre", "Sector", "desde", "hasta").'); return; }
    setFilasImport(filas);
  };

  const cargar = async () => {
    try {
      const [v, i] = await Promise.all([listVacaciones(), listIncompatibles()]);
      setVacaciones(v); setIncompatibles(i);
    } catch (e) { console.error(e); }
    setCargando(false);
  };
  useEffect(() => {
    const recargar = async () => {
      try {
        const [v, i] = await Promise.all([listVacaciones(), listIncompatibles()]);
        setVacaciones(v); setIncompatibles(i);
      } catch (e) { console.error(e); }
      setCargando(false);
    };
    (async () => { await recargar(); })();
    const u1 = subscribeVacaciones(recargar);
    const u2 = subscribeIncompatibles(recargar);
    return () => { u1(); u2(); };
  }, []);

  const activas = useMemo(() => personas.filter((p) => p.activo !== false), [personas]);
  const personaPorId = (id) => personas.find((p) => p.id === id);
  const nombre = (id) => personaPorId(id)?.nombre || "?";
  const sectorDe = (id) => personaPorId(id)?.sectorId || "";
  const nombreSector = (id) => sectores.find((s) => s.id === id)?.nombre || "Sin sector";

  const ctx = { vacaciones, personas, incompatibles, sectores, categorias };
  const formCompleto = form.personaId && form.desde && form.hasta;
  const problemas = formCompleto ? validarVacacion(form, ctx, { minimo: false }) : [];
  const avisosMin = formCompleto && !problemas.length ? avisosMinimoArea(form, ctx) : [];
  // "Confirmar igualmente" vale solo para estos datos exactos del formulario.
  const claveForm = `${form.id}|${form.personaId}|${form.desde}|${form.hasta}`;
  const [forzadoPara, setForzadoPara] = useState("");
  const forzado = forzadoPara === claveForm;
  const bloqueado = !formCompleto || problemas.length > 0 || (avisosMin.length > 0 && !forzado);

  const agregar = async () => {
    if (bloqueado) return;
    setGuardando(true);
    try {
      const { id, ...resto } = form;
      await upsertVacacion(id ? form : resto);
      setForm(FORM_VAC_VACIO);
      await cargar();
    } catch (e) { alert("No se pudo guardar: " + e.message); }
    setGuardando(false);
  };
  // Carga una vacación existente en el formulario para corregir persona, fechas o nota.
  const editar = (v) => {
    if (!editable) return;
    setForm({ id: v.id, personaId: v.personaId, desde: v.desde, hasta: v.hasta, nota: v.nota || "" });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const borrar = async (v) => {
    if (!confirm(`¿Borrar las vacaciones de ${nombre(v.personaId)} (${fmtFecha(v.desde)} al ${fmtFecha(v.hasta)})?`)) return;
    await deleteVacacion(v.id);
    await cargar();
  };

  const agregarPar = async () => {
    if (!par.a || !par.b) return;
    if (par.a === par.b) { alert("Elegí dos personas distintas."); return; }
    if (incompatibles.some((x) => (x.personaA === par.a && x.personaB === par.b) || (x.personaA === par.b && x.personaB === par.a))) {
      alert("Ese par ya está cargado."); return;
    }
    await upsertIncompatible({ personaA: par.a, personaB: par.b });
    setPar({ a: "", b: "" });
    await cargar();
  };
  const borrarPar = async (x) => {
    if (!confirm(`¿Quitar la restricción entre ${nombre(x.personaA)} y ${nombre(x.personaB)}?`)) return;
    await deleteIncompatible(x.id);
    await cargar();
  };
  // Días en que un par incompatible ya coincide (cargado antes de la regla).
  const choquePar = (x) => vacaciones
    .filter((a) => a.personaId === x.personaA)
    .flatMap((a) => vacaciones
      .filter((b) => b.personaId === x.personaB && rangosSeSolapan(a, b))
      .flatMap((b) => diasEntre(a.desde > b.desde ? a.desde : b.desde, a.hasta < b.hasta ? a.hasta : b.hasta)));

  // Áreas (sector + categoría) donde la regla de mínimo hace imposible que alguien se vaya.
  const areasSinMargen = [...new Set(activas.filter((p) => p.sectorId)
    .flatMap((p) => areasDePersona(p, categorias).map((a) => `${p.sectorId}|${a}`)))]
    .map((k) => { const [sid, area] = k.split("|"); return { sid, area, n: miembrosArea(activas, sid, area).length }; })
    .filter((x) => x.n > 0 && x.n <= MIN_TRABAJANDO_POR_SECTOR)
    .map((x) => nombreArea(x.sid, x.area, sectores, categorias))
    .sort();

  // Filtros: sector, categoría y nombre (aplican al calendario y a las listas).
  const pasaFiltroPersona = (p) => {
    if (!p) return false;
    if (filtroSectorId && (filtroSectorId === "__sin" ? p.sectorId : p.sectorId !== filtroSectorId)) return false;
    if (filtroCatId && (filtroCatId === "__sin" ? categoriasDePersona(p).length : !categoriasDePersona(p).includes(filtroCatId))) return false;
    if (busqueda.trim() && !normTxt(p.nombre).includes(normTxt(busqueda))) return false;
    return true;
  };
  const pasaFiltro = (v) => pasaFiltroPersona(personaPorId(v.personaId));
  const vigentes = vacaciones.filter((v) => v.hasta >= hoyISO && pasaFiltro(v)).sort((a, b) => a.desde.localeCompare(b.desde));
  const pasadas = vacaciones.filter((v) => v.hasta < hoyISO && pasaFiltro(v)).sort((a, b) => b.desde.localeCompare(a.desde));

  // Grilla del mes agrupada por sector: cada persona aparece UNA sola vez (con chips de
  // sus categorías) y cada área del sector tiene su propia fila de cuántos quedan trabajando.
  const diasMes = diasEntre(isoLocal(new Date(anio, mes, 1)), isoLocal(new Date(anio, mes + 1, 0)));
  const mesRango = { desde: diasMes[0], hasta: diasMes[diasMes.length - 1] };
  // Entran todas las personas activas con sector (aunque no se tomen vacaciones este mes)
  // para ver quiénes quedan trabajando; sin sector, solo si tienen vacaciones en el mes.
  const conVacMes = new Set(vacaciones.filter((v) => rangosSeSolapan(v, mesRango)).map((v) => v.personaId));
  const porSector = {};
  for (const p of activas) {
    if (!pasaFiltroPersona(p) || (!p.sectorId && !conVacMes.has(p.id))) continue;
    const areas = p.sectorId ? areasDePersona(p, categorias) : ["__sector"];
    for (const area of areas) {
      if (filtroCatId && filtroCatId !== "__sin" && area !== filtroCatId) continue;
      const g = (porSector[p.sectorId || ""] ||= { sectorId: p.sectorId || "", personaIds: new Set(), areas: new Set() });
      g.personaIds.add(p.id);
      g.areas.add(area);
    }
  }
  const tituloArea = (area) => area === "__sector" ? "" : categorias.find((c) => c.id === area)?.nombre || "?";
  const gruposMes = Object.values(porSector).map((g) => ({
    sectorId: g.sectorId,
    personaIds: [...g.personaIds].sort((a, c) => nombre(a).localeCompare(nombre(c))),
    areas: [...g.areas].sort((a, c) => tituloArea(a).localeCompare(tituloArea(c))),
  })).sort((a, b) => nombreSector(a.sectorId).localeCompare(nombreSector(b.sectorId)));
  const vacacionDe = (personaId, dia) => vacaciones.find((v) => v.personaId === personaId && v.desde <= dia && dia <= v.hasta);
  const estaDeVacaciones = (personaId, dia) => !!vacacionDe(personaId, dia);
  const trabajando = (sectorId, area, dia) => miembrosArea(activas, sectorId, area).filter((p) => !estaDeVacaciones(p.id, dia)).length;
  const irMes = (delta) => {
    let m = mes + delta, a = anio;
    if (m < 0) { m = 11; a--; }
    if (m > 11) { m = 0; a++; }
    setMes(m); setAnio(a);
  };

  const filaVacacion = (v) => {
    const dias = diasEntre(v.desde, v.hasta).length;
    return (
      <div key={v.id} className="flex items-center gap-3 px-3 py-2 rounded-lg" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{nombre(v.personaId)}</div>
          <div className="text-[11px]" style={{ color: C.dim }}>
            {nombreSector(sectorDe(v.personaId))} · {fmtFecha(v.desde)} al {fmtFecha(v.hasta)} · {dias} {dias === 1 ? "día" : "días"}
            {v.nota ? ` · ${v.nota}` : ""}
          </div>
        </div>
        {v.desde <= hoyISO && hoyISO <= v.hasta && <Badge color={C.cyan}>En curso</Badge>}
        {editable && <IconBtn onClick={() => editar(v)} title="Editar"><Pencil size={14} /></IconBtn>}
        {editable && <IconBtn onClick={() => borrar(v)} title="Borrar" danger><Trash2 size={14} /></IconBtn>}
      </div>
    );
  };

  if (cargando) return <div className="py-16 text-center font-mono text-sm" style={{ color: C.dim }}>cargando…</div>;

  return (
    <div className="fade grid gap-5">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <Plane size={18} color={C.gold} />
          <h1 className="text-lg font-semibold flex-1">Vacaciones</h1>
          {editable && (
            <>
              <button type="button" onClick={() => fileRef.current?.click()}
                className="text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                <Upload size={13} /> Importar planilla (CSV)
              </button>
              <input ref={fileRef} type="file" accept=".csv" className="hidden"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) leerPlanilla(file); }} />
            </>
          )}
        </div>
        <p className="text-xs" style={{ color: C.dim }}>
          Cada área (sector y, si tiene, categoría: ej. Cacodelphia · Cámara) tiene que quedar con al menos {MIN_TRABAJANDO_POR_SECTOR} personas
          trabajando por día (si no se puede, se confirma igualmente), y las personas marcadas como incompatibles no pueden irse el mismo día. {!editable && "Tenés acceso de solo lectura."}
        </p>
      </div>

      {areasSinMargen.length > 0 && (
        <div className="text-xs px-3 py-2 rounded-lg flex items-start gap-2" style={{ background: `${C.amber}14`, border: `1px solid ${C.amber}50`, color: C.amber }}>
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>
            Con {MIN_TRABAJANDO_POR_SECTOR} personas o menos, en estas áreas nadie puede tomarse vacaciones sin romper el mínimo:{" "}
            {areasSinMargen.join(", ")}.
          </span>
        </div>
      )}

      {editable && (
        <div ref={formRef} className="rounded-xl p-4 grid gap-3" style={{ background: C.panel, border: `1px solid ${form.id ? C.gold + "80" : C.border}` }}>
          <h2 className="text-sm font-semibold">{form.id ? `Editar vacaciones de ${nombre(form.personaId)}` : "Cargar vacaciones"}</h2>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <PersonaCombobox personas={activas} value={form.personaId}
              onChange={(v) => setForm((f) => ({ ...f, personaId: v }))} />
            <div className="flex gap-2 items-center">
              <span className="text-xs" style={{ color: C.dim }}>Desde</span>
              <Input type="date" value={form.desde} onChange={(v) => setForm((f) => ({ ...f, desde: v, hasta: f.hasta || v }))} />
              <span className="text-xs" style={{ color: C.dim }}>Hasta</span>
              <Input type="date" value={form.hasta} onChange={(v) => setForm((f) => ({ ...f, hasta: v }))} />
            </div>
          </div>
          <Input value={form.nota} onChange={(v) => setForm((f) => ({ ...f, nota: v }))} placeholder="Nota (opcional)" />
          {problemas.length > 0 && (
            <div className="text-xs px-3 py-2 rounded-lg grid gap-1" style={{ background: `${C.rose}15`, border: `1px solid ${C.rose}55`, color: C.rose }}>
              {problemas.map((p, i) => <div key={i} className="flex items-start gap-1.5"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{p}</div>)}
            </div>
          )}
          {avisosMin.length > 0 && (
            <div className="text-xs px-3 py-2 rounded-lg grid gap-1.5" style={{ background: `${C.amber}15`, border: `1px solid ${C.amber}55`, color: C.amber }}>
              {avisosMin.map((p, i) => <div key={i} className="flex items-start gap-1.5"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{p}</div>)}
              <label className="flex items-center gap-2 mt-1 cursor-pointer select-none" style={{ color: C.text }}>
                <input type="checkbox" checked={forzado} onChange={(e) => setForzadoPara(e.target.checked ? claveForm : "")}
                  style={{ accentColor: C.amber }} />
                Confirmar igualmente (el área queda corta esos días)
              </label>
            </div>
          )}
          {formCompleto && problemas.length === 0 && avisosMin.length === 0 && (
            <div className="text-xs" style={{ color: C.green }}>✓ Se puede cargar: el área queda cubierta todos esos días.</div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={agregar} disabled={bloqueado || guardando}
              className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold, opacity: bloqueado || guardando ? 0.4 : 1 }}>
              {form.id ? <Check size={15} /> : <Plus size={15} />}
              {guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Agregar vacaciones"}
            </button>
            {form.id && (
              <button type="button" onClick={() => setForm(FORM_VAC_VACIO)} className="text-sm px-4 py-2 rounded-md"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                Cancelar edición
              </button>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl p-4 grid gap-3" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold flex-1">Calendario</h2>
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar persona…"
            className="text-sm px-3 py-1.5 rounded-md w-44"
            style={{ background: C.panel2, border: `1px solid ${busqueda ? C.gold : C.border}`, color: C.text }} />
          {sectores.length > 0 && (
            <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
              options={[{ value: "", label: "Todos los sectores" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
          )}
          {categorias.length > 0 && (
            <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
              options={[{ value: "", label: "Todas las categorías" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
          )}
          <IconBtn onClick={() => irMes(-1)} title="Mes anterior"><ChevronLeft size={16} /></IconBtn>
          <span className="text-sm font-semibold w-32 text-center">{MESES_ES[mes]} {anio}</span>
          <IconBtn onClick={() => irMes(1)} title="Mes siguiente"><ChevronRight size={16} /></IconBtn>
        </div>
        {gruposMes.length === 0 ? (
          <p className="text-xs py-4 text-center" style={{ color: C.dim }}>No hay personas para mostrar con estos filtros.</p>
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse" style={{ tableLayout: "fixed", minWidth: 250 + diasMes.length * 26 }}>
              <colgroup>
                <col style={{ width: 250 }} />
                {diasMes.map((dia) => <col key={dia} />)}
              </colgroup>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10" style={{ background: C.panel }} />
                  {diasMes.map((dia) => {
                    const d = new Date(dia + "T12:00:00");
                    const esHoy = dia === hoyISO;
                    return (
                      <th key={dia} className="py-1.5 text-center font-normal" style={{ background: esFinde(dia) ? FINDE_BG : "transparent" }}>
                        <div className="text-[9px] uppercase" style={{ color: esFinde(dia) ? C.amber : C.dim }}>{DIAS_SEMANA_CORTO[d.getDay()]}</div>
                        <div className="mx-auto mt-0.5 w-5 h-5 grid place-items-center rounded-full font-mono text-[11px]"
                          style={{ background: esHoy ? C.gold : "transparent", color: esHoy ? C.onGold : C.text, fontWeight: esHoy ? 700 : 500 }}>
                          {d.getDate()}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {gruposMes.map((g) => (
                  <React.Fragment key={g.sectorId}>
                    <tr>
                      <td colSpan={diasMes.length + 1} className="pt-4 pb-1.5 px-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: C.gold }}>{nombreSector(g.sectorId)}</span>
                          <div className="flex-1 h-px" style={{ background: C.border }} />
                        </div>
                      </td>
                    </tr>
                    {g.personaIds.map((pid) => (
                      <tr key={pid}>
                        <td className="sticky left-0 z-10 px-2 py-1 text-[12px]" style={{ background: C.panel }} title={nombre(pid)}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{nombre(pid)}</span>
                            {categoriasDePersona(personaPorId(pid)).filter((c) => categorias.some((x) => x.id === c)).map((c) => (
                              <span key={c} className="shrink-0 text-[9px] px-1 rounded" style={{ background: `${C.gold}1f`, color: C.dim }}>{tituloArea(c)}</span>
                            ))}
                          </div>
                        </td>
                        {diasMes.map((dia, k) => {
                          const on = estaDeVacaciones(pid, dia);
                          const antes = on && k > 0 && estaDeVacaciones(pid, diasMes[k - 1]);
                          const despues = on && k < diasMes.length - 1 && estaDeVacaciones(pid, diasMes[k + 1]);
                          return (
                            <td key={dia} className="py-1 px-0" style={{
                              background: esFinde(dia) ? FINDE_BG : "transparent",
                              boxShadow: dia === hoyISO ? `inset 1px 0 0 ${C.gold}66, inset -1px 0 0 ${C.gold}66` : undefined,
                            }}>
                              {on && <div className="h-4" onClick={() => editar(vacacionDe(pid, dia))}
                                title={editable ? "Editar estas vacaciones" : undefined}
                                style={{
                                  background: VAC_COLOR, cursor: editable ? "pointer" : "default",
                                  marginLeft: antes ? 0 : 2, marginRight: despues ? 0 : 2,
                                  borderRadius: `${antes ? 0 : 6}px ${despues ? 0 : 6}px ${despues ? 0 : 6}px ${antes ? 0 : 6}px`,
                                }} />}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {g.sectorId && g.areas.map((area) => (
                      <tr key={area}>
                        <td className="sticky left-0 z-10 px-2 py-1 text-[10px] truncate" style={{ background: C.panel, color: C.dim }}>
                          {area === "__sector" ? "Quedan trabajando" : `Quedan en ${tituloArea(area)}`} (de {miembrosArea(activas, g.sectorId, area).length})
                        </td>
                        {diasMes.map((dia) => {
                          const n = trabajando(g.sectorId, area, dia);
                          const bajo = n < MIN_TRABAJANDO_POR_SECTOR;
                          return (
                            <td key={dia} className="py-1 text-center" style={{ background: esFinde(dia) ? FINDE_BG : "transparent" }}>
                              <span className="inline-grid place-items-center rounded font-mono text-[10px]"
                                style={{ minWidth: 18, height: 18, background: bajo ? C.rose : "transparent", color: bajo ? "#fff" : C.dim, fontWeight: bajo ? 700 : 400 }}>
                                {n}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-4 text-[11px]" style={{ color: C.dim }}>
            <span className="flex items-center gap-1.5"><span className="inline-block w-5 h-3 rounded" style={{ background: VAC_COLOR }} /> De vacaciones</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-3.5 h-3.5 rounded" style={{ background: C.rose }} /> Menos de {MIN_TRABAJANDO_POR_SECTOR} trabajando</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-3.5 h-3.5 rounded" style={{ background: "#ffffff22" }} /> Fin de semana</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-3.5 h-3.5 rounded-full" style={{ background: C.gold }} /> Hoy</span>
          </div>
          </>
        )}
      </div>

      <div className="rounded-xl p-4 grid gap-2" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <h2 className="text-sm font-semibold">Próximas y en curso ({vigentes.length})</h2>
        {vigentes.length === 0
          ? <p className="text-xs" style={{ color: C.dim }}>No hay vacaciones cargadas.</p>
          : vigentes.map(filaVacacion)}
        {pasadas.length > 0 && (
          <button type="button" onClick={() => setVerPasadas((x) => !x)} className="self-start text-xs underline mt-1" style={{ color: C.dim }}>
            {verPasadas ? "Ocultar" : "Ver"} pasadas ({pasadas.length})
          </button>
        )}
        {verPasadas && pasadas.map(filaVacacion)}
      </div>

      <div className="rounded-xl p-4 grid gap-3" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
        <div>
          <h2 className="text-sm font-semibold">No pueden irse el mismo día</h2>
          <p className="text-xs" style={{ color: C.dim }}>Personas que cumplen roles parecidos: el sistema no deja cargar vacaciones que se superpongan entre ellas.</p>
        </div>
        {editable && (
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <PersonaCombobox personas={activas} value={par.a} onChange={(v) => setPar((p) => ({ ...p, a: v }))} />
            <span className="text-xs text-center" style={{ color: C.dim }}>y</span>
            <PersonaCombobox personas={activas.filter((p) => p.id !== par.a)} value={par.b} onChange={(v) => setPar((p) => ({ ...p, b: v }))} />
            <button type="button" onClick={agregarPar} disabled={!par.a || !par.b}
              className="text-sm font-medium px-3 py-2 rounded-md flex items-center gap-1.5 shrink-0"
              style={{ background: C.gold, color: C.onGold, opacity: !par.a || !par.b ? 0.4 : 1 }}>
              <Plus size={15} /> Agregar
            </button>
          </div>
        )}
        {incompatibles.length === 0 ? (
          <p className="text-xs" style={{ color: C.dim }}>No hay restricciones cargadas.</p>
        ) : (
          <div className="grid gap-1.5">
            {incompatibles.map((x) => {
              const choque = choquePar(x);
              return (
                <div key={x.id} className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                  <div className="flex-1 min-w-0 text-sm">
                    {nombre(x.personaA)} <span style={{ color: C.dim }}>↔</span> {nombre(x.personaB)}
                    {choque.length > 0 && (
                      <div className="text-[11px] flex items-center gap-1" style={{ color: C.rose }}>
                        <AlertTriangle size={11} /> Ya coinciden: {agruparTramos(choque).join(", ")}
                      </div>
                    )}
                  </div>
                  {editable && <IconBtn onClick={() => borrarPar(x)} title="Quitar" danger><Trash2 size={14} /></IconBtn>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {filasImport && (
        <ImportarVacacionesModal filas={filasImport} personas={personas} sectores={sectores} categorias={categorias}
          vacaciones={vacaciones} incompatibles={incompatibles}
          onClose={() => setFilasImport(null)}
          onListo={async (msg) => { setFilasImport(null); await cargar(); alert(msg); }} />
      )}
    </div>
  );
}

function AsistenciaCeldaModal({ persona, fecha, actual, onClose, onGuardar, onQuitar }) {
  const [estado, setEstado] = useState(actual?.estado || "presente");
  const [observacion, setObservacion] = useState(actual?.observacion || "");
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await onGuardar(estado, observacion);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "#000000a0" }} onClick={onClose}>
      <div className="rounded-xl p-4 w-full max-w-sm" style={{ background: C.panel, border: `1px solid ${C.border}` }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-semibold mb-1">{persona?.nombre || "Persona"}</h3>
        <p className="text-xs mb-3" style={{ color: C.dim }}>{fmtFecha(fecha)}</p>

        <div className="grid grid-cols-2 gap-2 mb-3">
          {ASISTENCIA_ESTADOS.map((e) => (
            <button key={e.value} type="button" onClick={() => setEstado(e.value)}
              className="text-sm px-3 py-2 rounded-md text-left"
              style={{
                background: estado === e.value ? e.color : C.panel2,
                color: estado === e.value ? "#04120b" : C.text,
                border: `1px solid ${estado === e.value ? e.color : C.border}`,
              }}>
              {e.label}
            </button>
          ))}
        </div>

        <Field label="Observación" full>
          <Input value={observacion} onChange={setObservacion} placeholder="Qué está haciendo / en qué área…" />
        </Field>

        <div className="flex gap-2 mt-3 items-center">
          {actual && (
            <button onClick={onQuitar} className="text-xs px-3 py-2 rounded-md" style={{ color: C.rose, border: `1px solid ${C.rose}40` }}>
              Quitar marca
            </button>
          )}
          <div className="flex gap-2 ml-auto">
            <button onClick={onClose} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
              Cancelar
            </button>
            <button onClick={guardar} disabled={guardando}
              className="text-sm font-medium px-4 py-2 rounded-md flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.gold, color: C.onGold }}>
              <Check size={15} /> {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ====================== DETALLE ====================== */
function Detalle({ ev, onBack, onEdit, onDelete, onUpdate, onUpdateEvento, onDuplicate, perms = {}, usuario = {}, personas = [], categorias = [], sectores = [], eventos = [], clientes = [], onSaveCliente }) {
  const [pdfModal, setPdfModal] = useState(false);
  useEffect(() => {
    if (usuario?.id && ev?.id) marcarLeido(ev.id, usuario.id);
  }, [ev?.id, ev?.mensajes?.length, usuario?.id]);

  return (
    <div className="fade">
      {pdfModal && <PdfModal ev={ev} onClose={() => setPdfModal(false)} />}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <IconBtn onClick={onBack} title="Volver"><ChevronLeft size={18} /></IconBtn>
        <h1 className="text-lg font-semibold flex-1 truncate">{ev.nombre || "Sin nombre"}</h1>
        <button onClick={() => setPdfModal(true)}
          className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md"
          style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
          <Printer size={14} /> PDF
        </button>
        {perms.eventoEditar && (
          <button onClick={onDuplicate} title="Duplicar evento"
            className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md"
            style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
            <Copy size={14} /> Duplicar
          </button>
        )}
        {perms.eventoEditar && (
          <button onClick={onEdit} className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}` }}><Pencil size={14} /> Editar</button>
        )}
        {perms.eventoBorrar && (
          <IconBtn onClick={() => { if (confirm("¿Borrar evento?")) onDelete(); }} title="Borrar" danger><Trash2 size={16} /></IconBtn>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {ev.categoria && <Badge color={C.gold}><Film size={11} />{ev.categoria}</Badge>}
        {ev.modalidadRodaje && <Badge color="#64B5F6">{ev.modalidadRodaje}</Badge>}
        {normEstudio(ev.estudio).length > 0 && <Badge color={C.amber}><Building2 size={11} />{estudioLabel(ev.estudio)}</Badge>}
        {ev.tipoProd && <Badge color="#9b8cff">{ev.tipoProd}</Badge>}
        {ev.trackeo && <Badge color={ev.trackeo === "Con trackeo" ? C.green : C.dim}><Crosshair size={11} />{ev.trackeo}</Badge>}
        {ev.equipamiento ? <Badge color={C.green}><Wrench size={11} />Con equipamiento</Badge> : <Badge color={C.dim}><Wrench size={11} />Sin equipamiento</Badge>}
      </div>

      {/* Banner borrador / confirmación */}
      {!ev.confirmado && (
        <div className="rounded-xl p-4 mb-4 flex items-center gap-3 flex-wrap"
          style={{ background: `${C.amber}10`, border: `1px dashed ${C.amber}50` }}>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold flex items-center gap-1.5" style={{ color: C.amber }}>
              <Pencil size={14} /> Borrador
            </div>
            <p className="text-xs mt-0.5" style={{ color: C.dim }}>
              Este evento está en modo borrador. Cuando esté todo listo, confirmalo para que contabilidad pueda facturarlo.
            </p>
          </div>
          {perms.eventoConfirmar && (
            <button onClick={() => onUpdate({ confirmado: true, confirmadoAt: new Date().toISOString() })}
              className="text-sm font-semibold px-4 py-2 rounded-md flex items-center gap-1.5 shrink-0"
              style={{ background: C.green, color: "#000" }}>
              <Check size={15} /> Confirmar listo para facturar
            </button>
          )}
        </div>
      )}
      {ev.confirmado && !ev.facturado && (
        <div className="rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2 justify-between flex-wrap"
          style={{ background: `${C.green}12`, border: `1px solid ${C.green}40` }}>
          <div className="flex items-center gap-2 text-sm" style={{ color: C.green }}>
            <CheckCircle size={15} />
            <span className="font-medium">Confirmado</span>
            <span className="text-xs" style={{ color: C.dim }}>— pendiente de facturación</span>
          </div>
          {perms.eventoConfirmar && (
            <button onClick={() => { if (confirm("¿Volver a modo borrador?")) onUpdate({ confirmado: false, confirmadoAt: null }); }}
              className="text-[11px] px-2 py-1 rounded hover:opacity-80" style={{ color: C.dim, border: `1px solid ${C.border}` }}>
              Deshacer confirmación
            </button>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <MensajesEquipo ev={ev} usuario={usuario} onUpdate={onUpdate} />

        <ProduccionCard ev={ev} onUpdate={onUpdate} perms={perms} eventos={eventos} />

        <FacturacionCard ev={ev} onUpdate={onUpdate} perms={perms} clientes={clientes} onSaveCliente={onSaveCliente} />

        <PagosCard ev={ev} onUpdate={onUpdate} onUpdateEvento={onUpdateEvento} perms={perms} eventos={eventos} />

        <Card titulo="Estado administrativo" icon={<DollarSign size={15} color={C.gold} />}>
          <p className="text-xs mb-1" style={{ color: C.dim }}>
            {perms.eventoFacturar
              ? "Editable solo por administración una vez creado el evento."
              : "Solo administración / contabilidad puede modificar este estado."}
          </p>
          <Toggle checked={ev.facturado} onChange={(v) => onUpdate({ facturado: v, ...(v ? { facturadoAt: new Date().toISOString() } : { facturadoAt: null }) })} label="Facturado" disabled={!perms.eventoFacturar} />
          <Toggle checked={ev.comprobantePago} onChange={(v) => onUpdate({ comprobantePago: v, ...(v ? { comprobantePagoAt: new Date().toISOString() } : { comprobantePagoAt: null }) })} label="Comprobante de pago adjunto" disabled={!perms.eventoFacturar} />
          <Toggle checked={ev.facturadoTotal} onChange={(v) => onUpdate({ facturadoTotal: v })} label="Facturado total" disabled={!perms.eventoFacturar} />
          <p className="text-[11px] mt-2" style={{ color: C.dim }}>
            Los marcadores se actualizan automáticamente al subir archivos en la sección de abajo.
          </p>
        </Card>

        {perms.archivos ? (
          <Archivos ev={ev} onUpdate={onUpdate} />
        ) : perms.archivosVer ? (
          <Archivos ev={ev} onUpdate={onUpdate} readOnly />
        ) : (
          <div className="sm:col-span-2 rounded-xl p-4 flex items-center gap-2 text-xs"
               style={{ background: C.panel, border: `1px dashed ${C.border}`, color: C.dim }}>
            <Lock size={14} color={C.dim} />
            Los archivos (facturas y comprobantes) los administra el área de contabilidad.
          </div>
        )}

        <EquipoCard ev={ev} onUpdate={onUpdate} perms={perms} personas={personas} categorias={categorias} sectores={sectores} eventos={eventos} />

        <DireccionCard ev={ev} onUpdate={onUpdate} perms={perms} />

        <EquipoExternoCard ev={ev} onUpdate={onUpdate} perms={perms} />

        <PartesDetalle ev={ev} onUpdate={onUpdate} perms={perms} eventos={eventos} />

        {ev.observaciones && (
          <Card titulo="Observaciones" icon={<FileText size={15} color={C.dim} />} full>
            <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: C.text }}>{ev.observaciones}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

/* ====================== PARTES DEL PROYECTO (edición inline desde detalle) ====================== */
function PartesDetalle({ ev, onUpdate, perms, eventos = [] }) {
  const [editandoIdx, setEditandoIdx] = useState(null);
  const [fechaInput, setFechaInput] = useState("");
  const [partesTmp, setPartesTmp] = useState(null);

  const tiposPartes = partesDeModalidad(ev.modalidadRodaje);
  const partes = useMemo(() => {
    const existentes = Array.isArray(ev.partes) ? ev.partes : [];
    return tiposPartes.map((tipo) => {
      const ex = existentes.find((p) => p.tipo === tipo);
      return ex || { tipo, fechas: [] };
    });
  }, [ev.partes, tiposPartes]);

  const display = partesTmp || partes;
  const total = totalDias(display, ev.modalidadRodaje);
  const canEdit = perms?.eventoEditar;

  const startEdit = (idx) => {
    setEditandoIdx(idx);
    setPartesTmp(partes.map((p) => ({ ...p, fechas: [...(p.fechas || [])] })));
    setFechaInput("");
  };
  const cancelEdit = () => { setEditandoIdx(null); setPartesTmp(null); setFechaInput(""); };

  const estudiosEvento = normEstudio(ev.estudio);

  const toggleEstudioFecha = (fecha, est) => {
    setPartesTmp((prev) => prev.map((p, i) => {
      if (i !== editandoIdx) return p;
      const map = { ...(p.estudiosXFecha || {}) };
      const arr = map[fecha] || [];
      map[fecha] = arr.includes(est) ? arr.filter((s) => s !== est) : [...arr, est];
      return { ...p, estudiosXFecha: map };
    }));
  };

  const addFecha = () => {
    if (!fechaInput || editandoIdx === null) return;
    setPartesTmp((prev) => prev.map((p, i) => {
      if (i !== editandoIdx) return p;
      if ((p.fechas || []).includes(fechaInput)) return p;
      const map = { ...(p.estudiosXFecha || {}) };
      map[fechaInput] = estudiosEvento.length > 0 ? [...estudiosEvento] : [];
      return { ...p, fechas: [...(p.fechas || []), fechaInput].sort(), estudiosXFecha: map };
    }));
    setFechaInput("");
  };
  const delFecha = (fecha) => {
    setPartesTmp((prev) => prev.map((p, i) => {
      if (i !== editandoIdx) return p;
      const map = { ...(p.estudiosXFecha || {}) };
      delete map[fecha];
      return { ...p, fechas: (p.fechas || []).filter((d) => d !== fecha), estudiosXFecha: map };
    }));
  };
  const guardar = () => {
    const allFechas = partesTmp.flatMap((p) => p.fechas || []).filter(Boolean).sort();
    // Check studio conflicts
    const tmpEv = { ...ev, partes: partesTmp, fecha: allFechas.length > 0 ? allFechas[0] : "" };
    const miMapa = getEstudiosPorFecha(tmpEv);
    const conflictos = [];
    for (const [fecha, misEst] of miMapa) {
      for (const otroEv of eventos) {
        if (otroEv.id === ev.id) continue;
        const otroMapa = getEstudiosPorFecha(otroEv);
        const otrosEst = otroMapa.get(fecha);
        if (!otrosEst) continue;
        for (const est of misEst) {
          if (otrosEst.has(est)) conflictos.push({ fecha, estudio: est, evento: otroEv.nombre || "Sin nombre" });
        }
      }
    }
    if (conflictos.length > 0) {
      const lista = conflictos.map((c) => `• Est. ${c.estudio} el ${fmtFecha(c.fecha)} — "${c.evento}"`).join("\n");
      if (!confirm(`El estudio ya está ocupado para otro evento ese día:\n\n${lista}\n\n¿Guardar de todos modos?`)) return;
    }
    onUpdate({ partes: partesTmp, fecha: allFechas.length > 0 ? allFechas[0] : "" });
    setEditandoIdx(null); setPartesTmp(null); setFechaInput("");
  };

  if (total === 0 && !canEdit) return null;

  return (
    <Card titulo="Partes del proyecto" icon={<Clock size={15} color={C.amber} />} full>
      <div className={`grid grid-cols-2 sm:grid-cols-3 ${tiposPartes.length > 3 ? "md:grid-cols-5" : ""} gap-2`}>
        {display.map((parte, idx) => {
          const isEditing = editandoIdx === idx;
          const fechas = parte.fechas || [];
          return (
            <div key={parte.tipo} className="rounded-lg p-2.5 flex flex-col gap-1.5"
              style={{ background: isEditing ? `${C.amber}0d` : C.panel2, border: `1px solid ${isEditing ? C.amber + "55" : C.border}`, transition: "border-color 0.15s" }}>
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold leading-tight" style={{ color: C.amber }}>{parte.tipo}</div>
                {canEdit && editandoIdx === null && (
                  <button type="button" onClick={() => startEdit(idx)} title="Editar fechas"
                    className="p-1 rounded flex items-center gap-0.5 hover:opacity-80"
                    style={{ background: `${C.amber}22`, border: `1px solid ${C.amber}50`, color: C.amber }}>
                    <Pencil size={11} />
                  </button>
                )}
              </div>
              {/* Chips */}
              <div className="grid gap-1 flex-1">
                {fechas.length === 0 && !isEditing && (
                  <span className="text-[10px]" style={{ color: C.dim }}>Sin fechas</span>
                )}
                {fechas.map((fecha) => {
                  const estDelDia = (parte.estudiosXFecha || {})[fecha] || [];
                  const estTag = estudiosEvento.length >= 2 && estDelDia.length > 0
                    ? ` · ${estDelDia.map((s) => `E${s}`).join("+")}`
                    : "";
                  return isEditing ? (
                    <div key={fecha} className="flex items-center gap-1 flex-wrap">
                      <button type="button" onClick={() => delFecha(fecha)}
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{ background: `${C.rose}22`, border: `1px solid ${C.rose}55`, color: C.rose }} title="Quitar">
                        {fmtFecha(fecha)} <X size={8} />
                      </button>
                      {estudiosEvento.length >= 2 && estudiosEvento.map((est) => {
                        const activo = estDelDia.includes(est);
                        return (
                          <button key={est} type="button" onClick={() => toggleEstudioFecha(fecha, est)}
                            className="text-[9px] px-1 py-0.5 rounded transition-colors"
                            style={{ background: activo ? EST_COLORS[est] || C.gold : C.panel, color: activo ? "#000" : C.dim, border: `1px solid ${activo ? (EST_COLORS[est] || C.gold) : C.border}` }}>
                            E{est}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span key={fecha} className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                      style={{ background: `${C.amber}18`, color: C.text }}>
                      {fmtFecha(fecha)}{estTag}
                    </span>
                  );
                })}
              </div>
              {/* Input agregar (solo editando) */}
              {isEditing && (
                <div className="flex gap-1">
                  <input type="date" value={fechaInput} onChange={(e) => setFechaInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addFecha()}
                    className="flex-1 min-w-0 text-[11px] rounded px-1.5 py-1 outline-none"
                    style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.text }} />
                  <button type="button" onClick={addFecha}
                    className="px-2 py-1 rounded" style={{ background: C.amber, color: C.onGold }} title="Agregar">
                    <Plus size={12} />
                  </button>
                </div>
              )}
              {/* Footer */}
              {isEditing ? (
                <div className="flex gap-1">
                  <button type="button" onClick={guardar}
                    className="flex-1 text-[11px] font-semibold px-2 py-1 rounded flex items-center justify-center gap-1"
                    style={{ background: C.green, color: "#000" }}>
                    <Check size={11} /> Guardar
                  </button>
                  <button type="button" onClick={cancelEdit}
                    className="px-2 py-1 rounded" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                    <X size={11} />
                  </button>
                </div>
              ) : (
                fechas.length > 0 && (
                  <div className="text-[11px] font-mono" style={{ color: C.dim }}>
                    {fechas.length} {fechas.length === 1 ? "día" : "días"}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
      {total > 0 && (
        <div className="flex items-center gap-2 pt-2 mt-1" style={{ borderTop: `1px solid ${C.border}` }}>
          <Clock size={13} color={C.amber} />
          <span className="text-sm font-semibold" style={{ color: C.amber }}>
            Total: {total} {total === 1 ? "día" : "días"} de producción
          </span>
        </div>
      )}
    </Card>
  );
}

/* ====================== CARDS EDITABLES DEL DETALLE ====================== */

function EditCardBtn({ onClick }) {
  return (
    <button type="button" onClick={onClick} title="Editar"
      className="p-1 rounded flex items-center gap-1 text-[11px] hover:opacity-80"
      style={{ background: `${C.amber}22`, border: `1px solid ${C.amber}50`, color: C.amber }}>
      <Pencil size={11} /> Editar
    </button>
  );
}

function EditCardFooter({ onSave, onCancel }) {
  return (
    <div className="flex gap-2 pt-1" style={{ borderTop: `1px solid ${C.border}` }}>
      <button type="button" onClick={onSave}
        className="flex-1 text-sm font-semibold px-3 py-1.5 rounded flex items-center justify-center gap-1.5"
        style={{ background: C.green, color: "#000" }}>
        <Check size={13} /> Guardar
      </button>
      <button type="button" onClick={onCancel}
        className="px-3 py-1.5 rounded text-sm"
        style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
        Cancelar
      </button>
    </div>
  );
}

function ProduccionCard({ ev, onUpdate, perms, eventos = [] }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({});
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const startEdit = () => {
    setF({
      fecha: ev.fecha || "", categoria: ev.categoria || "",
      estudio: normEstudio(ev.estudio), modalidadRodaje: ev.modalidadRodaje || "",
      tipoProd: ev.tipoProd || "",
      trackeo: ev.trackeo || "", equipamiento: !!ev.equipamiento,
      equipamientoDetalle: ev.equipamientoDetalle || "",
    });
    setEditando(true);
  };

  const toggleEstudio = (est) => {
    setF((p) => {
      const arr = p.estudio || [];
      return { ...p, estudio: arr.includes(est) ? arr.filter((s) => s !== est) : [...arr, est] };
    });
  };

  return (
    <Card titulo="Producción" icon={<Camera size={15} color={C.gold} />}
      action={perms?.eventoEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Fecha</label>
            <Input type="date" value={f.fecha} onChange={(v) => set("fecha", v)} /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Categoría</label>
            <Select value={f.categoria} onChange={(v) => set("categoria", v)} options={CATEGORIAS} placeholder="Elegir" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Modalidad de rodaje</label>
            <Select value={f.modalidadRodaje} onChange={(v) => { set("modalidadRodaje", v); if (v && v !== "En estudio") set("estudio", []); }} options={MODALIDAD_RODAJE} placeholder="Elegir" /></div>
          {(!f.modalidadRodaje || f.modalidadRodaje === "En estudio") && (
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Estudios (se puede elegir más de uno)</label>
            <div className="flex flex-wrap gap-1.5">
              {ESTUDIOS.map((est) => {
                const sel = (f.estudio || []).includes(est);
                return (
                  <button key={est} type="button" onClick={() => toggleEstudio(est)}
                    className="text-sm px-3 py-1.5 rounded-md transition-colors"
                    style={{ background: sel ? C.gold : C.panel2, color: sel ? C.onGold : C.dim, border: `1px solid ${sel ? C.gold : C.border}` }}>
                    Est. {est}
                  </button>
                );
              })}
            </div></div>
          )}
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Tipo de producción</label>
            <Select value={f.tipoProd} onChange={(v) => set("tipoProd", v)} options={TIPO_PROD} placeholder="Elegir" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Trackeo</label>
            <Select value={f.trackeo} onChange={(v) => set("trackeo", v)} options={TRACKEO} placeholder="Elegir" /></div>
          <Toggle checked={f.equipamiento} onChange={(v) => set("equipamiento", v)} label="Equipamiento" />
          {f.equipamiento && (
            <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Detalle equipamiento</label>
              <Input value={f.equipamientoDetalle} onChange={(v) => set("equipamientoDetalle", v)} placeholder="Cámaras, LED wall…" /></div>
          )}
          <EditCardFooter onSave={() => {
            const tmpEv = { ...ev, ...f };
            const miMapa = getEstudiosPorFecha(tmpEv);
            const conflictos = [];
            for (const [fecha, misEst] of miMapa) {
              for (const otroEv of eventos) {
                if (otroEv.id === ev.id) continue;
                const otroMapa = getEstudiosPorFecha(otroEv);
                const otrosEst = otroMapa.get(fecha);
                if (!otrosEst) continue;
                for (const est of misEst) {
                  if (otrosEst.has(est)) conflictos.push({ fecha, estudio: est, evento: otroEv.nombre || "Sin nombre" });
                }
              }
            }
            if (conflictos.length > 0) {
              const lista = conflictos.map((c) => `• Est. ${c.estudio} el ${fmtFecha(c.fecha)} — "${c.evento}"`).join("\n");
              if (!confirm(`El estudio ya está ocupado para otro evento ese día:\n\n${lista}\n\n¿Guardar de todos modos?`)) return;
            }
            onUpdate(f); setEditando(false);
          }} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          <Dato k="Fecha" v={fmtFecha(ev.fecha)} mono />
          <Dato k="Categoría" v={ev.categoria || "—"} />
          <Dato k="Estudios" v={estudioLabel(ev.estudio)} />
          <Dato k="Modalidad" v={ev.modalidadRodaje || "—"} />
          <Dato k="Tipo" v={ev.tipoProd || "—"} />
          <Dato k="Trackeo" v={ev.trackeo || "—"} />
          {ev.equipamiento && ev.equipamientoDetalle && <Dato k="Equipamiento" v={ev.equipamientoDetalle} />}
        </>
      )}
    </Card>
  );
}

function PagosCard({ ev, onUpdate, onUpdateEvento, perms, eventos = [] }) {
  const editable = !!perms?.eventoFacturar;
  const hoyISO = new Date().toISOString().slice(0, 10);
  const [nuevo, setNuevo] = useState({ fecha: hoyISO, monto: "", medio: "", nota: "" });
  const [imputando, setImputando] = useState(false);
  const pagos = Array.isArray(ev.pagos) ? ev.pagos : [];
  const cobrado = montoCobrado(ev);
  const total = totalFacturable(ev);
  const saldo = saldoEvento(ev);
  const estado = estadoCobro(ev);
  const mon = ev.moneda || "ARS";

  // Contexto del cliente: excedentes ("a favor") y pendientes en OTROS proyectos
  // del mismo cliente y misma moneda, para el trackeo de dinero entre proyectos.
  let otrosDebe = 0, otrosAFavor = 0;
  if (ev.clienteId) {
    eventos.forEach((e) => {
      if (e.id === ev.id || e.clienteId !== ev.clienteId) return;
      if ((e.moneda || "ARS") !== mon) return;
      const s = saldoEvento(e);
      if (s > 0.005) otrosDebe += s;
      else if (s < -0.005) otrosAFavor += -s;
    });
  }

  const estadoInfo = {
    sin_cobrar: { label: "Sin cobrar", color: C.rose },
    parcial: { label: "Cobrado parcial", color: C.amber },
    cobrado: { label: "Cobrado total", color: C.green },
  }[estado];

  const agregar = () => {
    const monto = Number(nuevo.monto);
    if (!monto || monto <= 0) { alert("Ingresá un monto válido."); return; }
    const pago = { id: crypto.randomUUID(), fecha: nuevo.fecha || hoyISO, monto, medio: nuevo.medio || "", nota: nuevo.nota || "" };
    onUpdate({ pagos: [...pagos, pago] });
    setNuevo({ fecha: hoyISO, monto: "", medio: "", nota: "" });
  };
  const quitar = (id) => { if (confirm("¿Borrar este pago?")) onUpdate({ pagos: pagos.filter((p) => p.id !== id) }); };

  // Imputa el excedente ("a favor") de otros proyectos del cliente a este saldo pendiente.
  // Deja registro: pago negativo en el proyecto origen y positivo acá.
  const imputar = async () => {
    const aImputar = Math.min(saldo, otrosAFavor);
    if (aImputar <= 0.005) return;
    if (!confirm(`¿Imputar ${fmtMoneda(aImputar, mon)} a favor de otros proyectos a este saldo pendiente?`)) return;
    setImputando(true);
    try {
      const fuentes = eventos
        .filter((e) => e.id !== ev.id && e.clienteId === ev.clienteId && (e.moneda || "ARS") === mon && saldoEvento(e) < -0.005)
        .map((e) => ({ e, disp: -saldoEvento(e) }))
        .sort((a, b) => (a.e.fecha || "").localeCompare(b.e.fecha || ""));
      let restante = aImputar;
      for (const { e, disp } of fuentes) {
        if (restante <= 0.005) break;
        const take = Math.min(disp, restante);
        const pagosOrigen = [...(Array.isArray(e.pagos) ? e.pagos : []), {
          id: crypto.randomUUID(), fecha: hoyISO, monto: -take, medio: "Imputación",
          nota: `Imputado a "${ev.nombre}"`,
        }];
        await onUpdateEvento(e.id, { pagos: pagosOrigen });
        restante -= take;
      }
      const imputado = aImputar - restante;
      if (imputado > 0.005) {
        await onUpdate({ pagos: [...pagos, {
          id: crypto.randomUUID(), fecha: hoyISO, monto: imputado, medio: "Imputación",
          nota: "Imputación de saldo a favor de otro proyecto",
        }] });
      }
    } catch (e) {
      console.error(e);
      alert("No se pudo imputar el saldo: " + e.message);
    } finally {
      setImputando(false);
    }
  };

  return (
    <Card titulo="Cobros / Pagos recibidos" icon={<Receipt size={15} color={C.green} />}>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: `${estadoInfo.color}1e`, color: estadoInfo.color, border: `1px solid ${estadoInfo.color}55` }}>
          {estadoInfo.label}
        </span>
      </div>
      <Dato k="Total facturable" v={fmtMoneda(total, mon)} mono />
      <Dato k="Cobrado" v={fmtMoneda(cobrado, mon)} mono accent />
      <Dato k={saldo > 0.005 ? "Saldo pendiente" : saldo < -0.005 ? "A favor del cliente" : "Saldo"} v={fmtMoneda(Math.abs(saldo), mon)} mono />

      {saldo < -0.005 && otrosDebe > 0.005 && (
        <p className="text-[10px] leading-snug rounded-md px-2 py-1.5" style={{ background: `${C.cyan}12`, color: C.dim, border: `1px solid ${C.cyan}33` }}>
          Este cliente tiene <span style={{ color: C.amber }}>{fmtMoneda(otrosDebe, mon)} pendiente</span> en otro proyecto. El excedente de acá puede imputarse a ese saldo.
        </p>
      )}
      {saldo > 0.005 && otrosAFavor > 0.005 && (
        <div className="rounded-md px-2 py-1.5" style={{ background: `${C.green}12`, border: `1px solid ${C.green}33` }}>
          <p className="text-[10px] leading-snug" style={{ color: C.dim }}>
            El cliente tiene <span style={{ color: C.green }}>{fmtMoneda(otrosAFavor, mon)} a favor</span> en otro proyecto, imputable a este saldo pendiente.
          </p>
          {editable && (
            <button onClick={imputar} disabled={imputando}
              className="mt-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 disabled:opacity-50"
              style={{ background: C.green, color: "#04120b" }}>
              <Check size={12} /> {imputando ? "Imputando…" : `Imputar ${fmtMoneda(Math.min(saldo, otrosAFavor), mon)}`}
            </button>
          )}
        </div>
      )}

      {pagos.length > 0 && (
        <div className="grid gap-1.5 mt-2">
          {pagos.slice().sort((a, b) => (a.fecha || "").localeCompare(b.fecha || "")).map((p) => (
            <div key={p.id} className="flex items-center gap-2 text-xs px-2.5 py-2 rounded" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <DollarSign size={13} color={C.green} className="shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-mono" style={{ color: C.text }}>{fmtMoneda(Number(p.monto) || 0, mon)}</div>
                <div className="text-[10px]" style={{ color: C.dim }}>
                  {fmtFecha(p.fecha)}{p.medio ? ` · ${p.medio}` : ""}{p.nota ? ` · ${p.nota}` : ""}
                </div>
              </div>
              {editable && <IconBtn onClick={() => quitar(p.id)} title="Borrar" danger><Trash2 size={13} /></IconBtn>}
            </div>
          ))}
        </div>
      )}

      {editable ? (
        <div className="mt-3 rounded-lg p-2.5" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
          <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Registrar pago</span>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div><label className="text-[10px] block mb-1" style={{ color: C.dim }}>Fecha</label>
              <Input type="date" value={nuevo.fecha} onChange={(v) => setNuevo((p) => ({ ...p, fecha: v }))} /></div>
            <div><label className="text-[10px] block mb-1" style={{ color: C.dim }}>Monto ({mon})</label>
              <Input type="number" min="0" value={nuevo.monto} onChange={(v) => setNuevo((p) => ({ ...p, monto: v }))} placeholder="0" /></div>
            <div><label className="text-[10px] block mb-1" style={{ color: C.dim }}>Medio</label>
              <Input value={nuevo.medio} onChange={(v) => setNuevo((p) => ({ ...p, medio: v }))} placeholder="Transferencia…" /></div>
            <div><label className="text-[10px] block mb-1" style={{ color: C.dim }}>Nota</label>
              <Input value={nuevo.nota} onChange={(v) => setNuevo((p) => ({ ...p, nota: v }))} placeholder="Opcional" /></div>
          </div>
          <button onClick={agregar} className="w-full mt-2 text-xs font-medium px-3 py-2 rounded-md flex items-center justify-center gap-1.5" style={{ background: C.gold, color: C.onGold }}>
            <Plus size={13} /> Agregar pago
          </button>
        </div>
      ) : (
        pagos.length === 0 && <p className="text-xs mt-2" style={{ color: C.dim }}>No hay pagos registrados todavía.</p>
      )}
    </Card>
  );
}

function FacturacionCard({ ev, onUpdate, perms, clientes = [], onSaveCliente }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({});
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const startEdit = () => {
    const cant = Number(ev.cantFacturas) || 1;
    const desg = Array.isArray(ev.facturasDesglose) && ev.facturasDesglose.length > 0
      ? ev.facturasDesglose
      : cant > 1
        ? Array.from({ length: cant }, () => ({ montoM1: "", montoM2: "" }))
        : [];
    setF({
      distribucion: ev.distribucion || "M1", moneda: ev.moneda || "ARS",
      clienteId: ev.clienteId || "", razonSocial: ev.razonSocial || "", montoM1: ev.montoM1 ?? "",
      montoM2: ev.montoM2 ?? "", cantFacturas: ev.cantFacturas ?? "",
      facturasDesglose: desg, tipoCambio: ev.tipoCambio ?? "",
      medioPago: ev.medioPago || "", formaPago: ev.formaPago || "",
      cuotasPago: Array.isArray(ev.cuotasPago) ? ev.cuotasPago.map((c) => ({ ...c })) : [],
    });
    setEditando(true);
  };

  // Cliente: al elegir uno del desplegable se autocompleta razón social/CUIT.
  const seleccionarCliente = (id) => {
    if (id === "__nuevo") { set("clienteId", ""); return; }
    const c = clientes.find((x) => x.id === id);
    if (!c) { set("clienteId", ""); return; }
    setF((p) => ({ ...p, clienteId: c.id, razonSocial: c.razonSocial || "", cuit: c.cuit || p.cuit }));
  };

  const agregarCuota = () => {
    setF((p) => ({
      ...p,
      cuotasPago: [...(p.cuotasPago || []), { id: crypto.randomUUID(), label: "", dias: "", fecha: "", monto: "" }],
    }));
  };
  const setCuota = (idx, campo, val) => {
    setF((p) => {
      const arr = [...(p.cuotasPago || [])];
      arr[idx] = { ...arr[idx], [campo]: val };
      // días y fecha fija son mutuamente excluyentes
      if (campo === "fecha" && val) arr[idx].dias = "";
      if (campo === "dias" && val) arr[idx].fecha = "";
      return { ...p, cuotasPago: arr };
    });
  };
  const quitarCuota = (idx) => {
    setF((p) => ({ ...p, cuotasPago: (p.cuotasPago || []).filter((_, i) => i !== idx) }));
  };

  const onCantFacturasChange = (v) => {
    const n = Number(v) || 0;
    set("cantFacturas", v);
    if (n > 1) {
      setF((p) => {
        const prev = p.facturasDesglose || [];
        const arr = Array.from({ length: n }, (_, i) => prev[i] || { montoM1: "", montoM2: "" });
        return { ...p, facturasDesglose: arr };
      });
    } else {
      set("facturasDesglose", []);
    }
  };

  const setDesglose = (idx, campo, val) => {
    setF((p) => {
      const arr = [...(p.facturasDesglose || [])];
      arr[idx] = { ...arr[idx], [campo]: val };
      return { ...p, facturasDesglose: arr };
    });
  };

  const guardarFact = async () => {
    const data = { ...f };
    const cant = Number(data.cantFacturas) || 0;
    if (cant > 1 && data.facturasDesglose?.length > 0) {
      const sumM1 = data.facturasDesglose.reduce((s, d) => s + (Number(d.montoM1) || 0), 0);
      const sumM2 = data.facturasDesglose.reduce((s, d) => s + (Number(d.montoM2) || 0), 0);
      data.montoM1 = String(sumM1);
      data.montoM2 = String(sumM2);
    } else {
      data.facturasDesglose = [];
    }
    // Descarta cuotas vacías (sin etiqueta ni fecha/días cargados)
    data.cuotasPago = (data.cuotasPago || []).filter((c) => c.label?.trim() || c.dias || c.fecha);
    // Cliente nuevo escrito a mano: se guarda en la base para futuros eventos.
    if (!data.clienteId && data.razonSocial?.trim() && onSaveCliente && perms?.clienteCrear) {
      try {
        const nuevo = await onSaveCliente({ razonSocial: data.razonSocial.trim(), cuit: data.cuit || ev.cuit || "" });
        if (nuevo?.id) data.clienteId = nuevo.id;
      } catch (e) {
        console.error("No se pudo guardar el cliente nuevo:", e);
      }
    }
    onUpdate(data);
    setEditando(false);
  };

  const cantNum = Number(f.cantFacturas) || 0;
  const usaDesglose = cantNum > 1;

  return (
    <Card titulo="Facturación" icon={<DollarSign size={15} color={C.green} />}
      action={perms?.facturacionEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Distribución</label>
            <SelectKV value={f.distribucion} onChange={(v) => set("distribucion", v)} options={DISTRIBUCION_OPCIONES} /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Moneda</label>
            <Select value={f.moneda} onChange={(v) => set("moneda", v)} options={MONEDAS} /></div>
          {f.moneda === "USD" && (
            <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Tipo de cambio USD → ARS</label>
              <Input type="number" value={f.tipoCambio} onChange={(v) => set("tipoCambio", v)} placeholder="Ej: 1200" />
              <span className="text-[10px] mt-1 block" style={{ color: C.dim }}>Valor del dólar en pesos al momento del evento</span></div>
          )}
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Cliente</label>
            <select
              value={f.clienteId || "__nuevo"}
              onChange={(e) => seleccionarCliente(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: f.clienteId ? C.text : C.dim, colorScheme: "dark" }}>
              <option value="__nuevo" style={{ background: C.panel2, color: C.dim }}>➕ Otro / nuevo cliente (escribir a mano)</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id} style={{ background: C.panel2, color: C.text }}>
                  {c.razonSocial}{c.cuit ? ` — CUIT ${c.cuit}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Razón social</label>
            <Input value={f.razonSocial} onChange={(v) => set("razonSocial", v)} placeholder="Razón social…" />
            {!f.clienteId && (
              <span className="text-[10px] mt-1 block" style={{ color: C.dim }}>
                Si el cliente no está en la lista, escribilo acá: se guarda solo para futuros eventos.
              </span>
            )}</div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Cant. facturas</label>
            <Input type="number" value={f.cantFacturas} onChange={onCantFacturasChange} placeholder="1" min="1" /></div>

          {/* Montos: si hay más de 1 factura, desglose por factura */}
          {usaDesglose ? (
            <div className="grid gap-2">
              <p className="text-[10px]" style={{ color: C.dim }}>Ingresá el monto de cada factura:</p>
              {(f.facturasDesglose || []).map((d, idx) => (
                <div key={idx} className="rounded-lg p-2.5" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                  <span className="text-[11px] font-semibold block mb-1.5" style={{ color: C.amber }}>Factura {idx + 1}</span>
                  <div className="grid gap-1.5">
                    {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] w-20 shrink-0" style={{ color: C.dim }}>M1 (neto)</span>
                        <Input type="number" value={d.montoM1} onChange={(v) => setDesglose(idx, "montoM1", v)} placeholder="0" />
                      </div>
                    )}
                    {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] w-20 shrink-0" style={{ color: C.dim }}>M2 (efect.)</span>
                        <Input type="number" value={d.montoM2} onChange={(v) => setDesglose(idx, "montoM2", v)} placeholder="0" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                <>
                  <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Monto M1 (neto)</label>
                    <Input type="number" value={f.montoM1} onChange={(v) => set("montoM1", v)} placeholder="0" /></div>
                </>
              )}
              {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Monto M2 (efectivo)</label>
                  <Input type="number" value={f.montoM2} onChange={(v) => set("montoM2", v)} placeholder="0" /></div>
              )}
            </>
          )}

          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Medio de pago</label>
            <Input value={f.medioPago} onChange={(v) => set("medioPago", v)} placeholder="Transferencia, efectivo…" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Forma de pago</label>
            <Input value={f.formaPago} onChange={(v) => set("formaPago", v)} placeholder="Contado, 30 días, 2 semanas…" />
            <span className="text-[10px] mt-1 block" style={{ color: C.dim }}>Escribí los días/semanas/meses para activar alertas de vencimiento (ej: 30 días, 2 semanas, 1 mes)</span></div>

          <div className="rounded-lg p-2.5 mt-1" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
            <span className="text-[10px] font-semibold uppercase tracking-wide block mb-2" style={{ color: C.dim }}>
              Cronograma de pagos / facturación
            </span>
            <div className="grid gap-2">
              {(f.cuotasPago || []).map((c, idx) => (
                <div key={c.id || idx} className="rounded-md p-2" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <Input value={c.label} onChange={(v) => setCuota(idx, "label", v)} placeholder="Ej: Anticipo, Saldo…" />
                    <IconBtn onClick={() => quitarCuota(idx)} title="Quitar" danger><X size={14} /></IconBtn>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Días desde el evento</label>
                      <Input type="number" value={c.dias} onChange={(v) => setCuota(idx, "dias", v)} placeholder="Ej: 0, 30…" />
                    </div>
                    <div>
                      <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>o fecha fija</label>
                      <Input type="date" value={c.fecha} onChange={(v) => setCuota(idx, "fecha", v)} />
                    </div>
                  </div>
                  <div className="mt-1.5">
                    <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Monto (opcional)</label>
                    <Input type="number" value={c.monto} onChange={(v) => setCuota(idx, "monto", v)} placeholder="0" />
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={agregarCuota} className="w-full mt-2 text-xs font-medium px-3 py-1.5 rounded-md flex items-center justify-center gap-1.5"
              style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.gold }}>
              <Plus size={13} /> Agregar cuota
            </button>
            <span className="text-[10px] mt-1.5 block" style={{ color: C.dim }}>
              Cargá cada hito por separado (ej: "Anticipo" a 0 días, "Saldo" a 30 días) para que el detalle muestre las fechas de pago o facturación de cada uno.
            </span>
          </div>

          <EditCardFooter onSave={guardarFact} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          <Dato k="Distribución" v={empresaLabel(ev.distribucion)} />
          <Dato k="Moneda" v={ev.moneda || "ARS"} />
          {ev.moneda === "USD" && tipoCambio(ev) > 0 && (
            <Dato k="Tipo de cambio" v={`1 USD = ${fmtMoneda(tipoCambio(ev), "ARS")}`} mono />
          )}
          <Dato k="Razón social" v={ev.razonSocial || "—"} />
          {ev.cuit && <Dato k="CUIT" v={ev.cuit} mono />}
          {/* Desglose por factura si hay más de 1 */}
          {Array.isArray(ev.facturasDesglose) && ev.facturasDesglose.length > 1 && (
            <div className="rounded-lg p-2.5 grid gap-1" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Desglose por factura</span>
              {ev.facturasDesglose.map((d, idx) => (
                <div key={idx} className="flex items-center justify-between text-[12px]">
                  <span style={{ color: C.dim }}>Factura {idx + 1}</span>
                  <span className="font-mono" style={{ color: C.text }}>
                    {(ev.distribucion === "M1" || ev.distribucion === "MIXTO") && `M1: ${fmtMoneda(Number(d.montoM1) || 0, ev.moneda)}`}
                    {ev.distribucion === "MIXTO" && " · "}
                    {(ev.distribucion === "M2" || ev.distribucion === "MIXTO") && `M2: ${fmtMoneda(Number(d.montoM2) || 0, ev.moneda)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
          {(ev.distribucion === "M1" || ev.distribucion === "MIXTO") && (
            <><Dato k="Monto M1 (neto)" v={fmtMoneda(montoM1(ev), ev.moneda)} mono />
              <Dato k="Monto M1 + IVA" v={fmtMoneda(montoM1(ev) * 1.21, ev.moneda)} mono accent /></>
          )}
          {(ev.distribucion === "M2" || ev.distribucion === "MIXTO") && (
            <Dato k="Monto M2 (efectivo)" v={fmtMoneda(montoM2(ev), ev.moneda)} mono />
          )}
          <Dato k="Total facturable" v={fmtMoneda(totalFacturable(ev), ev.moneda)} mono accent />
          {ev.moneda === "USD" && tipoCambio(ev) > 0 && (
            <Dato k="Equiv. ARS" v={fmtMoneda(totalFacturable(ev) * tipoCambio(ev), "ARS")} mono />
          )}
          <Dato k="Cant. facturas" v={ev.cantFacturas || "—"} />
          <Dato k="Medio de pago" v={ev.medioPago || "—"} />
          <Dato k="Forma de pago" v={ev.formaPago || "—"} />
          {(() => {
            const d = diasVencimientoPago(ev);
            if (d === null) return null;
            if (d < 0) return (
              <div className="sm:col-span-2 mt-1 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold"
                style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}40`, color: C.rose }}>
                <AlertTriangle size={14} /> Pago vencido hace {Math.abs(d)} días — contactar al cliente
              </div>
            );
            if (d <= 7) return (
              <div className="sm:col-span-2 mt-1 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold"
                style={{ background: `${C.amber}1a`, border: `1px solid ${C.amber}40`, color: C.amber }}>
                <Clock size={14} /> El pago vence en {d} día{d !== 1 ? "s" : ""}
              </div>
            );
            return null;
          })()}
          {Array.isArray(ev.cuotasPago) && ev.cuotasPago.length > 0 && (
            <div className="sm:col-span-2 rounded-lg p-2.5 grid gap-1.5 mt-1" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.dim }}>Cronograma de pagos / facturación</span>
              {ev.cuotasPago
                .slice()
                .sort((a, b) => {
                  const fa = fechaCuota(ev, a), fb = fechaCuota(ev, b);
                  return (fa?.getTime() ?? 0) - (fb?.getTime() ?? 0);
                })
                .map((c, idx) => {
                  const fecha = fechaCuota(ev, c);
                  const d = diasParaCuota(ev, c);
                  const vencida = d !== null && d < 0;
                  const proxima = d !== null && d >= 0 && d <= 7;
                  return (
                    <div key={c.id || idx} className="flex items-center justify-between gap-2 text-[12px]">
                      <span style={{ color: C.text }}>{c.label || "Cuota"}{c.monto ? ` · ${fmtMoneda(Number(c.monto) || 0, ev.moneda)}` : ""}</span>
                      <span className="font-mono flex items-center gap-1.5" style={{ color: vencida ? C.rose : proxima ? C.amber : C.dim }}>
                        {fecha ? fmtFecha(fecha.toISOString().slice(0, 10)) : "—"}
                        {vencida && <AlertTriangle size={12} />}
                        {proxima && <Clock size={12} />}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function DireccionCard({ ev, onUpdate, perms }) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({ nombre: "", telefono: "", email: "" });

  const startEdit = () => {
    setF({ nombre: ev.director?.nombre || "", telefono: ev.director?.telefono || "", email: ev.director?.email || "" });
    setEditando(true);
  };

  return (
    <Card titulo="Dirección" icon={<Phone size={15} color={C.amber} />}
      action={perms?.eventoEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Director</label>
            <Input value={f.nombre} onChange={(v) => setF((p) => ({ ...p, nombre: v }))} placeholder="Nombre del director" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Teléfono</label>
            <Input value={f.telefono} onChange={(v) => setF((p) => ({ ...p, telefono: v }))} placeholder="+54 9 11…" /></div>
          <div><label className="text-[11px] block mb-1" style={{ color: C.dim }}>Email</label>
            <Input value={f.email} onChange={(v) => setF((p) => ({ ...p, email: v }))} placeholder="director@…" /></div>
          <EditCardFooter onSave={() => { onUpdate({ director: f }); setEditando(false); }} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          <Dato k="Director" v={ev.director?.nombre || "—"} />
          <Dato k="Teléfono" v={ev.director?.telefono || "—"} mono />
          <Dato k="Email" v={ev.director?.email || "—"} mono />
        </>
      )}
    </Card>
  );
}

function EquipoCard({ ev, onUpdate, perms, personas = [], categorias = [], sectores = [], eventos = [] }) {
  const [editando, setEditando] = useState(false);
  const [integrantes, setIntegrantes] = useState([]);
  const [nuevo, setNuevo] = useState({ personaId: "", rol: "" });
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const tiposPartes = partesDeModalidad(ev.modalidadRodaje);
  const personasFiltradas = filtrarPersonasPorSectorCat(personas, filtroSectorId, filtroCatId);

  const startEdit = () => {
    setIntegrantes((ev.integrantes || []).map((i) => ({ ...i, partes: i.partes || [] })));
    setNuevo({ personaId: "", rol: "" });
    setEditando(true);
  };

  // Misma lógica de conflictos que en FormEvento
  const partesSuperpuestas = (a, b) => {
    const fa = (a || []).length === 0 ? tiposPartes : a;
    const fb = (b || []).length === 0 ? tiposPartes : b;
    return fa.some((p) => fb.includes(p));
  };

  const conflictosPorPersona = (personaId, idx) => {
    if (!personaId) return [];
    const integranteActual = integrantes[idx];
    const fechasTrabajo = getFechasTrabajo(ev.partes, integranteActual?.partes || []);
    const usarFechaSimple = fechasTrabajo.size === 0;
    return eventos.filter((otro) => {
      if (otro.id === ev.id) return false;
      const enOtro = (otro.integrantes || []).find((x) => x.personaId === personaId);
      if (!enOtro) return false;
      const fechasOtro = getFechasTrabajo(otro.partes || [], enOtro.partes || []);
      const otroSimple = fechasOtro.size === 0;
      if (usarFechaSimple && otroSimple) return ev.fecha && otro.fecha && ev.fecha === otro.fecha;
      if (usarFechaSimple) return ev.fecha ? fechasOtro.has(ev.fecha) : false;
      if (otroSimple) return otro.fecha ? fechasTrabajo.has(otro.fecha) : false;
      for (const d of fechasTrabajo) { if (fechasOtro.has(d)) return true; }
      return false;
    });
  };

  const dupInternos = (idx) => {
    const actual = integrantes[idx];
    if (!actual?.personaId) return [];
    return integrantes.filter((x, i) =>
      i !== idx && x.personaId === actual.personaId && partesSuperpuestas(actual.partes, x.partes)
    );
  };

  const toggleParte = (idx, tipo) => {
    setIntegrantes((prev) => prev.map((x, i) => {
      if (i !== idx) return x;
      const p = x.partes || [];
      return { ...x, partes: p.includes(tipo) ? p.filter((t) => t !== tipo) : [...p, tipo] };
    }));
  };

  const addIntegrante = () => {
    if (!nuevo.personaId) return;
    const persona = personas.find((p) => p.id === nuevo.personaId);
    setIntegrantes((prev) => [...prev, { personaId: nuevo.personaId, nombre: persona?.nombre || "", rol: nuevo.rol, partes: [] }]);
    setNuevo({ personaId: "", rol: "" });
  };

  const delIntegrante = (idx) => setIntegrantes((prev) => prev.filter((_, i) => i !== idx));
  const setRol = (idx, rol) => setIntegrantes((prev) => prev.map((x, i) => i === idx ? { ...x, rol } : x));

  const guardar = () => {
    const dups = integrantes.filter((_, idx) => dupInternos(idx).length > 0);
    if (dups.length > 0) {
      const nombres = [...new Set(dups.map((i) => i.nombre || "?"))];
      alert(`Hay personas con fases superpuestas:\n${nombres.map((n) => `• ${n}`).join("\n")}\nCambiá las fases o quitá una entrada.`);
      return;
    }
    onUpdate({ integrantes });
    setEditando(false);
  };

  return (
    <Card titulo="Equipo" icon={<Users size={15} color={C.gold} />}
      action={perms?.eventoEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-3">
          {integrantes.map((integ, idx) => {
            const choques = conflictosPorPersona(integ.personaId, idx);
            const dups = dupInternos(idx);
            const hayError = choques.length > 0 || dups.length > 0;
            const todasSel = (integ.partes || []).length === tiposPartes.length;
            return (
              <div key={idx} className="grid gap-1.5 pb-2.5" style={{ borderBottom: `1px solid ${C.border}` }}>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm font-medium truncate" style={{ color: hayError ? C.rose : C.text }}>{integ.nombre}</span>
                  <input value={integ.rol} onChange={(e) => setRol(idx, e.target.value)} placeholder="Rol"
                    className="text-sm px-2 py-1 rounded w-32 outline-none"
                    style={{ background: C.panel2, border: `1px solid ${hayError ? C.rose : C.border}`, color: C.text }} />
                  <button type="button" onClick={() => delIntegrante(idx)}
                    className="p-1 rounded" style={{ color: C.rose }} title="Quitar"><X size={14} /></button>
                </div>
                {/* Chips de partes */}
                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                  <span className="text-[10px]" style={{ color: C.dim }}>Fases:</span>
                  <button type="button"
                    onClick={() => setIntegrantes((prev) => prev.map((x, i) => i === idx ? { ...x, partes: todasSel ? [] : [...tiposPartes] } : x))}
                    className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                    style={{ background: todasSel ? `${C.gold}22` : C.panel, color: todasSel ? C.gold : C.dim, border: `1px solid ${todasSel ? C.gold + "60" : C.border}` }}>
                    {todasSel ? "✓ Todas" : "Todas"}
                  </button>
                  {tiposPartes.map((tipo) => {
                    const sel = (integ.partes || []).includes(tipo);
                    return (
                      <button key={tipo} type="button" onClick={() => toggleParte(idx, tipo)}
                        className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                        style={{ background: sel ? `${C.amber}22` : C.panel, color: sel ? C.amber : C.dim, border: `1px solid ${sel ? C.amber + "60" : C.border}` }}>
                        {tipo}
                      </button>
                    );
                  })}
                  {(integ.partes || []).length === 0 && (
                    <span className="text-[10px] italic" style={{ color: C.dim }}>Sin especificar (se añade en todas)</span>
                  )}
                </div>
                {dups.length > 0 && (
                  <div className="text-[11px] px-2 py-1.5 rounded flex items-center gap-1.5"
                    style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}55`, color: C.rose }}>
                    <AlertTriangle size={11} /> Misma persona con fases superpuestas en este evento.
                  </div>
                )}
                {choques.length > 0 && (
                  <div className="text-[11px] px-2 py-1.5 rounded" style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}55`, color: C.rose }}>
                    <div className="flex items-center gap-1.5 font-medium mb-0.5"><AlertTriangle size={11} /> Conflicto con otro evento:</div>
                    {choques.map((c) => <div key={c.id}>· {c.nombre || "Sin nombre"}</div>)}
                  </div>
                )}
              </div>
            );
          })}
          {/* Filtro para achicar el buscador de personas */}
          {(sectores.length > 0 || categorias.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {sectores.length > 0 && (
                <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
                  options={[{ value: "", label: "Todos los sectores" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
              )}
              {categorias.length > 0 && (
                <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
                  options={[{ value: "", label: "Todas las categorías" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
              )}
            </div>
          )}
          {/* Fila para agregar nuevo integrante */}
          <div className="flex gap-2">
            <PersonaCombobox personas={personasFiltradas} value={nuevo.personaId}
              onChange={(v) => setNuevo((p) => ({ ...p, personaId: v }))}
              placeholder={`Buscar integrante… (${personasFiltradas.length})`} />
            <input value={nuevo.rol} onChange={(e) => setNuevo((p) => ({ ...p, rol: e.target.value }))}
              onKeyDown={(e) => { if (e.key === "Enter") addIntegrante(); }}
              placeholder="Rol"
              className="text-sm px-2 py-1 rounded w-24 outline-none"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
            <button type="button" onClick={addIntegrante}
              className="px-2 py-1 rounded" style={{ background: C.amber, color: C.onGold }} title="Agregar">
              <Plus size={14} />
            </button>
          </div>
          <EditCardFooter onSave={guardar} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        ev.integrantes?.length ? (
          <div className="grid gap-2">
            {ev.integrantes.map((i, idx) => (
              <div key={idx} className="py-1" style={{ borderBottom: idx < ev.integrantes.length - 1 ? `1px solid ${C.border}` : "none" }}>
                <div className="flex items-center justify-between text-sm">
                  <span>{i.nombre}</span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ background: C.panel2, color: C.dim }}>{i.rol}</span>
                </div>
                {(i.partes || []).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {i.partes.map((p) => (
                      <span key={p} className="text-[9px] px-1.5 py-0.5 rounded-full"
                        style={{ background: `${C.amber}18`, color: C.amber, border: `1px solid ${C.amber}40` }}>{p}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : <p className="text-sm" style={{ color: C.dim }}>Sin integrantes cargados.</p>
      )}
    </Card>
  );
}

function EquipoExternoCard({ ev, onUpdate, perms }) {
  const lista = ev.equipoExterno || [];
  const [editando, setEditando] = useState(false);
  const [items, setItems] = useState([]);
  const [copiado, setCopiado] = useState(false);

  const textoCreditos = useMemo(() => {
    if (lista.length === 0) return "";
    const fecha = ev.fecha ? fmtFecha(ev.fecha) : "";
    const head = `${ev.nombre || "Evento"}${fecha ? " · " + fecha : ""}\nEquipo técnico:`;
    return `${head}\n${lista.map((p) => `· ${p.nombre}${p.rol ? " — " + p.rol : ""}`).join("\n")}`;
  }, [lista, ev.nombre, ev.fecha]);

  const copiar = async () => {
    try { await navigator.clipboard.writeText(textoCreditos); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch (e) { alert("No se pudo copiar: " + e.message); }
  };

  const startEdit = () => { setItems(lista.map((i) => ({ ...i }))); setEditando(true); };
  const addItem = () => setItems((prev) => [...prev, { nombre: "", rol: "" }]);
  const setItem = (idx, k, v) => setItems((prev) => prev.map((x, i) => i === idx ? { ...x, [k]: v } : x));
  const delItem = (idx) => setItems((prev) => prev.filter((_, i) => i !== idx));

  return (
    <Card titulo="Equipo técnico externo" icon={<Users size={15} color="#9b8cff" />}
      action={perms?.eventoEditar && !editando ? <EditCardBtn onClick={startEdit} /> : null}>
      {editando ? (
        <div className="grid gap-2">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input value={item.nombre} onChange={(e) => setItem(idx, "nombre", e.target.value)} placeholder="Nombre"
                className="flex-1 text-sm px-2 py-1 rounded outline-none"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
              <select value={item.rol} onChange={(e) => setItem(idx, "rol", e.target.value)}
                className="text-sm px-2 py-1 rounded w-48"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: item.rol ? C.text : C.dim, colorScheme: "dark" }}>
                <option value="" style={{ color: C.dim }}>Rol…</option>
                {ROLES_EQUIPO_TECNICO.map((r) => <option key={r} value={r} style={{ background: C.panel2, color: C.text }}>{r}</option>)}
              </select>
              <button type="button" onClick={() => delItem(idx)}
                className="p-1 rounded" style={{ color: C.rose }} title="Quitar"><X size={14} /></button>
            </div>
          ))}
          <button type="button" onClick={addItem}
            className="text-sm flex items-center gap-1.5 px-3 py-1.5 rounded self-start"
            style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
            <Plus size={13} /> Agregar persona externa
          </button>
          <EditCardFooter onSave={() => { onUpdate({ equipoExterno: items }); setEditando(false); }} onCancel={() => setEditando(false)} />
        </div>
      ) : (
        <>
          {lista.length === 0 ? (
            <p className="text-sm" style={{ color: C.dim }}>Sin equipo externo cargado.</p>
          ) : (
            <>
              <div className="grid gap-1.5">
                {lista.map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between text-sm py-1"
                    style={{ borderBottom: idx < lista.length - 1 ? `1px solid ${C.border}` : "none" }}>
                    <span>{p.nombre || <span style={{ color: C.dim }}>Sin nombre</span>}</span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ background: C.panel2, color: C.dim }}>{p.rol || "—"}</span>
                  </div>
                ))}
              </div>
              <button type="button" onClick={copiar}
                className="mt-1 text-xs font-medium px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 self-start"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: copiado ? C.green : C.gold }}>
                {copiado ? <Check size={13} /> : <FileText size={13} />}
                {copiado ? "Copiado" : "Copiar créditos para redes"}
              </button>
            </>
          )}
        </>
      )}
    </Card>
  );
}

/* ====================== MENSAJES DEL EQUIPO (observaciones por evento) ====================== */
function MensajesEquipo({ ev, usuario, onUpdate }) {
  const [texto, setTexto] = useState("");
  const mensajes = ev.mensajes || [];

  const fmtMsgFecha = (iso) => {
    const d = new Date(iso);
    return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" }) + " " +
      d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  };

  const enviar = () => {
    const t = texto.trim();
    if (!t) return;
    const nuevo = {
      id: crypto.randomUUID(),
      texto: t,
      autorNombre: usuario.nombre || "?",
      autorId: usuario.id || "",
      fecha: new Date().toISOString(),
    };
    onUpdate({ mensajes: [...mensajes, nuevo] });
    setTexto("");
  };

  const borrar = (id) => {
    onUpdate({ mensajes: mensajes.filter((m) => m.id !== id) });
  };

  const puedeEliminar = (m) =>
    usuario.rol === "admin" || m.autorId === usuario.id;

  return (
    <div className="sm:col-span-2 rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-3">
        <MessageSquare size={15} color={C.amber} />
        <h3 className="text-sm font-semibold">Observaciones del equipo</h3>
        {mensajes.length > 0 && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full ml-auto"
            style={{ background: `${C.amber}1a`, color: C.amber, border: `1px solid ${C.amber}40` }}>
            {mensajes.length}
          </span>
        )}
      </div>

      {/* Lista de mensajes */}
      {mensajes.length > 0 && (
        <div className="grid gap-2 mb-3">
          {mensajes.map((m) => (
            <div key={m.id} className="rounded-lg px-3 py-2.5 relative"
              style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold" style={{ color: C.gold }}>{m.autorNombre}</span>
                  <span className="text-[10px] font-mono" style={{ color: C.dim }}>{fmtMsgFecha(m.fecha)}</span>
                </div>
                {puedeEliminar(m) && (
                  <IconBtn onClick={() => borrar(m.id)} title="Eliminar" danger><X size={13} /></IconBtn>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: C.text }}>{m.texto}</p>
            </div>
          ))}
        </div>
      )}

      {/* Input para nuevo mensaje */}
      <div className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder="Escribí una observación… (Enter para enviar)"
          className="flex-1 text-sm px-3 py-2 rounded-md"
          style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }}
        />
        <button
          onClick={enviar}
          disabled={!texto.trim()}
          className="text-sm font-medium px-3 py-2 rounded-md flex items-center gap-1.5 shrink-0"
          style={{
            background: texto.trim() ? C.gold : C.panel2,
            color: texto.trim() ? C.onGold : C.dim,
            border: `1px solid ${texto.trim() ? C.gold : C.border}`,
          }}
        >
          <Send size={14} /> Enviar
        </button>
      </div>
    </div>
  );
}

/* ====================== ARCHIVOS (facturas + comprobantes) ====================== */
function Archivos({ ev, onUpdate, readOnly = false }) {
  const facturas = ev.facturas || [];
  const comprobantes = ev.comprobantes || [];
  const maxFact = Number(ev.cantFacturas) || 0;
  const restantes = Math.max(0, maxFact - facturas.length);

  return (
    <div className="sm:col-span-2 rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-3">
        <Paperclip size={15} color={C.gold} />
        <h3 className="text-sm font-semibold">Archivos del evento</h3>
        {readOnly && (
          <span className="text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1" style={{ background: C.panel2, color: C.dim, border: `1px solid ${C.border}` }}>
            <Eye size={11} /> Solo lectura
          </span>
        )}
        <span className="ml-auto text-[11px]" style={{ color: C.dim }}>
          {isSupabaseConfigured ? "Guardados en la nube" : "Modo local (este navegador)"}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <ArchivoLista
          ev={ev}
          tipo="facturas"
          titulo="Facturas"
          icono={<Receipt size={14} color={C.green} />}
          archivos={facturas}
          max={maxFact}
          textoVacio={
            readOnly
              ? "No hay facturas cargadas todavía."
              : maxFact > 0
              ? `Falta cargar ${restantes} de ${maxFact} factura(s).`
              : "Definí cuántas facturas se van a emitir (en Editar → Facturación) y después subilas acá."
          }
          onUpdate={onUpdate}
          readOnly={readOnly}
        />
        <ArchivoLista
          ev={ev}
          tipo="comprobantes"
          titulo="Comprobantes de pago"
          icono={<DollarSign size={14} color={C.amber} />}
          archivos={comprobantes}
          textoVacio="No hay comprobantes cargados todavía."
          onUpdate={onUpdate}
          readOnly={readOnly}
        />
      </div>
    </div>
  );
}

function ArchivoLista({ ev, tipo, titulo, icono, archivos, max, textoVacio, onUpdate, readOnly = false }) {
  const [subiendo, setSubiendo] = useState(false);
  const inputRef = useRef(null);
  const lleno = max ? archivos.length >= max : false;

  const subir = async (files) => {
    if (!files?.length) return;
    if (max) {
      const disponible = Math.max(0, max - archivos.length);
      if (disponible === 0) {
        alert(`Ya cargaste las ${max} facturas indicadas. Editá el evento si necesitás más.`);
        return;
      }
      if (files.length > disponible) {
        alert(`Solo podés cargar ${disponible} archivo(s) más (cant. facturas = ${max}).`);
        return;
      }
    }
    setSubiendo(true);
    try {
      const nuevos = [];
      for (const f of files) {
        nuevos.push(await subirArchivo(ev.id, tipo, f));
      }
      const lista = [...archivos, ...nuevos];
      const patch = { [tipo]: lista };
      if (tipo === "facturas") {
        if (max && lista.length >= max) {
          patch.facturado = true;
          patch.facturadoTotal = true;
          patch.facturadoAt = new Date().toISOString();
        } else if (lista.length > 0) {
          patch.facturado = true;
          patch.facturadoAt = new Date().toISOString();
        }
      }
      if (tipo === "comprobantes" && lista.length > 0) { patch.comprobantePago = true; patch.comprobantePagoAt = new Date().toISOString(); }
      await onUpdate(patch);
    } catch (e) {
      console.error(e);
      alert("No se pudo subir el archivo: " + e.message);
    } finally {
      setSubiendo(false);
    }
  };

  const eliminar = async (meta) => {
    if (!confirm(`¿Borrar "${meta.name}"?`)) return;
    try {
      await borrarArchivo(meta);
      const lista = archivos.filter((x) => x.id !== meta.id);
      const patch = { [tipo]: lista };
      if (tipo === "facturas" && lista.length === 0) {
        patch.facturado = false;
        patch.facturadoTotal = false;
        patch.facturadoAt = null;
      } else if (tipo === "facturas" && max && lista.length < max) {
        patch.facturadoTotal = false;
      }
      if (tipo === "comprobantes" && lista.length === 0) { patch.comprobantePago = false; patch.comprobantePagoAt = null; }
      await onUpdate(patch);
    } catch (e) {
      console.error(e);
      alert("No se pudo borrar el archivo: " + e.message);
    }
  };

  const abrir = async (meta) => {
    try {
      const url = await urlArchivo(meta);
      if (!url) {
        alert("No se puede abrir el archivo (sin conexión al storage).");
        return;
      }
      window.open(url, "_blank", "noopener");
    } catch (e) {
      alert("No se pudo abrir: " + e.message);
    }
  };

  return (
    <div className="rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-2">
        {icono}
        <span className="text-sm font-medium">{titulo}</span>
        <span className="ml-auto font-mono text-[11px] px-2 py-0.5 rounded-full" style={{ background: C.panel, color: C.dim }}>
          {archivos.length}{max ? ` / ${max}` : ""}
        </span>
      </div>

      {archivos.length === 0 ? (
        <p className="text-xs py-2" style={{ color: C.dim }}>{textoVacio}</p>
      ) : (
        <div className="grid gap-1.5 mb-3">
          {archivos.map((a) => (
            <div key={a.id} className="flex items-center gap-2 text-xs px-2.5 py-2 rounded" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
              <FileText size={13} color={C.gold} className="shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="truncate" title={a.name}>{a.name}</div>
                <div className="font-mono text-[10px]" style={{ color: C.dim }}>
                  {fmtBytes(a.size)} · {a.uploadedAt ? fmtFecha(a.uploadedAt.slice(0, 10)) : "—"}
                </div>
              </div>
              <IconBtn onClick={() => abrir(a)} title="Abrir / descargar"><Download size={14} /></IconBtn>
              {!readOnly && <IconBtn onClick={() => eliminar(a)} title="Borrar" danger><Trash2 size={14} /></IconBtn>}
            </div>
          ))}
        </div>
      )}

      {!readOnly && (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,image/*"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              subir(files);
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={subiendo || lleno}
            className="w-full text-xs font-medium px-3 py-2 rounded-md flex items-center justify-center gap-1.5 transition-colors"
            style={{
              background: lleno ? C.panel : C.gold,
              color: lleno ? C.dim : C.onGold,
              border: `1px solid ${lleno ? C.border : C.gold}`,
              cursor: subiendo || lleno ? "not-allowed" : "pointer",
              opacity: subiendo ? 0.7 : 1,
            }}
          >
            <Upload size={13} />
            {subiendo
              ? "Subiendo…"
              : lleno
              ? "Cant. de facturas completa"
              : `Subir ${tipo === "facturas" ? "factura" : "comprobante"}`}
          </button>
        </>
      )}
    </div>
  );
}

function Card({ titulo, icon, children, full, action }) {
  return (
    <div className={`rounded-xl p-4 ${full ? "sm:col-span-2" : ""}`} style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-3">{icon}<h3 className="text-sm font-semibold flex-1">{titulo}</h3>{action}</div>
      <div className="grid gap-2">{children}</div>
    </div>
  );
}
function Dato({ k, v, mono, accent }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span style={{ color: C.dim }} className="text-[13px]">{k}</span>
      <span className={mono ? "font-mono" : ""} style={{ color: accent ? C.gold : C.text, textAlign: "right" }}>{v}</span>
    </div>
  );
}

/* ====================== FORMULARIO ====================== */
function FormEvento({ base, onCancel, onSave, guardando, personas = [], categorias = [], sectores = [], eventos = [], clientes = [], onSaveCliente, onLiberarPersona, onReemplazarEnEvento, onIrAPersonal, perms = {} }) {
  const [filtroSectorId, setFiltroSectorId] = useState("");
  const [filtroCatId, setFiltroCatId] = useState("");
  const personasFiltradas = filtrarPersonasPorSectorCat(personas, filtroSectorId, filtroCatId);
  const [f, setF] = useState(() => {
    const partesExistentes = Array.isArray(base.partes) ? base.partes : [];
    const partes = partesDeModalidad(base.modalidadRodaje).map((tipo) => {
      const existente = partesExistentes.find((p) => p.tipo === tipo);
      return existente || { tipo, fechas: [] };
    });
    return { ...base, partes, estudio: normEstudio(base.estudio) };
  });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setDir = (k, v) => setF((p) => ({ ...p, director: { ...p.director, [k]: v } }));
  const tiposPartes = partesDeModalidad(f.modalidadRodaje);

  // Cambia la modalidad de rodaje. Si se entra o sale de "Rental" las fases son
  // incompatibles (Prueba de cámara/Salida/Devolución vs Armado/Rodaje/Desarme),
  // así que se reinician las partes y las fases asignadas a cada integrante.
  const setModalidad = (v) => {
    setF((prev) => {
      const eraRental = prev.modalidadRodaje === "Rental";
      const esRental = v === "Rental";
      const cambioDeGrupo = eraRental !== esRental;
      const partes = cambioDeGrupo
        ? partesDeModalidad(v).map((tipo) => ({ tipo, fechas: [] }))
        : prev.partes;
      return {
        ...prev,
        modalidadRodaje: v,
        estudio: v && v !== "En estudio" ? [] : prev.estudio,
        partes,
        fecha: cambioDeGrupo ? "" : prev.fecha,
        integrantes: cambioDeGrupo ? prev.integrantes.map((i) => ({ ...i, partes: [] })) : prev.integrantes,
      };
    });
    setFechaInputs(Array(partesDeModalidad(v).length).fill(""));
  };

  // Cliente: al elegir uno del desplegable se autocompletan los datos.
  const seleccionarCliente = (id) => {
    if (id === "__nuevo") { setF((p) => ({ ...p, clienteId: "" })); return; }
    const c = clientes.find((x) => x.id === id);
    if (!c) { setF((p) => ({ ...p, clienteId: "" })); return; }
    setF((p) => ({
      ...p,
      clienteId: c.id,
      razonSocial: c.razonSocial || "",
      cuit: c.cuit || "",
      director: (c.director && (c.director.nombre || c.director.telefono || c.director.email)) ? { ...c.director } : p.director,
      equipoExterno: (c.equipoExterno && c.equipoExterno.length > 0) ? c.equipoExterno.map((x) => ({ ...x })) : p.equipoExterno,
    }));
  };

  // Cronograma de cuotas de pago/facturación
  const agregarCuota = () => {
    setF((p) => ({
      ...p,
      cuotasPago: [...(p.cuotasPago || []), { id: crypto.randomUUID(), label: "", dias: "", fecha: "", monto: "" }],
    }));
  };
  const setCuota = (idx, campo, val) => {
    setF((p) => {
      const arr = [...(p.cuotasPago || [])];
      arr[idx] = { ...arr[idx], [campo]: val };
      if (campo === "fecha" && val) arr[idx].dias = "";
      if (campo === "dias" && val) arr[idx].fecha = "";
      return { ...p, cuotasPago: arr };
    });
  };
  const quitarCuota = (idx) => {
    setF((p) => ({ ...p, cuotasPago: (p.cuotasPago || []).filter((_, i) => i !== idx) }));
  };

  // Estado para el input de fecha pendiente por parte (indexado)
  const [fechaInputs, setFechaInputs] = useState(() => Array(tiposPartes.length).fill(""));
  // Reemplazo de integrante en otro evento: { eventoId, personaId, nuevoId }
  const [reemplazando, setReemplazando] = useState(null);

  const toggleEstudioFecha = (tipoIdx, fecha, est) => {
    setF((prev) => ({
      ...prev,
      partes: prev.partes.map((p, i) => {
        if (i !== tipoIdx) return p;
        const map = { ...(p.estudiosXFecha || {}) };
        const arr = map[fecha] || [];
        map[fecha] = arr.includes(est) ? arr.filter((s) => s !== est) : [...arr, est];
        return { ...p, estudiosXFecha: map };
      }),
    }));
  };

  const addFecha = (tipoIdx, fecha) => {
    if (!fecha) return;
    const estudiosEvento = normEstudio(f.estudio);
    const nuevasPartes = f.partes.map((p, i) => {
      if (i !== tipoIdx) return p;
      if ((p.fechas || []).includes(fecha)) return p;
      const map = { ...(p.estudiosXFecha || {}) };
      map[fecha] = estudiosEvento.length > 0 ? [...estudiosEvento] : [];
      return { ...p, fechas: [...(p.fechas || []), fecha].sort(), estudiosXFecha: map };
    });
    const allFechas = nuevasPartes.flatMap((p) => p.fechas || []).filter(Boolean).sort();
    setF((prev) => ({
      ...prev,
      partes: nuevasPartes,
      ...(allFechas.length > 0 && !prev.fecha ? { fecha: allFechas[0] } : {}),
    }));
    setFechaInputs((prev) => { const n = [...prev]; n[tipoIdx] = ""; return n; });
  };

  const delFecha = (tipoIdx, fecha) => {
    const nuevasPartes = f.partes.map((p, i) => {
      if (i !== tipoIdx) return p;
      const map = { ...(p.estudiosXFecha || {}) };
      delete map[fecha];
      return { ...p, fechas: (p.fechas || []).filter((d) => d !== fecha), estudiosXFecha: map };
    });
    const allFechas = nuevasPartes.flatMap((p) => p.fechas || []).filter(Boolean).sort();
    setF((prev) => ({
      ...prev,
      partes: nuevasPartes,
      // Si se quedó sin fechas en partes, limpiar fecha del evento también
      ...(allFechas.length === 0 ? { fecha: "" } : { fecha: allFechas[0] }),
    }));
  };

  const addIntegrante = () => set("integrantes", [...f.integrantes, { personaId: "", nombre: "", rol: "", partes: [] }]);

  const toggleIntegranteParte = (idx, tipo) => {
    const partes = f.integrantes[idx]?.partes || [];
    const nuevasPartes = partes.includes(tipo) ? partes.filter((p) => p !== tipo) : [...partes, tipo];
    setIntegrante(idx, "partes", nuevasPartes);
  };
  const setIntegrante = (i, k, v) =>
    set("integrantes", f.integrantes.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));
  const elegirPersona = (i, personaId) => {
    const p = personas.find((p) => p.id === personaId);
    set("integrantes", f.integrantes.map((x, idx) => idx === i
      ? { ...x, personaId, nombre: p ? p.nombre : "", rol: x.rol || (p ? p.rolHabitual : "") }
      : x));
  };
  const delIntegrante = (i) => set("integrantes", f.integrantes.filter((_, idx) => idx !== i));

  /* Equipo técnico externo (de otra productora). Inputs libres. */
  const equipoExterno = f.equipoExterno || [];
  const addExterno = () => set("equipoExterno", [...equipoExterno, { nombre: "", rol: "" }]);
  const setExterno = (i, k, v) =>
    set("equipoExterno", equipoExterno.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));
  const delExterno = (i) => set("equipoExterno", equipoExterno.filter((_, idx) => idx !== i));

  /* Conflicto de personal: superposición de fechas de trabajo (partes o fecha principal). */
  const conflictosPorPersona = (personaId) => {
    if (!personaId) return [];
    const integranteActual = f.integrantes.find((x) => x.personaId === personaId);
    const fechasTrabajo = getFechasTrabajo(f.partes, integranteActual?.partes || []);
    const usarFechaSimple = fechasTrabajo.size === 0;

    return eventos.filter((ev) => {
      if (ev.id === f.id) return false;
      const integranteEnOtro = (ev.integrantes || []).find((x) => x.personaId === personaId);
      if (!integranteEnOtro) return false;
      const fechasOtro = getFechasTrabajo(ev.partes || [], integranteEnOtro.partes || []);
      const otroSimple = fechasOtro.size === 0;

      if (usarFechaSimple && otroSimple) return f.fecha && ev.fecha && f.fecha === ev.fecha;
      if (usarFechaSimple) return f.fecha ? fechasOtro.has(f.fecha) : false;
      if (otroSimple) return ev.fecha ? fechasTrabajo.has(ev.fecha) : false;
      for (const d of fechasTrabajo) { if (fechasOtro.has(d)) return true; }
      return false;
    });
  };

  // Fechas en las que se superpone la persona entre dos eventos (para mostrar en el warning)
  const fechasConflicto = (ev, personaId) => {
    const integranteActual = f.integrantes.find((x) => x.personaId === personaId);
    const fechasTrabajo = getFechasTrabajo(f.partes, integranteActual?.partes || []);
    const integranteEnOtro = (ev.integrantes || []).find((x) => x.personaId === personaId);
    const fechasOtro = getFechasTrabajo(ev.partes || [], integranteEnOtro?.partes || []);
    if (fechasTrabajo.size > 0 && fechasOtro.size > 0) {
      return [...fechasTrabajo].filter((d) => fechasOtro.has(d));
    }
    if (f.fecha && ev.fecha && f.fecha === ev.fecha) return [f.fecha];
    return [];
  };
  const liberarYReintentar = async (eventoId, personaId) => {
    if (!onLiberarPersona) return;
    const ev = eventos.find((x) => x.id === eventoId);
    if (!ev) return;
    if (!confirm(`Quitar a esta persona del evento "${ev.nombre || "sin nombre"}" para asignarla acá?`)) return;
    await onLiberarPersona(eventoId, personaId);
  };

  // Verifica si dos listas de partes se superponen (vacío = todas las fases)
  const partesSuperpuestas = (a, b) => {
    const fa = (a || []).length === 0 ? tiposPartes : a;
    const fb = (b || []).length === 0 ? tiposPartes : b;
    return fa.some((p) => fb.includes(p));
  };
  // Devuelve los otros integrantes del mismo evento que sean la misma persona con partes superpuestas
  const dupInternos = (idx) => {
    const actual = f.integrantes[idx];
    if (!actual?.personaId) return [];
    return f.integrantes.filter((x, i) =>
      i !== idx && x.personaId === actual.personaId && partesSuperpuestas(actual.partes, x.partes)
    );
  };

  // Detecta conflictos de estudio: otro evento usa el mismo estudio en la misma fecha
  const conflictosEstudio = useMemo(() => {
    const estudiosEvento = normEstudio(f.estudio);
    if (estudiosEvento.length === 0) return [];
    const miMapa = getEstudiosPorFecha(f);
    const result = [];
    for (const [fecha, misEstudios] of miMapa) {
      for (const otroEv of eventos) {
        if (otroEv.id === f.id) continue;
        const otroMapa = getEstudiosPorFecha(otroEv);
        const otrosEstudios = otroMapa.get(fecha);
        if (!otrosEstudios) continue;
        for (const est of misEstudios) {
          if (otrosEstudios.has(est)) {
            result.push({ fecha, estudio: est, evento: otroEv.nombre || "Sin nombre" });
          }
        }
      }
    }
    return result;
  }, [f.estudio, f.partes, f.fecha, f.id, eventos]);

  const submit = async () => {
    if (!f.nombre.trim()) { alert("Poné al menos el nombre del evento."); return; }
    // Warning: estudio ocupado por otro evento en la misma fecha
    if (conflictosEstudio.length > 0) {
      const lista = conflictosEstudio.map((c) => `• Est. ${c.estudio} el ${fmtFecha(c.fecha)} — "${c.evento}"`).join("\n");
      if (!confirm(`El estudio ya está ocupado para otro evento ese día:\n\n${lista}\n\n¿Guardar de todos modos?`)) return;
    }
    // Bloqueo: misma persona con fases superpuestas dentro del mismo evento
    const conDups = f.integrantes.filter((int, idx) =>
      int.personaId && dupInternos(idx).length > 0
    );
    if (conDups.length > 0) {
      const nombres = [...new Set(conDups.map((i) => personas.find((p) => p.id === i.personaId)?.nombre || "?"))];
      alert(`Las siguientes personas están cargadas dos veces con fases superpuestas:\n\n${nombres.map((n) => `• ${n}`).join("\n")}\n\nCambiá las fases para que no se repitan, o quitá una de las entradas.`);
      return;
    }
    // Bloqueo: si hay personas en conflicto que no fueron liberadas, frenamos.
    const choques = f.integrantes
      .filter((i) => i.personaId)
      .flatMap((i) => conflictosPorPersona(i.personaId).map((c) => ({ p: i, c })));
    if (choques.length > 0) {
      const lista = choques
        .map((x) => `• ${personas.find((p) => p.id === x.p.personaId)?.nombre || "?"} ya está en "${x.c.nombre}"`)
        .join("\n");
      alert(
        `No podés guardar el evento porque hay personas con doble asignación el ${fmtFecha(f.fecha)}:\n\n${lista}\n\nLiberalas del otro evento o quitalas de acá.`
      );
      return;
    }
    // Si hay desglose por factura, computar totales
    const datos = { ...f };
    const cant = Number(datos.cantFacturas) || 0;
    if (cant > 1 && datos.facturasDesglose?.length > 0) {
      datos.montoM1 = String(datos.facturasDesglose.reduce((s, d) => s + (Number(d.montoM1) || 0), 0));
      datos.montoM2 = String(datos.facturasDesglose.reduce((s, d) => s + (Number(d.montoM2) || 0), 0));
    } else {
      datos.facturasDesglose = [];
    }
    // Descarta cuotas vacías (sin etiqueta ni fecha/días cargados)
    datos.cuotasPago = (datos.cuotasPago || []).filter((c) => c.label?.trim() || c.dias || c.fecha);
    // Cliente nuevo escrito a mano: se guarda en la base para futuros eventos.
    if (!datos.clienteId && datos.razonSocial?.trim() && onSaveCliente && perms.clienteCrear) {
      try {
        const nuevo = await onSaveCliente({
          razonSocial: datos.razonSocial.trim(),
          cuit: datos.cuit || "",
          director: datos.director || {},
          equipoExterno: Array.isArray(datos.equipoExterno) ? datos.equipoExterno : [],
        });
        if (nuevo?.id) datos.clienteId = nuevo.id;
      } catch (e) {
        console.error("No se pudo guardar el cliente nuevo:", e);
      }
    }
    onSave(datos);
  };

  return (
    <div className="fade max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-5">
        <IconBtn onClick={onCancel} title="Volver"><ChevronLeft size={18} /></IconBtn>
        <h1 className="text-lg font-semibold">{base.nombre ? "Editar evento" : "Nuevo evento"}</h1>
      </div>

      <div className="grid gap-5">
        {/* Producción */}
        <Seccion titulo="Producción" icon={<Camera size={15} color={C.gold} />}>
          <Field label="Nombre del evento" full>
            <Input value={f.nombre} onChange={(v) => set("nombre", v)} placeholder="Ej: Videoclip — Artista X" />
          </Field>
          <Field label={totalDias(f.partes, f.modalidadRodaje) > 0 ? "Fecha (auto desde partes)" : "Fecha"}>
            <Input type="date" value={f.fecha} onChange={(v) => set("fecha", v)} />
          </Field>
          <Field label="Categoría">
            <Select value={f.categoria} onChange={(v) => set("categoria", v)} options={CATEGORIAS} placeholder="Elegir" />
          </Field>
          <Field label="Modalidad de rodaje">
            <Select value={f.modalidadRodaje || ""} onChange={setModalidad} options={MODALIDAD_RODAJE} placeholder="Elegir" />
          </Field>
          {(!f.modalidadRodaje || f.modalidadRodaje === "En estudio") && (
          <Field label="Estudios (se puede elegir más de uno)" full>
            <div className="flex flex-wrap gap-2">
              {ESTUDIOS.map((est) => {
                const sel = (f.estudio || []).includes(est);
                return (
                  <button key={est} type="button"
                    onClick={() => set("estudio", sel ? f.estudio.filter((s) => s !== est) : [...(f.estudio || []), est])}
                    className="text-sm px-4 py-2 rounded-md transition-colors"
                    style={{ background: sel ? C.gold : C.panel2, color: sel ? C.onGold : C.dim, border: `1px solid ${sel ? C.gold : C.border}` }}>
                    Estudio {est}
                  </button>
                );
              })}
            </div>
          </Field>
          )}
          <Field label="Tipo de producción">
            <Select value={f.tipoProd} onChange={(v) => set("tipoProd", v)} options={TIPO_PROD} placeholder="Elegir" />
          </Field>
          <Field label="Trackeo">
            <Select value={f.trackeo} onChange={(v) => set("trackeo", v)} options={TRACKEO} placeholder="Elegir" />
          </Field>
          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-3 sm:items-center">
            <Toggle checked={f.equipamiento} onChange={(v) => set("equipamiento", v)} label="Equipamiento" />
            {f.equipamiento && (
              <Input value={f.equipamientoDetalle} onChange={(v) => set("equipamientoDetalle", v)} placeholder="Detalle (cámaras, LED wall, grip…)" />
            )}
          </div>
        </Seccion>

        {/* Partes del proyecto */}
        <Seccion titulo="Partes del proyecto" icon={<Clock size={15} color={C.amber} />}>
          <div className="sm:col-span-2 grid gap-2.5">
            <p className="text-xs" style={{ color: C.dim }}>
              Agregá las fechas de cada etapa. El total se calcula sumando días únicos entre todas las partes. La fecha del evento se auto-completa con el día más temprano.
            </p>
            {f.partes.map((parte, idx) => {
              const fechaInput = fechaInputs[idx] || "";
              const agregar = () => {
                if (!fechaInput) return;
                addFecha(idx, fechaInput);
              };
              return (
                <div key={parte.tipo} className="rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">{parte.tipo}</span>
                    {parte.fechas.length > 0 && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full" style={{ background: `${C.amber}1a`, color: C.amber, border: `1px solid ${C.amber}40` }}>
                        {parte.fechas.length} {parte.fechas.length === 1 ? "día" : "días"}
                      </span>
                    )}
                  </div>
                  {parte.fechas.length > 0 && (
                    <div className="grid gap-1.5 mb-2">
                      {parte.fechas.map((fecha) => {
                        const estudiosEvento = normEstudio(f.estudio);
                        const estudiosDelDia = (parte.estudiosXFecha || {})[fecha] || [];
                        return (
                          <div key={fecha} className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => delFecha(idx, fecha)}
                              className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-md"
                              style={{ background: `${C.amber}22`, border: `1px solid ${C.amber}55`, color: C.amber }}
                              title="Click para quitar"
                            >
                              {fmtFecha(fecha)} <X size={9} />
                            </button>
                            {estudiosEvento.length >= 2 && estudiosEvento.map((est) => {
                              const activo = estudiosDelDia.includes(est);
                              return (
                                <button key={est} type="button" onClick={() => toggleEstudioFecha(idx, fecha, est)}
                                  className="text-[10px] px-1.5 py-0.5 rounded transition-colors"
                                  style={{ background: activo ? EST_COLORS[est] || C.gold : C.panel, color: activo ? "#000" : C.dim, border: `1px solid ${activo ? (EST_COLORS[est] || C.gold) : C.border}` }}>
                                  E{est}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex gap-2 items-center">
                    <input
                      type="date"
                      value={fechaInput}
                      onChange={(e) => setFechaInputs((prev) => { const n = [...prev]; n[idx] = e.target.value; return n; })}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregar(); } }}
                      className="text-sm px-2 py-1.5 rounded-md flex-1"
                      style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}
                    />
                    <button
                      type="button"
                      onClick={agregar}
                      className="text-sm px-3 py-1.5 rounded-md flex items-center gap-1 shrink-0 font-medium"
                      style={{ background: C.gold, color: C.onGold, opacity: fechaInput ? 1 : 0.4, cursor: fechaInput ? "pointer" : "default" }}
                    >
                      <Plus size={14} /> Agregar
                    </button>
                  </div>
                </div>
              );
            })}
            {totalDias(f.partes, f.modalidadRodaje) > 0 && (
              <div className="flex items-center justify-end gap-2 px-1 pt-1">
                <Clock size={13} color={C.amber} />
                <span className="text-sm font-semibold" style={{ color: C.amber }}>
                  Total: {totalDias(f.partes, f.modalidadRodaje)} {totalDias(f.partes, f.modalidadRodaje) === 1 ? "día" : "días"} de producción
                </span>
              </div>
            )}
            {conflictosEstudio.length > 0 && (
              <div className="rounded-lg p-3 flex items-start gap-2" style={{ background: `${C.rose}15`, border: `1px solid ${C.rose}55` }}>
                <AlertTriangle size={16} color={C.rose} className="shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold mb-1" style={{ color: C.rose }}>El estudio ya está ocupado para otro evento ese día</p>
                  {conflictosEstudio.map((c, i) => (
                    <p key={i} className="text-[11px]" style={{ color: C.rose }}>
                      Est. {c.estudio} el {fmtFecha(c.fecha)} — "{c.evento}"
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Seccion>

        {/* Equipo */}
        <Seccion titulo="Integrantes y roles" icon={<Users size={15} color={C.gold} />}>
          <div className="sm:col-span-2 grid gap-2">
            {personas.length === 0 && (
              <p className="text-xs px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                Todavía no hay personal cargado.{" "}
                {onIrAPersonal && (
                  <button type="button" onClick={onIrAPersonal} className="underline" style={{ color: C.gold }}>
                    Cargalo en la sección Personal
                  </button>
                )}
              </p>
            )}
            {personas.length > 0 && (sectores.length > 0 || categorias.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px]" style={{ color: C.dim }}>Filtrar por:</span>
                {sectores.length > 0 && (
                  <SelectKV compact value={filtroSectorId} onChange={setFiltroSectorId}
                    options={[{ value: "", label: "Todos los sectores" }, ...sectores.map((s) => ({ value: s.id, label: s.nombre })), { value: "__sin", label: "Sin sector" }]} />
                )}
                {categorias.length > 0 && (
                  <SelectKV compact value={filtroCatId} onChange={setFiltroCatId}
                    options={[{ value: "", label: "Todas las categorías" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre })), { value: "__sin", label: "Sin categoría" }]} />
                )}
                <span className="text-[11px]" style={{ color: C.dim }}>({personasFiltradas.length} de {personas.length})</span>
              </div>
            )}
            {f.integrantes.map((integrante, idx) => {
              const choques = conflictosPorPersona(integrante.personaId);
              const dups = dupInternos(idx);
              const hayError = choques.length > 0 || dups.length > 0;
              const opcionesPersona = personasFiltradas.some((p) => p.id === integrante.personaId)
                ? personasFiltradas
                : [...personasFiltradas, personas.find((p) => p.id === integrante.personaId)].filter(Boolean);
              return (
                <div key={idx} className="grid gap-1.5">
                  {/* Fila: persona + rol + quitar */}
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <PersonaCombobox personas={opcionesPersona} value={integrante.personaId || ""}
                      onChange={(v) => elegirPersona(idx, v)} error={hayError} />
                    <div className="w-full sm:flex-1 min-w-0">
                      <Input value={integrante.rol} onChange={(v) => setIntegrante(idx, "rol", v)} placeholder="Rol en este evento (DF, gaffer…)" />
                    </div>
                    <IconBtn onClick={() => delIntegrante(idx)} title="Quitar" danger><X size={16} /></IconBtn>
                  </div>

                  {/* Chips de partes (visible solo si hay persona elegida) */}
                  {integrante.personaId && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-1">
                      <span className="text-[10px]" style={{ color: C.dim }}>Seleccioná las fases donde participa:</span>
                      {/* Botón toggle todas */}
                      {(() => {
                        const todasSel = (integrante.partes || []).length === tiposPartes.length;
                        return (
                          <button type="button"
                            onClick={() => setIntegrante(idx, "partes", todasSel ? [] : [...tiposPartes])}
                            className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                            style={{
                              background: todasSel ? `${C.gold}22` : C.panel,
                              color: todasSel ? C.gold : C.dim,
                              border: `1px solid ${todasSel ? C.gold + "60" : C.border}`,
                            }}>
                            {todasSel ? "✓ Todas" : "Todas"}
                          </button>
                        );
                      })()}
                      {tiposPartes.map((tipo) => {
                        const sel = (integrante.partes || []).includes(tipo);
                        return (
                          <button key={tipo} type="button" onClick={() => toggleIntegranteParte(idx, tipo)}
                            className="text-[10px] px-2 py-0.5 rounded-full transition-colors"
                            style={{
                              background: sel ? `${C.amber}22` : C.panel,
                              color: sel ? C.amber : C.dim,
                              border: `1px solid ${sel ? C.amber + "60" : C.border}`,
                            }}>
                            {tipo}
                          </button>
                        );
                      })}
                      {(integrante.partes || []).length === 0 && (
                        <span className="text-[10px] italic" style={{ color: C.dim }}>Sin especificar (se añade en todas)</span>
                      )}
                    </div>
                  )}

                  {/* Duplicado interno: misma persona con fases superpuestas en este mismo evento */}
                  {dups.length > 0 && (
                    <div className="text-xs px-3 py-2 rounded-md" style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}55`, color: C.rose }}>
                      <div className="flex items-center gap-1.5 font-medium">
                        <AlertTriangle size={13} />
                        Esta persona ya está cargada en este evento con fases superpuestas. Cambiá las fases para que no se repitan, o quitá una de las entradas.
                      </div>
                    </div>
                  )}

                  {/* Conflicto: persona ya asignada en otro evento */}
                  {choques.length > 0 && (
                    <div className="text-xs px-3 py-2 rounded-md" style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}55`, color: C.rose }}>
                      <div className="flex items-center gap-1.5 font-medium mb-1.5">
                        <AlertTriangle size={13} />
                        Conflicto de fechas:
                      </div>
                      <div className="grid gap-2">
                        {choques.map((c) => {
                          const integranteEnOtro = (c.integrantes || []).find((x) => x.personaId === integrante.personaId);
                          const rolEnOtro = integranteEnOtro?.rol;
                          const overlap = fechasConflicto(c, integrante.personaId);
                          const esReemplazando = reemplazando?.eventoId === c.id && reemplazando?.personaId === integrante.personaId;
                          return (
                            <div key={c.id} className="grid gap-1">
                              <div className="flex items-start justify-between gap-2">
                                <div style={{ color: C.text }}>
                                  <span className="font-medium">· {c.nombre || "Sin nombre"}</span>
                                  {rolEnOtro && <span style={{ color: C.dim }}> — como {rolEnOtro}</span>}
                                  {overlap.length > 0 && (
                                    <div className="text-[10px] mt-0.5" style={{ color: C.dim }}>
                                      Superposición: {overlap.map(fmtFecha).join(", ")}
                                    </div>
                                  )}
                                </div>
                                {perms.liberarPersona ? (
                                  <div className="flex gap-1 shrink-0">
                                    <button type="button" onClick={() => liberarYReintentar(c.id, integrante.personaId)}
                                      className="text-[10px] font-medium px-2 py-1 rounded"
                                      style={{ background: C.rose, color: "#1a0008" }}>
                                      Liberar
                                    </button>
                                    <button type="button"
                                      onClick={() => setReemplazando({ eventoId: c.id, personaId: integrante.personaId, nuevoId: "" })}
                                      className="text-[10px] font-medium px-2 py-1 rounded"
                                      style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }}>
                                      Reemplazar
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] shrink-0" style={{ color: C.dim }}>
                                    Solo admin o producción puede liberar
                                  </span>
                                )}
                              </div>
                              {/* UI de reemplazo inline */}
                              {esReemplazando && (
                                <div className="flex gap-1.5 items-center mt-1 flex-wrap">
                                  <select
                                    value={reemplazando.nuevoId}
                                    onChange={(e) => setReemplazando((prev) => ({ ...prev, nuevoId: e.target.value }))}
                                    className="text-xs px-2 py-1 rounded flex-1 min-w-0"
                                    style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}>
                                    <option value="">Elegir reemplazo en "{c.nombre}"…</option>
                                    {personas
                                      .filter((p) => p.id !== integrante.personaId && !(c.integrantes || []).some((x) => x.personaId === p.id))
                                      .map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                                  </select>
                                  <button type="button" disabled={!reemplazando.nuevoId}
                                    onClick={async () => {
                                      await onReemplazarEnEvento(c.id, integrante.personaId, reemplazando.nuevoId);
                                      setReemplazando(null);
                                    }}
                                    className="text-[10px] font-medium px-2 py-1 rounded shrink-0"
                                    style={{ background: reemplazando.nuevoId ? C.gold : C.panel2, color: reemplazando.nuevoId ? C.onGold : C.dim }}>
                                    Confirmar
                                  </button>
                                  <button type="button" onClick={() => setReemplazando(null)}
                                    className="text-[10px] px-2 py-1 rounded shrink-0"
                                    style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <button onClick={addIntegrante} className="self-start text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md mt-1"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
              <Plus size={14} /> Agregar integrante
            </button>
          </div>
        </Seccion>

        {/* Equipo técnico externo */}
        <Seccion titulo="Equipo técnico externo" icon={<Users size={15} color="#9b8cff" />}>
          <div className="sm:col-span-2 grid gap-2">
            <p className="text-xs" style={{ color: C.dim }}>
              Equipo aportado por otra productora. Útil para los créditos en
              redes sociales. No usa el listado interno de personal.
            </p>
            {equipoExterno.map((i, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <Input value={i.nombre} onChange={(v) => setExterno(idx, "nombre", v)} placeholder="Nombre y apellido" />
                <select value={i.rol || ""} onChange={(e) => setExterno(idx, "rol", e.target.value)}
                  className="text-sm px-3 py-2 rounded-md"
                  style={{ background: C.panel2, border: `1px solid ${C.border}`, color: i.rol ? C.text : C.dim, colorScheme: "dark" }}>
                  <option value="" style={{ color: C.dim }}>Rol…</option>
                  {ROLES_EQUIPO_TECNICO.map((r) => <option key={r} value={r} style={{ background: C.panel2, color: C.text }}>{r}</option>)}
                </select>
                <IconBtn onClick={() => delExterno(idx)} title="Quitar" danger><X size={16} /></IconBtn>
              </div>
            ))}
            <button onClick={addExterno} className="self-start text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-md mt-1"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
              <Plus size={14} /> Agregar técnico externo
            </button>
          </div>
        </Seccion>

        {/* Dirección */}
        <Seccion titulo="Dirección" icon={<Phone size={15} color={C.amber} />}>
          <Field label="Director" full>
            <Input value={f.director.nombre} onChange={(v) => setDir("nombre", v)} placeholder="Nombre del director" />
          </Field>
          <Field label="Teléfono">
            <Input value={f.director.telefono} onChange={(v) => setDir("telefono", v)} placeholder="+54 9 11 ..." />
          </Field>
          <Field label="Email">
            <Input type="email" value={f.director.email} onChange={(v) => setDir("email", v)} placeholder="director@ejemplo.com" />
          </Field>
        </Seccion>

        {/* Facturación */}
        <Seccion titulo="Facturación" icon={<DollarSign size={15} color={C.green} />}>
          <Field label="Cliente" full>
            <select
              value={f.clienteId || "__nuevo"}
              onChange={(e) => seleccionarCliente(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: f.clienteId ? C.text : C.dim, colorScheme: "dark" }}>
              <option value="__nuevo" style={{ background: C.panel2, color: C.dim }}>➕ Otro / nuevo cliente (escribir a mano)</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id} style={{ background: C.panel2, color: C.text }}>
                  {c.razonSocial}{c.cuit ? ` — CUIT ${c.cuit}` : ""}
                </option>
              ))}
            </select>
            {!f.clienteId && (
              <p className="text-[10px] mt-1" style={{ color: C.dim }}>
                Si el cliente no está en la lista, completá razón social y CUIT: se guarda solo para futuros eventos.
              </p>
            )}
          </Field>
          <Field label="Razón social">
            <Input value={f.razonSocial} onChange={(v) => set("razonSocial", v)} placeholder="Razón social" />
          </Field>
          <Field label="CUIT">
            <Input value={f.cuit} onChange={(v) => set("cuit", v)} placeholder="30-12345678-9" />
          </Field>

          <Field label="Distribución" full>
            <div className="grid sm:grid-cols-3 gap-2">
              {DISTRIBUCION_OPCIONES.map((o) => {
                const active = (f.distribucion || "M1") === o.value;
                return (
                  <button
                    type="button"
                    key={o.value}
                    onClick={() => set("distribucion", o.value)}
                    className="text-left rounded-md px-3 py-2 transition-colors"
                    style={{
                      background: active ? C.gold : C.panel2,
                      color: active ? C.onGold : C.text,
                      border: `1px solid ${active ? C.gold : C.border}`,
                    }}
                  >
                    <div className="text-sm font-semibold">{o.label}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: active ? C.onGold : C.dim }}>{o.help}</div>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Moneda">
            <Select value={f.moneda} onChange={(v) => set("moneda", v)} options={MONEDAS} />
          </Field>
          {f.moneda === "USD" && (
            <Field label="Tipo de cambio USD → ARS">
              <Input type="number" value={f.tipoCambio || ""} onChange={(v) => set("tipoCambio", v)} placeholder="Ej: 1200" />
              <span className="text-[10px] mt-1 block" style={{ color: C.dim }}>Valor del dólar en pesos al momento del evento</span>
            </Field>
          )}
          <Field label="Cant. facturas a emitir">
            <Input type="number" min="1" value={f.cantFacturas} onChange={(v) => {
              const n = Number(v) || 0;
              set("cantFacturas", v);
              if (n > 1) {
                setF((p) => {
                  const prev = p.facturasDesglose || [];
                  const arr = Array.from({ length: n }, (_, i) => prev[i] || { montoM1: "", montoM2: "" });
                  return { ...p, facturasDesglose: arr };
                });
              } else {
                set("facturasDesglose", []);
              }
            }} placeholder="1" />
          </Field>

          {/* Montos: si hay más de 1 factura, desglose por factura */}
          {(Number(f.cantFacturas) || 0) > 1 ? (
            <div className="sm:col-span-2 grid gap-2">
              <p className="text-[10px]" style={{ color: C.dim }}>Ingresá el monto de cada factura por separado:</p>
              {(f.facturasDesglose || []).map((d, idx) => (
                <div key={idx} className="rounded-lg p-3" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
                  <span className="text-[11px] font-semibold block mb-1.5" style={{ color: C.amber }}>Factura {idx + 1}</span>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                      <div>
                        <label className="text-[10px] block mb-1" style={{ color: C.dim }}>M1 (neto, sin IVA)</label>
                        <Input type="number" value={d.montoM1} onChange={(v) => {
                          setF((p) => {
                            const arr = [...(p.facturasDesglose || [])];
                            arr[idx] = { ...arr[idx], montoM1: v };
                            return { ...p, facturasDesglose: arr };
                          });
                        }} placeholder="0" />
                      </div>
                    )}
                    {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                      <div>
                        <label className="text-[10px] block mb-1" style={{ color: C.dim }}>M2 (efectivo)</label>
                        <Input type="number" value={d.montoM2} onChange={(v) => {
                          setF((p) => {
                            const arr = [...(p.facturasDesglose || [])];
                            arr[idx] = { ...arr[idx], montoM2: v };
                            return { ...p, facturasDesglose: arr };
                          });
                        }} placeholder="0" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {(f.distribucion === "M1" || f.distribucion === "MIXTO") && (
                <>
                  <Field label="Monto M1 (neto, sin IVA)">
                    <Input type="number" value={f.montoM1} onChange={(v) => set("montoM1", v)} placeholder="0" />
                  </Field>
                  <Field label="Monto M1 + IVA (auto)">
                    <div className="font-mono text-sm px-3 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
                      {fmtMoneda(conIva(f.montoM1), f.moneda)}
                    </div>
                  </Field>
                </>
              )}

              {(f.distribucion === "M2" || f.distribucion === "MIXTO") && (
                <Field label="Monto M2 (efectivo, sin IVA)" full={f.distribucion === "M2"}>
                  <Input type="number" value={f.montoM2} onChange={(v) => set("montoM2", v)} placeholder="0" />
                </Field>
              )}
            </>
          )}

          <Field label="Total facturable (auto)" full>
            <div className="font-mono text-sm px-3 py-2 rounded-md flex items-center justify-between" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.gold }}>
              {(() => {
                let m1 = Number(f.montoM1) || 0;
                let m2 = Number(f.montoM2) || 0;
                if ((Number(f.cantFacturas) || 0) > 1 && f.facturasDesglose?.length > 0) {
                  m1 = f.facturasDesglose.reduce((s, d) => s + (Number(d.montoM1) || 0), 0);
                  m2 = f.facturasDesglose.reduce((s, d) => s + (Number(d.montoM2) || 0), 0);
                }
                const total = m1 * 1.21 + m2;
                return (
                  <>
                    <span>{fmtMoneda(total, f.moneda)}</span>
                    <span className="text-[11px]" style={{ color: C.dim }}>
                      {f.distribucion === "M1" && "= M1 + IVA"}
                      {f.distribucion === "M2" && "= efectivo M2"}
                      {f.distribucion === "MIXTO" && "= (M1 + IVA) + efectivo M2"}
                    </span>
                  </>
                );
              })()}
            </div>
          </Field>

          <Field label="Medio de pago">
            <Input value={f.medioPago} onChange={(v) => set("medioPago", v)} placeholder="Transferencia, efectivo…" />
          </Field>
          <Field label="Forma de pago">
            <Input value={f.formaPago} onChange={(v) => set("formaPago", v)} placeholder="Contado, 30 días, 2 semanas…" />
            <span className="text-[10px] mt-1 block" style={{ color: C.dim }}>Escribí los días/semanas/meses para activar alertas de vencimiento (ej: 30 días, 2 semanas, 1 mes)</span>
          </Field>

          <Field label="Cronograma de pagos / facturación" full>
            <div className="rounded-lg p-2.5" style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
              <div className="grid gap-2">
                {(f.cuotasPago || []).map((c, idx) => (
                  <div key={c.id || idx} className="rounded-md p-2" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Input value={c.label} onChange={(v) => setCuota(idx, "label", v)} placeholder="Ej: Anticipo, Saldo…" />
                      <IconBtn onClick={() => quitarCuota(idx)} title="Quitar" danger><X size={14} /></IconBtn>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Días desde el evento</label>
                        <Input type="number" value={c.dias} onChange={(v) => setCuota(idx, "dias", v)} placeholder="Ej: 0, 30…" />
                      </div>
                      <div>
                        <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>o fecha fija</label>
                        <Input type="date" value={c.fecha} onChange={(v) => setCuota(idx, "fecha", v)} />
                      </div>
                    </div>
                    <div className="mt-1.5">
                      <label className="text-[10px] block mb-0.5" style={{ color: C.dim }}>Monto (opcional)</label>
                      <Input type="number" value={c.monto} onChange={(v) => setCuota(idx, "monto", v)} placeholder="0" />
                    </div>
                  </div>
                ))}
              </div>
              <button type="button" onClick={agregarCuota} className="w-full mt-2 text-xs font-medium px-3 py-1.5 rounded-md flex items-center justify-center gap-1.5"
                style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.gold }}>
                <Plus size={13} /> Agregar cuota
              </button>
              <span className="text-[10px] mt-1.5 block" style={{ color: C.dim }}>
                Cargá cada hito por separado (ej: "Anticipo" a 0 días, "Saldo" a 30 días) para que el detalle muestre las fechas de pago o facturación de cada uno.
              </span>
            </div>
          </Field>

          <div className="sm:col-span-2 text-xs px-3 py-2 rounded-md flex items-start gap-2" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
            <Paperclip size={14} className="mt-0.5 shrink-0" />
            <span>
              Las <strong style={{ color: C.text }}>facturas</strong> y <strong style={{ color: C.text }}>comprobantes de pago</strong> se cargan como archivo
              desde el detalle del evento, una vez creado. Lo mismo aplica para los marcadores
              "Facturado", "Comprobante de pago" y "Facturado total".
            </span>
          </div>
        </Seccion>

        {/* Observaciones */}
        <Seccion titulo="Observaciones" icon={<FileText size={15} color={C.dim} />}>
          <div className="sm:col-span-2">
            <textarea value={f.observaciones} onChange={(e) => set("observaciones", e.target.value)}
              rows={4} placeholder="Notas, pendientes, detalles del set…"
              className="w-full text-sm px-3 py-2 rounded-md resize-y"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
          </div>
        </Seccion>

        <div className="flex gap-2 justify-end pb-8">
          <button onClick={onCancel} className="text-sm px-4 py-2 rounded-md" style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>Cancelar</button>
          <button onClick={submit} disabled={guardando} className="text-sm font-medium px-5 py-2 rounded-md flex items-center gap-1.5"
            style={{ background: C.gold, color: C.onGold, opacity: guardando ? 0.6 : 1, cursor: guardando ? "wait" : "pointer" }}>
            <Check size={16} /> {guardando ? "Guardando…" : "Guardar evento"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- form primitives ---------- */
function Seccion({ titulo, icon, children }) {
  return (
    <section className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-3.5">{icon}<h2 className="text-sm font-semibold">{titulo}</h2></div>
      <div className="grid sm:grid-cols-2 gap-3.5">{children}</div>
    </section>
  );
}
function Field({ label, full, children }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="block text-[12px] mb-1.5" style={{ color: C.dim }}>{label}</label>
      {children}
    </div>
  );
}
function Input({ value, onChange, onKeyDown, placeholder, type = "text", min }) {
  return (
    <input type={type} value={value} onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      min={min}
      className="w-full text-sm px-3 py-2 rounded-md"
      style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
  );
}
function Select({ value, onChange, options, placeholder, compact }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className={`text-sm px-3 py-2 rounded-md ${compact ? "" : "w-full"}`}
      style={{ background: compact ? C.panel : C.panel2, border: `1px solid ${C.border}`, color: value ? C.text : C.dim, colorScheme: "dark" }}>
      {placeholder && <option value="" style={{ background: C.panel2, color: C.dim }}>{placeholder}</option>}
      {options.map((o) => <option key={o} value={o} style={{ background: C.panel2, color: C.text }}>{o}</option>)}
    </select>
  );
}
function SelectKV({ value, onChange, options, placeholder, compact }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className={`text-sm px-3 py-2 rounded-md ${compact ? "" : "w-full"}`}
      style={{ background: compact ? C.panel : C.panel2, border: `1px solid ${C.border}`, color: value ? C.text : C.dim, colorScheme: "dark" }}>
      {placeholder && <option value="" style={{ background: C.panel2, color: C.dim }}>{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value} style={{ background: C.panel2, color: C.text }}>{o.label}</option>)}
    </select>
  );
}
// Buscador de persona: caja de texto que filtra en vivo (por nombre) sobre una lista
// ya acotada por sector/categoría, con un desplegable de resultados clickeables.
function PersonaCombobox({ personas, value, onChange, placeholder = "Buscar integrante…", error }) {
  const [query, setQuery] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [haciaArriba, setHaciaArriba] = useState(false);
  const boxRef = useRef(null);
  const seleccionada = personas.find((p) => p.id === value);
  // Si abajo no entra el desplegable (ej. al pie de la página), lo abre hacia arriba.
  const abrir = () => {
    const r = boxRef.current?.getBoundingClientRect();
    setHaciaArriba(!!r && window.innerHeight - r.bottom < 240 && r.top > 240);
    setAbierto(true);
  };

  useEffect(() => {
    const onDocClick = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setAbierto(false); };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const filtradas = query.trim()
    ? personas.filter((p) => normalizarNombrePersona(p.nombre).includes(normalizarNombrePersona(query)))
    : personas;

  return (
    <div ref={boxRef} className="relative w-full sm:flex-1 min-w-0">
      <input
        value={abierto ? query : (seleccionada?.nombre || "")}
        onChange={(e) => { setQuery(e.target.value); if (!abierto) abrir(); if (value) onChange(""); }}
        onFocus={() => { setQuery(""); abrir(); }}
        placeholder={placeholder}
        className="w-full text-sm px-3 py-2 rounded-md"
        style={{ background: C.panel2, border: `1px solid ${error ? C.rose : C.border}`, color: C.text, colorScheme: "dark" }}
      />
      {abierto && (
        <div className={`absolute z-20 left-0 right-0 max-h-56 overflow-y-auto rounded-md shadow-lg ${haciaArriba ? "bottom-full mb-1" : "mt-1"}`}
          style={{ background: C.panel2, border: `1px solid ${C.border}` }}>
          {filtradas.length === 0 ? (
            <div className="text-xs px-3 py-2" style={{ color: C.dim }}>Sin resultados</div>
          ) : filtradas.map((p) => (
            <button key={p.id} type="button"
              onClick={() => { onChange(p.id); setQuery(""); setAbierto(false); }}
              className="w-full text-left text-sm px-3 py-2 hover:opacity-80 transition-opacity"
              style={{ color: C.text, background: p.id === value ? `${C.gold}22` : "transparent" }}>
              {p.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className="flex items-center gap-2 text-sm"
      style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.55 : 1 }}
      title={disabled ? "No tenés permiso para cambiar esto" : undefined}
    >
      <span className="grid place-items-center rounded transition-colors" style={{
        width: 20, height: 20, background: checked ? C.gold : C.panel2,
        border: `1px solid ${checked ? C.gold : C.border}`,
      }}>
        {checked && <Check size={14} color={C.onGold} />}
      </span>
      <span style={{ color: checked ? C.text : C.dim }}>{label}</span>
    </button>
  );
}
function IconBtn({ onClick, children, title, danger }) {
  return (
    <button onClick={onClick} title={title}
      className="grid place-items-center rounded-md transition-colors"
      style={{ width: 32, height: 32, background: C.panel2, border: `1px solid ${C.border}`, color: danger ? C.rose : C.dim }}
      onMouseEnter={(e) => e.currentTarget.style.color = danger ? C.rose : C.text}
      onMouseLeave={(e) => e.currentTarget.style.color = danger ? C.rose : C.dim}>
      {children}
    </button>
  );
}

/* ====================== LOGIN ====================== */
function Login({ onLogin, bootError, seedInfo, hayUsuarios }) {
  const [nombre, setNombre] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      await onLogin(nombre, password);
    } catch (err) {
      setError(err.message || "No se pudo iniciar sesión.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      style={{ background: C.bg, color: C.text, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
      className="min-h-screen w-full flex items-center justify-center px-4"
    >
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-6 justify-center">
          <img src="/logo.png" alt="Cacodelphia" style={{ height: 44 }} className="object-contain" />
          <div className="leading-tight">
            <div className="font-semibold tracking-tight">Sistema eventos Cacodelphia</div>
            <div style={{ color: C.dim }} className="text-[11px] font-mono">Estudios</div>
          </div>
        </div>

        {bootError && (
          <div className="mb-4 p-3 rounded-md text-xs flex items-start gap-2"
               style={{ background: `${C.rose}1a`, border: `1px solid ${C.rose}40`, color: C.rose }}>
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>{bootError}</span>
          </div>
        )}

        <form onSubmit={submit} className="rounded-xl p-5"
              style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <h1 className="text-base font-semibold mb-4 flex items-center gap-2">
            <KeyRound size={16} color={C.gold} /> Iniciar sesión
          </h1>

          <label className="text-xs block mb-1" style={{ color: C.dim }}>Usuario</label>
          <Input value={nombre} onChange={setNombre} placeholder="Usuario" />

          <label className="text-xs block mb-1 mt-3" style={{ color: C.dim }}>Contraseña</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••"
            autoComplete="current-password"
            className="w-full text-sm px-3 py-2 rounded-md"
            style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}
          />

          {error && (
            <div className="mt-3 text-xs flex items-center gap-1.5" style={{ color: C.rose }}>
              <AlertTriangle size={12} /> {error}
            </div>
          )}

          <button
            type="submit"
            disabled={cargando}
            className="mt-4 w-full text-sm font-medium px-4 py-2.5 rounded-md flex items-center justify-center gap-1.5"
            style={{ background: C.gold, color: C.onGold, opacity: cargando ? 0.6 : 1 }}
          >
            {cargando ? "Verificando…" : (<><KeyRound size={14} /> Entrar</>)}
          </button>

          {!hayUsuarios && !bootError && (
            <p className="text-[11px] mt-3 text-center" style={{ color: C.dim }}>
              Inicializando usuarios… recargá la página si tarda más de unos segundos.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

/* ====================== USUARIOS (admin) ====================== */
function Usuarios({ usuarios, actual, onCrear, onActualizar, onCambiarPassword, onBorrar }) {
  const [creando, setCreando] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoPass, setNuevoPass] = useState("");
  const [mostrarNuevoPass, setMostrarNuevoPass] = useState(false);
  const [nuevoRol, setNuevoRol] = useState("produccion");
  const [editPassId, setEditPassId] = useState(null);
  const [editPassValor, setEditPassValor] = useState("");
  const [mostrarEditPass, setMostrarEditPass] = useState(false);
  const [editRolId, setEditRolId] = useState(null);
  const [editRolValor, setEditRolValor] = useState("");
  const [passVisibles, setPassVisibles] = useState({});
  const togglePassVisible = (id) => setPassVisibles((p) => ({ ...p, [id]: !p[id] }));

  const rolLabel = (r) => ROLES.find((x) => x.value === r)?.label || r;

  const crear = async () => {
    try {
      await onCrear({ nombre: nuevoNombre, password: nuevoPass, rol: nuevoRol });
      setNuevoNombre(""); setNuevoPass(""); setNuevoRol("produccion");
      setCreando(false);
    } catch (e) {
      alert("No se pudo crear el usuario: " + e.message);
    }
  };

  const guardarPass = async (id) => {
    try {
      await onCambiarPassword(id, editPassValor);
      setEditPassId(null); setEditPassValor("");
      alert("Contraseña actualizada.");
    } catch (e) {
      alert("No se pudo cambiar la contraseña: " + e.message);
    }
  };

  const guardarRol = async (u) => {
    try {
      await onActualizar({ id: u.id, rol: editRolValor });
      setEditRolId(null);
    } catch (e) {
      alert("No se pudo cambiar el rol: " + e.message);
    }
  };

  const toggleActivo = async (u) => {
    if (u.id === actual.id && u.activo) {
      alert("No podés desactivar tu propio usuario.");
      return;
    }
    try { await onActualizar({ id: u.id, activo: !u.activo }); }
    catch (e) { alert("No se pudo actualizar el usuario: " + e.message); }
  };

  const borrar = async (u) => {
    if (u.id === actual.id) { alert("No podés borrar tu propio usuario."); return; }
    if (!confirm(`¿Borrar al usuario "${u.nombre}"? Esta acción no se puede deshacer.`)) return;
    try { await onBorrar(u.id); }
    catch (e) { alert("No se pudo borrar el usuario: " + e.message); }
  };

  return (
    <div className="fade max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold flex-1">Usuarios</h1>
        {!creando && (
          <button onClick={() => setCreando(true)}
            className="text-sm font-medium px-3 py-1.5 rounded-md flex items-center gap-1.5"
            style={{ background: C.gold, color: C.onGold }}>
            <Plus size={15} /> Agregar usuario
          </button>
        )}
      </div>

      <p className="text-xs mb-4" style={{ color: C.dim }}>
        Cada usuario tiene un rol que define qué puede hacer en el panel. Los
        roles se pueden ampliar en el futuro; por ahora hay {ROLES.length}.
      </p>

      {creando && (
        <div className="rounded-xl p-4 mb-4 grid sm:grid-cols-2 gap-3" style={{ background: C.panel, border: `1px solid ${C.border}` }}>
          <Field label="Nombre de usuario">
            <Input value={nuevoNombre} onChange={setNuevoNombre} placeholder="username" />
          </Field>
          <Field label="Contraseña">
            <div className="relative">
              <input
                type={mostrarNuevoPass ? "text" : "password"}
                value={nuevoPass}
                onChange={(e) => setNuevoPass(e.target.value)}
                placeholder="mínimo 4 caracteres"
                className="w-full text-sm px-3 py-2 pr-9 rounded-md"
                style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}
              />
              <button type="button" onClick={() => setMostrarNuevoPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2"
                style={{ color: C.dim }}>
                {mostrarNuevoPass ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </Field>
          <Field label="Rol" full>
            <select value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value} style={{ background: C.panel2, color: C.text }}>
                  {r.label} — {r.desc}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2 flex gap-2 justify-end">
            <button onClick={() => { setCreando(false); setNuevoNombre(""); setNuevoPass(""); }}
              className="text-sm px-4 py-2 rounded-md"
              style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}>
              Cancelar
            </button>
            <button onClick={crear} className="text-sm font-medium px-5 py-2 rounded-md flex items-center gap-1.5"
              style={{ background: C.gold, color: C.onGold }}>
              <Check size={16} /> Crear
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-2">
        {usuarios.map((u) => {
          const yo = u.id === actual.id;
          return (
            <div key={u.id} className="rounded-xl p-3.5"
                 style={{ background: C.panel, border: `1px solid ${C.border}`, opacity: u.activo ? 1 : 0.6 }}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{u.nombre}</span>
                    {yo && <Badge color={C.gold}>Vos</Badge>}
                    {!u.activo && <Badge color={C.dim}>Desactivado</Badge>}
                  </div>
                  {/* Contraseña actual visible para el admin */}
                  <div className="flex items-center gap-1.5 mt-1">
                    <KeyRound size={11} color={C.dim} />
                    <span className="text-[11px]" style={{ color: C.dim }}>Contraseña:</span>
                    {u.passwordVisible ? (
                      <>
                        <span className="text-[11px] font-mono" style={{ color: passVisibles[u.id] ? C.text : C.dim }}>
                          {passVisibles[u.id] ? u.passwordVisible : "●".repeat(u.passwordVisible.length)}
                        </span>
                        <button type="button" onClick={() => togglePassVisible(u.id)} style={{ color: C.dim, lineHeight: 1 }}>
                          {passVisibles[u.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] italic" style={{ color: C.dim }}>sin registro (cambiala para guardarla)</span>
                    )}
                  </div>
                  <div className="text-xs mt-1 flex items-center gap-2 flex-wrap" style={{ color: C.dim }}>
                    {editRolId === u.id ? (
                      <>
                        <select value={editRolValor} onChange={(e) => setEditRolValor(e.target.value)}
                          className="text-xs px-2 py-1 rounded"
                          style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}>
                          {ROLES.map((r) => (
                            <option key={r.value} value={r.value} style={{ background: C.panel2, color: C.text }}>{r.label}</option>
                          ))}
                        </select>
                        <IconBtn onClick={() => guardarRol(u)} title="Guardar rol"><Check size={14} /></IconBtn>
                        <IconBtn onClick={() => setEditRolId(null)} title="Cancelar"><X size={14} /></IconBtn>
                      </>
                    ) : (
                      <>
                        <Badge color={C.gold}>{rolLabel(u.rol)}</Badge>
                        <span style={{ color: C.dim }}>{ROLES.find((r) => r.value === u.rol)?.desc || ""}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex gap-1 flex-wrap">
                  {editRolId !== u.id && (
                    <button
                      onClick={() => { setEditRolId(u.id); setEditRolValor(u.rol); }}
                      title="Cambiar rol"
                      className="text-xs px-2 py-1.5 rounded-md flex items-center gap-1"
                      style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}
                    >
                      <UserCog size={12} /> Rol
                    </button>
                  )}
                  <button
                    onClick={() => { setEditPassId(u.id); setEditPassValor(""); }}
                    title="Cambiar contraseña"
                    className="text-xs px-2 py-1.5 rounded-md flex items-center gap-1"
                    style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.dim }}
                  >
                    <KeyRound size={12} /> Contraseña
                  </button>
                  <button
                    onClick={() => toggleActivo(u)}
                    className="text-xs px-2 py-1.5 rounded-md"
                    style={{ background: C.panel2, border: `1px solid ${C.border}`, color: u.activo ? C.dim : C.amber }}
                  >
                    {u.activo ? "Desactivar" : "Activar"}
                  </button>
                  <IconBtn onClick={() => borrar(u)} title="Borrar usuario" danger><Trash2 size={14} /></IconBtn>
                </div>
              </div>

              {editPassId === u.id && (
                <div className="flex gap-2 mt-3 pt-3" style={{ borderTop: `1px solid ${C.border}` }}>
                  <div className="relative flex-1">
                    <input
                      type={mostrarEditPass ? "text" : "password"}
                      value={editPassValor}
                      onChange={(e) => setEditPassValor(e.target.value)}
                      placeholder="Nueva contraseña (mínimo 4 caracteres)"
                      className="w-full text-sm px-3 py-2 pr-9 rounded-md"
                      style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }}
                    />
                    <button type="button" onClick={() => setMostrarEditPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2"
                      style={{ color: C.dim }}>
                      {mostrarEditPass ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  <button onClick={() => guardarPass(u.id)}
                    className="text-sm font-medium px-3 py-2 rounded-md flex items-center gap-1.5"
                    style={{ background: C.gold, color: C.onGold }}>
                    <Check size={14} /> Guardar
                  </button>
                  <IconBtn onClick={() => { setEditPassId(null); setEditPassValor(""); setMostrarEditPass(false); }} title="Cancelar"><X size={14} /></IconBtn>
                </div>
              )}
            </div>
          );
        })}
        {usuarios.length === 0 && (
          <div className="rounded-xl text-center py-10 px-4" style={{ background: C.panel, border: `1px dashed ${C.border}` }}>
            <p className="text-sm" style={{ color: C.dim }}>No hay usuarios cargados todavía.</p>
          </div>
        )}
      </div>
    </div>
  );
}
