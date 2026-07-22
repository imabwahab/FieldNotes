"use client";

import { useEffect } from "react";
import { startProgressSync } from "@/lib/progress-sync";

/**
 * Mounts the reading-progress sync (localStorage ⇄ /api/progress) for the whole
 * app. Renders nothing; the work happens in an effect so it's client-only. A
 * no-op unless a KV backend is configured.
 */
export function ProgressSync() {
  useEffect(() => startProgressSync(), []);
  return null;
}
