import {
  BARBER_WHATSAPP,
  MONTH_NAMES,
  formatDateISO,
  minutesToTime,
  normalizeInstagram,
  normalizePhone,
  normalizeServiceGroup,
  timeToMinutes
} from "./config.js";
import { postToSheets } from "./api.js";
import { state } from "./state.js";

function buildWhatsAppUrl(phoneDigits, message) {
  const cleanPhone = (phoneDigits || "").replace(/\D/g, "");
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

function buildBarberWhatsAppMessage(appt) {
  return (
    `💈 *Nueva Cita — Barbería Bando Cuts*\n` +
    `• *Cliente:* ${appt.clientName}\n` +
    `• *Instagram:* ${appt.clientInstagram || "No indicado"}\n` +
    `• *Teléfono:* ${appt.clientPhone}\n` +
    `• *Servicio:* ${appt.serviceName} (${appt.duration} min — $${appt.price})\n` +
    `• *Fecha:* ${appt.date}\n` +
    `• *Hora:* ${appt.time}`
  );
}

function setupWhatsAppButtons(appt) {
  const waBox = document.getElementById("waShareBox");
  const barberMsg = buildBarberWhatsAppMessage(appt);
  const clientMsg =
    `💈 *Confirmación de Cita — Barbería Bando Cuts*\n` +
    `Hola ${appt.clientName}, tu cita ha sido registrada:\n` +
    `• *Instagram:* ${appt.clientInstagram || "No indicado"}\n` +
    `• *Servicio:* ${appt.serviceName} (${appt.duration} min — $${appt.price})\n` +
    `• *Fecha:* ${appt.date}\n` +
    `• *Hora:* ${appt.time}\n` +
    `• *WhatsApp barbería:* +${BARBER_WHATSAPP}`;

  document.getElementById("waBarberLink").href = buildWhatsAppUrl(BARBER_WHATSAPP, barberMsg);
  document.getElementById("waClientLink").href = buildWhatsAppUrl(normalizePhone(appt.clientPhone), clientMsg);
  waBox.classList.remove("hidden");
  return barberMsg;
}

export function getSelectedServices() {
  return state.services.filter((s) => state.selectedServiceIds.includes(s.id));
}

export function getRequiredSlotsCount() {
  const chosen = getSelectedServices();
  if (!chosen.length) return 1;
  if (chosen.some((s, idx) => normalizeServiceGroup(s, idx) === "combo")) return 2;
  return chosen.length >= 2 ? 2 : 1;
}

function getOccupiedMinutesForDate(dateStr) {
  const sourceList = state.isAdmin ? state.appointments : state.bookedSlots;
  const occupied = new Set();

  sourceList
    .filter((a) => a.date === dateStr)
    .forEach((a) => {
      const startMin = timeToMinutes(a.time);
      const blocks = Math.max(1, Math.ceil((Number(a.duration) || 30) / 30));
      for (let i = 0; i < blocks; i++) occupied.add(startMin + i * 30);
    });

  return occupied;
}

function canFitSlot(startMin, requiredSlots, occupiedSet, endMinutes) {
  for (let i = 0; i < requiredSlots; i++) {
    const blockMin = startMin + i * 30;
    if (blockMin >= endMinutes || occupiedSet.has(blockMin)) return false;
  }
  return true;
}

export function renderCalendar() {
  const year = state.currentMonth.getFullYear();
  const month = state.currentMonth.getMonth();
  document.getElementById("monthLabel").textContent = `${MONTH_NAMES[month]} ${year}`;

  const firstDayIdx = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const container = document.getElementById("calendarDays");
  container.innerHTML = "";

  for (let i = 0; i < firstDayIdx; i++) container.appendChild(document.createElement("div"));

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    dateObj.setHours(0, 0, 0, 0);
    const iso = formatDateISO(dateObj);
    const disabled = dateObj < state.today || !state.workingDays.includes(dateObj.getDay());

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-btn";
    btn.textContent = d;
    btn.disabled = disabled;

    if (!disabled) {
      btn.addEventListener("click", () => {
        state.selectedDateStr = iso;
        state.selectedTime = null;
        renderBookingUI();
      });
    }

    if (state.selectedDateStr === iso) btn.classList.add("selected");
    container.appendChild(btn);
  }
}

export function renderTimeSlots() {
  const container = document.getElementById("timeSlots");
  const label = document.getElementById("selectedDateLabel");
  container.innerHTML = "";

  if (!state.selectedDateStr) {
    label.textContent = "Primero elige un día en el calendario.";
    return;
  }

  const requiredSlots = getRequiredSlotsCount();
  label.textContent = `Horarios para el ${state.selectedDateStr} (${requiredSlots * 30} min):`;

  const occupiedSet = getOccupiedMinutesForDate(state.selectedDateStr);
  const endMinutes = state.hours.end * 60;

  for (let m = state.hours.start * 60; m < endMinutes; m += 30) {
    const slot = minutesToTime(m);
    const isAvailable = canFitSlot(m, requiredSlots, occupiedSet, endMinutes);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    btn.innerHTML = `<span class="option-title">${slot}</span><span class="option-sub">${isAvailable ? "Disponible" : "Ocupado"}</span>`;

    if (!isAvailable) {
      btn.disabled = true;
      btn.classList.add("slot-booked");
    } else {
      btn.addEventListener("click", () => {
        state.selectedTime = slot;
        renderTimeSlots();
        updateSummary();
      });
    }

    if (state.selectedTime === slot && isAvailable) btn.classList.add("selected");
    container.appendChild(btn);
  }
}

