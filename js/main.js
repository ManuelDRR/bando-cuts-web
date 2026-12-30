import { loadFromSheets } from "./api.js";
import { initAdminEvents, renderAdmin, renderAppointments, updateApptCount, applyAdminVisibility } from "./admin.js";
import { initBookingEvents, renderBookingUI } from "./booking.js";
import { state } from "./state.js";

function refreshAllViews() {
  updateApptCount();
  renderBookingUI();
  if (state.isAdmin) {
    renderAdmin();
    renderAppointments();
  }
}

initBookingEvents(updateApptCount);
initAdminEvents(refreshAllViews);

refreshAllViews();
applyAdminVisibility("booking");
loadFromSheets(() => applyAdminVisibility("booking"), refreshAllViews);