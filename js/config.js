export const BARBER_WHATSAPP = "527224918799";
export const DEFAULT_COUNTRY_CODE = "52";
export const SHEETS_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbwKhDVAaEBKWaIdiUu2BCZINNeDLtd3n67RAefisn7Rad8uLVfKIwyVhpuqtGBOQhe7/exec";

export const STORAGE_KEYS = {
  services: "agenda_services_v3",
  workingDays: "agenda_working_days_v1",
  hours: "agenda_hours_v1",
  appointments: "agenda_appointments_v1",
  adminToken: "agenda_admin_token_v1"
};

export const DEFAULT_SERVICES = [
  { id: "corte", name: "CORTE DE CABELLO", duration: 30, price: 160, group: "basic", detail: "" },
  { id: "ceja", name: "PERFILADO DE CEJA", duration: 30, price: 40, group: "basic", detail: "" },
  { id: "barba", name: "RITUAL DE BARBA", duration: 30, price: 150, group: "basic", detail: "Arreglo y perfilado de barba y bigote, vaporizador, toalla caliente, toalla fría, masaje relajante" },
  { id: "facial", name: "FACIAL", duration: 30, price: 180, group: "basic", detail: "" },
  { id: "bando-premium", name: "BANDO PREMIUM", duration: 60, price: 230, group: "combo", detail: "Corte de cabello, lavado de cabello, perfilado de ceja, mascarilla, masaje relajante" },
  { id: "bando-elite", name: "BANDO ELITE", duration: 60, price: 350, group: "combo", detail: "Corte de cabello, lavado de cabello, perfilado de ceja, facial, masaje relajante" }
];

export const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5, 6];
export const DEFAULT_HOURS = { start: 9, end: 19 };

export const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

export const DAY_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function normalizeServiceGroup(srv, index = 0) {
  if (srv.group === "basic" || srv.group === "combo") return srv.group;
  return index >= 4 ? "combo" : "basic";
}

export function normalizeInstagram(rawIg) {
  const clean = (rawIg || "").trim().replace(/^@+/, "");
  return clean ? `@${clean}` : "";
}

export function normalizePhone(rawPhone) {
  const digits = (rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `${DEFAULT_COUNTRY_CODE}${digits}`;
  return digits;
}

export function timeToMinutes(slot) {
  const [h, m] = String(slot).split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDateISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseApptTimestamp(appt) {
  const [y, m, d] = String(appt.date || "9999-12-31").split("-").map(Number);
  const parts = String(appt.time || "23:59").split(":");
  const hh = Number(parts[0] || 23);
  const mm = Number(parts[1] || 59);
  return new Date(y || 9999, (m || 12) - 1, d || 31, hh, mm).getTime();
}