import { DAY_LABELS, normalizeServiceGroup, parseApptTimestamp } from "./config.js";
import { loadFromSheets, postToSheets, revokeAdminToken } from "./api.js";
import { renderBookingUI, renderTimeSlots, updateSummary } from "./booking.js";
import { setAdminSession, state } from "./state.js";

export function updateApptCount() {
  document.getElementById("apptCount").textContent = state.appointments.length;
}

export function applyAdminVisibility(activeTab = "booking") {
  const adminTabsEl = document.getElementById("adminTabs");
  const openLoginBtn = document.getElementById("openLoginBtn");
  const logoutAdminBtn = document.getElementById("logoutAdminBtn");

  if (!state.isAdmin) {
    adminTabsEl.classList.add("hidden");
    openLoginBtn.classList.remove("hidden");
    logoutAdminBtn.classList.add("hidden");

    document.getElementById("tab-booking").classList.remove("hidden");
    document.getElementById("tab-admin").classList.add("hidden");
    document.getElementById("tab-appointments").classList.add("hidden");
    return;
  }

  adminTabsEl.classList.remove("hidden");
  openLoginBtn.classList.add("hidden");
  logoutAdminBtn.classList.remove("hidden");

  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === activeTab);
  });

  document.getElementById("tab-booking").classList.toggle("hidden", activeTab !== "booking");
  document.getElementById("tab-admin").classList.toggle("hidden", activeTab !== "admin");
  document.getElementById("tab-appointments").classList.toggle("hidden", activeTab !== "appointments");

  if (activeTab === "admin") renderAdmin();
  if (activeTab === "appointments") renderAppointments();
}

export function renderAdmin() {
  const daysContainer = document.getElementById("workingDaysConfig");
  daysContainer.innerHTML = "";

  DAY_LABELS.forEach((lbl, idx) => {
    const label = document.createElement("label");
    label.className = "day-toggle";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.workingDays.includes(idx);
    cb.dataset.day = idx;
    label.appendChild(cb);
    label.appendChild(document.createTextNode(" " + lbl));
    daysContainer.appendChild(label);
  });

  document.getElementById("startHour").value = state.hours.start;
  document.getElementById("endHour").value = state.hours.end;

  const list = document.getElementById("adminServicesList");
  list.innerHTML = "";

  state.services.forEach((srv, idx) => {
    const groupLabel = normalizeServiceGroup(srv, idx) === "combo" ? "Paquete (60 min)" : "Básico (30 min)";
    const item = document.createElement("div");
    item.className = "list-item";
    item.innerHTML = `
      <div>
        <strong class="option-title">${srv.name}</strong>
        <span class="option-sub">${groupLabel} — $${srv.price}${srv.detail ? ` · ${srv.detail}` : ""}</span>
      </div>
      <button type="button" class="btn btn-danger" style="padding:6px 10px; font-size:0.7rem;">Eliminar</button>
    `;
    item.querySelector("button").addEventListener("click", async () => {
      state.services = state.services.filter((s) => s.id !== srv.id);
      state.selectedServiceIds = state.selectedServiceIds.filter((id) => id !== srv.id);
      renderAdmin();
      renderBookingUI();
      await postToSheets({ action: "saveServices", services: state.services });
    });
    list.appendChild(item);
  });
}

