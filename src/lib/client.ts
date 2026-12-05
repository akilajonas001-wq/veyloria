export async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
    credentials: "same-origin",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || "Não foi possível concluir a ação.") as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return data as T;
}

export function postJson<T = unknown>(url: string, body: unknown) {
  return apiFetch<T>(url, { method: "POST", body: JSON.stringify(body) });
}

export function patchJson<T = unknown>(url: string, body: unknown) {
  return apiFetch<T>(url, { method: "PATCH", body: JSON.stringify(body) });
}

export function deleteJson<T = unknown>(url: string) {
  return apiFetch<T>(url, { method: "DELETE" });
}

export async function uploadImage(file: File, category: string, extra?: Record<string, string>) {
  const form = new FormData();
  form.set("file", file);
  form.set("category", category);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
  }
  return apiFetch<{ url: string }>("/api/upload", { method: "POST", body: form });
}
