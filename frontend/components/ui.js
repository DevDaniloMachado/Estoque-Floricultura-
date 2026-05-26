export const money = value => Number(value || 0).toLocaleString("pt-BR", {
  style: "currency",
  currency: "BRL"
});

export const number = value => Number(value || 0).toLocaleString("pt-BR", {
  maximumFractionDigits: 3
});

export const dateTime = value => value ? new Date(value).toLocaleString("pt-BR") : "";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function optionList(values, selected = "") {
  return values.map(value => `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(value)}</option>`).join("");
}

export function field(label, name, value = "", type = "text", extra = "") {
  return `
    <label class="field">
      <span>${label}</span>
      <input name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra}>
    </label>
  `;
}

export function textarea(label, name, value = "") {
  return `
    <label class="field field-wide">
      <span>${label}</span>
      <textarea name="${name}" rows="3">${escapeHtml(value)}</textarea>
    </label>
  `;
}

export function emptyState(title, text) {
  return `<div class="empty"><strong>${title}</strong><span>${text}</span></div>`;
}

export function toast(message, tone = "success") {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.className = `toast show ${tone}`;
  setTimeout(() => element.classList.remove("show"), 3500);
}
