import type { BindingRef } from "../core/types.js";

export function renderList(items: string[], fallback = "none"): string {
  return items.length > 0 ? items.join(", ") : fallback;
}

export function renderBindingList(bindings: BindingRef[]): string {
  if (bindings.length === 0) {
    return "none";
  }

  return bindings
    .map((binding) =>
      binding.columnName ? `${binding.tableName}.${binding.columnName}` : binding.tableName,
    )
    .join(", ");
}

export function renderBindingLiteral(bindings: BindingRef[]): string {
  return JSON.stringify(bindings);
}
