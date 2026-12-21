/**
 * Browser-side caller for the write API (/api/notes…). Turns every outcome
 * into { ok, status, data } so components can branch on conflicts without
 * try/catch noise.
 */

export type WriteResult<T = Record<string, unknown>> = {
  ok: boolean;
  status: number;
  data: T & { error?: string; exists?: boolean; conflict?: boolean; href?: string };
};

export async function writeJson<T = Record<string, unknown>>(
  url: string,
  method: "POST" | "PUT" | "DELETE",
  body: unknown,
): Promise<WriteResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as WriteResult<T>["data"];
    if (!res.ok && !data.error) data.error = `Request failed (${res.status}).`;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error. Check your connection and try again." } as WriteResult<T>["data"] };
  }
}
