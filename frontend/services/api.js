const headers = { "Content-Type": "application/json" };

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers,
    ...options
  });
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof data === "object" && data.error ? data.error : "Erro ao processar solicitação.";
    const error = new Error(message);
    error.details = data.details || [];
    throw error;
  }
  return data;
}

export const api = {
  state: () => request("/api/state"),
  login: credentials => request("/api/login", { method: "POST", body: JSON.stringify(credentials) }),
  create: (resource, payload) => request(`/api/${resource}`, { method: "POST", body: JSON.stringify(payload) }),
  update: (resource, id, payload) => request(`/api/${resource}/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  remove: (resource, id) => request(`/api/${resource}/${id}`, { method: "DELETE" }),
  stockMovement: payload => request("/api/stock-movements", { method: "POST", body: JSON.stringify(payload) }),
  sale: payload => request("/api/sales", { method: "POST", body: JSON.stringify(payload) }),
  backup: () => request("/api/backup", { method: "POST" }),
  settings: payload => request("/api/settings", { method: "PUT", body: JSON.stringify(payload) })
};

export function download(path) {
  window.location.href = path;
}
