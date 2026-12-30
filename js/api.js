import { SHEETS_WEBHOOK_URL } from "./config.js";
import { applyServerData, saveLocal, setAdminSession, state } from "./state.js";

export function setSyncStatus(text, isError = false) {
  const el = document.getElementById("syncStatus");
  el.textContent = text;
  el.style.borderColor = isError ? "rgba(239,68,68,0.5)" : "rgba(34,197,94,0.45)";
  el.style.color = isError ? "#fca5a5" : "#86efac";
}

export async function loadFromSheets(onSessionExpired, onSynced) {
  if (!SHEETS_WEBHOOK_URL) {
    setSyncStatus("Modo local");
    return;
  }

  try {
    setSyncStatus("Sincronizando...");
    const url = state.adminToken
      ? `${SHEETS_WEBHOOK_URL}?action=state&token=${encodeURIComponent(state.adminToken)}`
      : `${SHEETS_WEBHOOK_URL}?action=state`;
    const res = await fetch(url);
    const json = await res.json();

    if (json.ok && json.data) {
      if (state.adminToken && !json.isAdmin) {
        setAdminSession("");
        onSessionExpired?.();
      }
      applyServerData(json.data);
      setSyncStatus("Google Sheets conectado");
      onSynced?.();
    } else {
      setSyncStatus("Error al leer Sheets", true);
    }
  } catch {
    setSyncStatus("Sin conexión a Sheets", true);
  }
}

export async function postToSheets(payload, onSessionExpired, onSynced) {
  saveLocal();
  if (!SHEETS_WEBHOOK_URL) return { ok: false };

  try {
    setSyncStatus("Guardando...");
    const res = await fetch(SHEETS_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, token: state.adminToken })
    });
    const json = await res.json();

    if (json.unauthorized) {
      setAdminSession("");
      onSessionExpired?.();
      setSyncStatus("Sesión expirada", true);
      return json;
    }

    if (json.ok && json.data) {
      applyServerData(json.data);
      setSyncStatus("Google Sheets conectado");
      onSynced?.();
    } else if (json.ok && json.isLogout) {
      setSyncStatus("Google Sheets conectado");
    } else {
      setSyncStatus(json.error || "Error al guardar", true);
    }
    return json;
  } catch {
    setSyncStatus("Guardado local (sin red)", true);
    return { ok: false };
  }
}

export async function revokeAdminToken(tokenToRevoke) {
  if (!SHEETS_WEBHOOK_URL || !tokenToRevoke) return;
  try {
    await fetch(SHEETS_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "logoutAdmin", token: tokenToRevoke })
    });
  } catch {
    setSyncStatus("Sesión cerrada (sin red)", true);
  }
}