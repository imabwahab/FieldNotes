"use client";

/**
 * App-wide alerts, built on Sonner. `notify` re-exports its toast API, and
 * `confirmAction` replaces window.confirm with a toast that waits for a
 * choice and resolves true only when the confirm button is pressed.
 */

import { toast } from "sonner";

export { toast as notify };

export function confirmAction({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
}: {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    toast.warning(title, {
      description,
      // Stays until the user answers; closing it counts as cancel.
      duration: Infinity,
      action: { label: confirmLabel, onClick: () => settle(true) },
      cancel: { label: cancelLabel, onClick: () => settle(false) },
      onDismiss: () => settle(false),
      onAutoClose: () => settle(false),
    });
  });
}