export function renderAppointments() {
  const tbody = document.getElementById("appointmentsTableBody");
  tbody.innerHTML = "";

  if (!Array.isArray(state.appointments) || state.appointments.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="option-sub">No hay citas agendadas todavía.</td></tr>`;
    return;
  }

  const filtered = state.selectedAdminDateFilter
    ? state.appointments.filter((a) => a.date === state.selectedAdminDateFilter)
    : [...state.appointments];

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="option-sub">No hay citas para el día ${state.selectedAdminDateFilter}.</td></tr>`;
    return;
  }

  const sorted = filtered.sort((a, b) => parseApptTimestamp(a) - parseApptTimestamp(b));
  const grouped = new Map();

  sorted.forEach((appt) => {
    const key = appt.date || "Sin fecha";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(appt);
  });

  grouped.forEach((dayAppts, dayKey) => {
    const headerTr = document.createElement("tr");
    headerTr.innerHTML = `
      <td colspan="7" class="day-group-header">
        Día: ${dayKey} (${dayAppts.length} ${dayAppts.length === 1 ? "cita" : "citas"})
      </td>
    `;
    tbody.appendChild(headerTr);

    dayAppts.forEach((appt) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${appt.clientName || "—"}</strong></td>
        <td>${appt.clientInstagram || "—"}</td>
        <td>${appt.serviceName || "—"}</td>
        <td>$${Number(appt.price) || 0}</td>
        <td>${appt.time} (${appt.duration || 30} min)</td>
        <td>${appt.clientPhone || "—"}</td>
        <td><button type="button" class="btn btn-danger" style="padding:6px 10px; font-size:0.7rem;">Cancelar</button></td>
      `;
      tr.querySelector("button").addEventListener("click", async () => {
        state.appointments = state.appointments.filter((a) => a.id !== appt.id);
        updateApptCount();
        renderAppointments();
        renderTimeSlots();
        await postToSheets({ action: "deleteAppointment", id: appt.id });
      });
      tbody.appendChild(tr);
    });
  });
}

export function initAdminEvents(onSyncComplete) {
  const loginModal = document.getElementById("loginModal");
  const loginPinInput = document.getElementById("adminPinInput");
  const loginError = document.getElementById("loginError");

  const closeModal = () => {
    loginError.classList.add("hidden");
    loginPinInput.value = "";
    loginModal.classList.add("hidden");
  };

  document.getElementById("openLoginBtn").addEventListener("click", () => {
    loginError.classList.add("hidden");
    loginPinInput.value = "";
    loginModal.classList.remove("hidden");
    loginPinInput.focus();
  });

  document.getElementById("cancelLoginBtn").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeModal();
  });

  loginModal.addEventListener("click", (e) => {
    if (e.target === loginModal) closeModal();
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    const json = await postToSheets({ action: "loginAdmin", pin: loginPinInput.value });

    if (json && json.ok && json.token) {
      setAdminSession(json.token);
      closeModal();
      updateApptCount();
      applyAdminVisibility("appointments");
      renderBookingUI();
    } else {
      loginError.classList.remove("hidden");
    }
  });

  document.getElementById("logoutAdminBtn").addEventListener("click", async () => {
    const tokenToRevoke = state.adminToken;
    setAdminSession("");
    updateApptCount();
    applyAdminVisibility("booking");
    renderTimeSlots();
    updateSummary();

    await revokeAdminToken(tokenToRevoke);
    await loadFromSheets(() => applyAdminVisibility("booking"), onSyncComplete);
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.isAdmin) return;
      applyAdminVisibility(btn.dataset.tab);
    });
  });

  document.getElementById("saveScheduleBtn").addEventListener("click", async () => {
    const checked = Array.from(document.querySelectorAll("#workingDaysConfig input:checked"))
      .map((cb) => Number(cb.dataset.day));
    const start = Number(document.getElementById("startHour").value);
    const end = Number(document.getElementById("endHour").value);
    const msgEl = document.getElementById("scheduleMsg");

    if (end <= start) {
      msgEl.innerHTML = `<div class="msg err">La hora de cierre debe ser mayor a la de inicio.</div>`;
      return;
    }

    state.workingDays = checked;
    state.hours = { start, end };
    renderBookingUI();
    msgEl.innerHTML = `<div class="msg ok">Días y horario guardados.</div>`;
    await postToSheets({ action: "saveSchedule", workingDays: state.workingDays, hours: state.hours });
  });

  document.getElementById("addServiceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("serviceName").value.trim().toUpperCase();
    const group = document.getElementById("serviceGroup").value;
    const duration = group === "combo" ? 60 : 30;
    const price = Number(document.getElementById("servicePrice").value);
    const detail = document.getElementById("serviceDetail").value.trim();
    if (!name) return;

    state.services.push({ id: "srv_" + Date.now(), name, group, duration, price, detail });
    e.target.reset();
    document.getElementById("serviceDuration").value = 30;
    document.getElementById("servicePrice").value = 160;
    document.getElementById("serviceDetail").value = "";
    renderAdmin();
    renderBookingUI();
    await postToSheets({ action: "saveServices", services: state.services });
  });

  document.getElementById("apptFilterDate").addEventListener("change", (e) => {
    state.selectedAdminDateFilter = e.target.value || "";
    renderAppointments();
  });

  document.getElementById("btnClearDateFilter").addEventListener("click", () => {
    state.selectedAdminDateFilter = "";
    document.getElementById("apptFilterDate").value = "";
    renderAppointments();
  });

  document.getElementById("btnExportCsv").addEventListener("click", () => {
    const rows = [["Nombre", "Instagram", "Servicio", "Duración (min)", "Costo", "Fecha", "Hora", "Teléfono"]];
    state.appointments.forEach((a) =>
      rows.push([
        a.clientName,
        a.clientInstagram || "",
        a.serviceName,
        a.duration || 30,
        a.price,
        a.date,
        a.time,
        a.clientPhone
      ])
    );
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "citas_bando_cuts.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
}