import path from "node:path";

export function ensureTrailingNewline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

export function slugifyFileName(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

export function pascalCase(value: string): string {
  const sanitized = value
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, " ")
    .trim();

  if (!sanitized) {
    return "GeneratedArtifact";
  }

  return sanitized
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

export function indent(text: string, prefix = "  "): string {
  return text
    .split("\n")
    .map((line) => (line.length ? `${prefix}${line}` : line))
    .join("\n");
}

export function toPosixPath(value: string): string {
  return value.split(path.sep).join(path.posix.sep);
}
