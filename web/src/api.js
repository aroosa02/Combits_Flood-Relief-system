/**
 * Isolated API client with normalized error handling.
 * Preserves the exact FastAPI contract in relief/api.py.
 */

export class ApiError extends Error {
  constructor(message, status, offline = false) {
    super(message);
    this.status = status;
    this.offline = offline;
  }
}

async function request(path, options) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError("You appear to be offline. Reconnect to reach the ReliefDesk server.", 0, true);
  }
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new ApiError("Could not reach the ReliefDesk server. Check that uvicorn is running.", 0, true);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      typeof body.detail === "string"
        ? body.detail
        : body.error?.message || `Server returned status ${res.status}`;
    throw new ApiError(detail, res.status, false);
  }
  return body;
}

export const api = {
  getState: () => request("/api/state"),
  postMessages: (text) =>
    request("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }),
  resetState: () =>
    request("/api/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    }),
  exportText: async () => {
    const res = await fetch("/api/export");
    if (!res.ok) throw new ApiError(`Export failed (${res.status})`, res.status);
    return res.text();
  },
};
