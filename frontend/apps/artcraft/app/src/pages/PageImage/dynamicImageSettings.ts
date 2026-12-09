export function validSettings(
  entry: {
    supported_parameters: Record<
      string,
      { values?: string[]; min?: number; max?: number }
    > | null;
  },
  saved: Record<string, string | number> = {},
) {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(saved && typeof saved === "object" ? saved : {})) {
    const rule = entry.supported_parameters?.[key];
    if (!rule) continue;
    if (rule.values?.includes(String(value))) result[key] = value;
    else if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      (key === "seed"
        ? value >= 0
        : key === "n" && value >= (rule.min ?? 1) && value <= (rule.max ?? 1))
    )
      result[key] = value;
  }
  if (!result.output_format) {
    const format = entry.supported_parameters?.output_format?.values?.find(
      (v) => ["png", "jpeg", "webp", "gif"].includes(v),
    );
    if (format) result.output_format = format;
  }
  return result;
}
