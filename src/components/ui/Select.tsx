"use client";

import * as RadixSelect from "@radix-ui/react-select";
import { LuCheck, LuChevronDown } from "react-icons/lu";

export type SelectOption = { value: string; label: string };

/**
 * The app's dropdown: a styled, accessible select built on Radix UI. Keyboard
 * navigation, typeahead and screen-reader semantics come from Radix; the look
 * comes from the design tokens, so the open menu matches the app instead of
 * the operating system.
 */
export function Select({
  value,
  onValueChange,
  options,
  id,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
}) {
  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <RadixSelect.Trigger id={id} className="select__trigger" aria-label={ariaLabel}>
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon className="select__chevron">
          <LuChevronDown size={16} aria-hidden />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          className="select__content"
          position="popper"
          sideOffset={6}
          // Escape should close only this menu, never a dialog it sits in.
          onEscapeKeyDown={(e) => e.stopPropagation()}
        >
          <RadixSelect.Viewport className="select__viewport">
            {options.map((o) => (
              <RadixSelect.Item key={o.value} value={o.value} className="select__item">
                <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="select__check">
                  <LuCheck size={14} aria-hidden />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
