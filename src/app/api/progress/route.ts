import { NextResponse } from "next/server";
import { kvConfigured, kvGet, kvSet } from "@/lib/progress/kv";
import { mergeProgressMaps, type ProgressMap } from "@/lib/progress/store";

/**
 * Durable reading progress, backed by Upstash Redis. The browser keeps its fast
 * localStorage copy; this route is the shared truth all your devices sync to.
 *
 *   GET  -> the stored progress map (or {} when unconfigured)
 *   PUT  -> merge the posted map into the stored one, return the merged result
 *
 * When no KV backend is configured the route reports `configured: false` and the
 * client sync becomes a no-op, so the app still works on localStorage alone.
 */
export const dynamic = "force-dynamic";

/** One document per space; every device on the same deployment shares it. */
function storageKey(): string {
  const namespace = (process.env.PROGRESS_NAMESPACE ?? "").trim() || "default";
  return `reader:progress:${namespace}`;
}

function readStored(raw: string | null): ProgressMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as ProgressMap) : {};
  } catch {
    return {};
  }
}

export async function GET() {
  if (!kvConfigured()) return NextResponse.json({ configured: false, progress: {} });
  try {
    const progress = readStored(await kvGet(storageKey()));
    return NextResponse.json({ configured: true, progress });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not read progress.";
    return NextResponse.json({ configured: true, error: message }, { status: 502 });
  }
}

export async function PUT(req: Request) {
  if (!kvConfigured()) return NextResponse.json({ configured: false });
  let incoming: ProgressMap = {};
  try {
    const body = (await req.json()) as unknown;
    if (body && typeof body === "object") incoming = body as ProgressMap;
  } catch {
    return NextResponse.json({ configured: true, error: "Invalid body." }, { status: 400 });
  }

  try {
    const key = storageKey();
    const stored = readStored(await kvGet(key));
    const merged = mergeProgressMaps(stored, incoming);
    await kvSet(key, JSON.stringify(merged));
    return NextResponse.json({ configured: true, progress: merged });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not save progress.";
    return NextResponse.json({ configured: true, error: message }, { status: 502 });
  }
}