function toggleServiceSelection(srv) {
  const group = normalizeServiceGroup(srv);
  const isSelected = state.selectedServiceIds.includes(srv.id);

  if (isSelected) {
    state.selectedServiceIds = state.selectedServiceIds.filter((id) => id !== srv.id);
  } else if (group === "combo") {
    state.selectedServiceIds = [srv.id];
  } else {
    const selectedBasics = state.selectedServiceIds.filter((id) => {
      const found = state.services.find((s) => s.id === id);
      return found && normalizeServiceGroup(found) === "basic";
    });
    if (selectedBasics.length >= 2) selectedBasics.shift();
    state.selectedServiceIds = [...selectedBasics, srv.id];
  }

  state.selectedTime = null;
  renderServices();
  renderTimeSlots();
  updateSummary();
}

export function renderServices() {
  const container = document.getElementById("servicesList");
  container.innerHTML = "";

  const basics = state.services.filter((s, i) => normalizeServiceGroup(s, i) === "basic");
  const combos = state.services.filter((s, i) => normalizeServiceGroup(s, i) === "combo");

  const buildSection = (title, list) => {
    if (!list.length) return;
    const lbl = document.createElement("div");
    lbl.className = "services-group-label";
    lbl.textContent = title;
    container.appendChild(lbl);

    const grid = document.createElement("div");
    grid.className = "services-grid";

    list.forEach((srv, idx) => {
      const duration = normalizeServiceGroup(srv, idx) === "combo" ? 60 : (Number(srv.duration) || 30);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      if (state.selectedServiceIds.includes(srv.id)) btn.classList.add("selected");

      const detailHtml = srv.detail ? `<span class="option-sub">${srv.detail}</span>` : "";
      btn.innerHTML = `
        <span class="option-title">${srv.name} — $${srv.price}</span>
        <span class="option-sub">${duration} min</span>
        ${detailHtml}
      `;
      btn.addEventListener("click", () => toggleServiceSelection(srv));
      grid.appendChild(btn);
    });

    container.appendChild(grid);
  };

  buildSection("Servicios básicos (30 min c/u · máx. 2)", basics);
  buildSection("Paquetes (60 min · solo 1)", combos);
}

export function updateSummary() {
  const chosen = getSelectedServices();
  const totalPrice = chosen.reduce((acc, s) => acc + Number(s.price || 0), 0);
  const totalDuration = chosen.length ? getRequiredSlotsCount() * 30 : 0;

  document.getElementById("sumDate").textContent = state.selectedDateStr || "Sin elegir";
  document.getElementById("sumTime").textContent = state.selectedTime || "Sin elegir";
  document.getElementById("sumDuration").textContent = `${totalDuration} min`;
  document.getElementById("sumService").textContent = chosen.length
    ? `${chosen.map((s) => s.name).join(" + ")} ($${totalPrice})`
    : "Sin elegir";
}

export function renderBookingUI() {
  renderCalendar();
  renderTimeSlots();
  renderServices();
  updateSummary();
}

export function initBookingEvents(onAfterBooking) {
  document.getElementById("prevMonth").addEventListener("click", () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() - 1, 1);
    renderCalendar();
  });

  document.getElementById("nextMonth").addEventListener("click", () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() + 1, 1);
    renderCalendar();
  });

  document.getElementById("bookingForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById("bookingMsg");
    msgEl.innerHTML = "";

    const chosen = getSelectedServices();
    if (!state.selectedDateStr || !state.selectedTime || !chosen.length) {
      msgEl.innerHTML = `<div class="msg err">Selecciona día, hora y al menos un servicio.</div>`;
      return;
    }

    const requiredSlots = getRequiredSlotsCount();
    const occupiedSet = getOccupiedMinutesForDate(state.selectedDateStr);
    if (!canFitSlot(timeToMinutes(state.selectedTime), requiredSlots, occupiedSet, state.hours.end * 60)) {
      msgEl.innerHTML = `<div class="msg err">Ese horario no tiene espacio suficiente para la duración seleccionada.</div>`;
      return;
    }

    const newAppt = {
      id: "appt_" + Date.now(),
      date: state.selectedDateStr,
      time: state.selectedTime,
      serviceId: chosen.map((s) => s.id).join(","),
      serviceName: chosen.map((s) => s.name).join(" + "),
      duration: requiredSlots * 30,
      price: chosen.reduce((acc, s) => acc + Number(s.price || 0), 0),
      clientName: document.getElementById("clientName").value.trim(),
      clientInstagram: normalizeInstagram(document.getElementById("clientInstagram").value),
      clientPhone: document.getElementById("clientPhone").value.trim()
    };

    state.appointments.push(newAppt);
    state.bookedSlots.push({ date: newAppt.date, time: newAppt.time, duration: newAppt.duration });
    onAfterBooking?.();

    const barberMsg = setupWhatsAppButtons(newAppt);
    window.open(buildWhatsAppUrl(BARBER_WHATSAPP, barberMsg), "_blank", "noopener,noreferrer");

    msgEl.innerHTML = `<div class="msg ok">¡Cita confirmada! Se abrió WhatsApp para enviar el mensaje al 7224918799.</div>`;
    e.target.reset();
    state.selectedTime = null;
    renderTimeSlots();
    updateSummary();

    await postToSheets({ action: "addAppointment", appointment: newAppt }, undefined, onAfterBooking);
  });
}