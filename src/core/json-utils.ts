export function stripTrailingGarbage(raw: string): string {
  const endIndex = raw.lastIndexOf("}");
  if (endIndex === -1) {
    return raw;
  }
  return raw.slice(0, endIndex + 1);
}

export function safeJsonParse<T>(raw: string, filePath: string): T {
  try {
    return JSON.parse(stripTrailingGarbage(raw)) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse JSON file ${filePath}: ${message}`);
  }
}
