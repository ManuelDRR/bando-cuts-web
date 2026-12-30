import {
  DEFAULT_HOURS,
  DEFAULT_SERVICES,
  DEFAULT_WORKING_DAYS,
  STORAGE_KEYS,
  normalizeServiceGroup
} from "./config.js";

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

const initialServices = readJson(STORAGE_KEYS.services, DEFAULT_SERVICES);
const initialToken = sessionStorage.getItem(STORAGE_KEYS.adminToken) || "";
const today = new Date();
today.setHours(0, 0, 0, 0);

export const state = {
  services: initialServices,
  workingDays: readJson(STORAGE_KEYS.workingDays, DEFAULT_WORKING_DAYS),
  hours: readJson(STORAGE_KEYS.hours, DEFAULT_HOURS),
  appointments: readJson(STORAGE_KEYS.appointments, []),
  bookedSlots: [],
  adminToken: initialToken,
  isAdmin: Boolean(initialToken),
  today,
  currentMonth: new Date(today.getFullYear(), today.getMonth(), 1),
  selectedDateStr: null,
  selectedTime: null,
  selectedServiceIds: [initialServices[0]?.id].filter(Boolean),
  selectedAdminDateFilter: ""
};

export function saveLocal() {
  localStorage.setItem(STORAGE_KEYS.services, JSON.stringify(state.services));
  localStorage.setItem(STORAGE_KEYS.workingDays, JSON.stringify(state.workingDays));
  localStorage.setItem(STORAGE_KEYS.hours, JSON.stringify(state.hours));
  localStorage.setItem(STORAGE_KEYS.appointments, JSON.stringify(state.appointments));
}

export function setAdminSession(token) {
  state.adminToken = token || "";
  state.isAdmin = Boolean(state.adminToken);
  if (state.adminToken) {
    sessionStorage.setItem(STORAGE_KEYS.adminToken, state.adminToken);
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.adminToken);
    state.appointments = [];
  }
}

export function applyServerData(data) {
  if (!data) return;

  if (Array.isArray(data.bookedSlots)) state.bookedSlots = data.bookedSlots;
  if (state.isAdmin && Array.isArray(data.appointments)) state.appointments = data.appointments;

  if (Array.isArray(data.services) && data.services.length > 0) {
    state.services = data.services.map((s, idx) => ({
      ...s,
      group: normalizeServiceGroup(s, idx)
    }));
  } else if (!Array.isArray(state.services) || state.services.length === 0) {
    state.services = [...DEFAULT_SERVICES];
  }

  if (Array.isArray(data.workingDays) && data.workingDays.length > 0) state.workingDays = data.workingDays;
  if (data.hours && typeof data.hours.start === "number") state.hours = data.hours;

  state.selectedServiceIds = state.selectedServiceIds.filter((id) => state.services.some((s) => s.id === id));
  if (!state.selectedServiceIds.length && state.services[0]) state.selectedServiceIds = [state.services[0].id];

  saveLocal();
}