export function sharePointUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !url.hostname.toLowerCase().endsWith(".sharepoint.com") ||
      !/^\/(?:sites|teams)\/[^/]+(?:\/|$)/i.test(url.pathname)
    )
      return;
    url.hash = "";
    return url.href;
  } catch {
    return;
  }
}

const folderKey = (value: string) =>
  value
    .normalize("NFC")
    .replaceAll("/", "_")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

export function missingSharePointAssignments(
  titles: Iterable<string>,
  input: any,
): string[] {
  const available = new Set<string>();
  for (const part of [input.submitted, input.working]) {
    for (const value of [
      ...(part.assignments || []),
      ...part.records.map((r: any) => r?.path?.split("/")[1]),
    ])
      if (typeof value === "string") available.add(folderKey(value));
  }
  return [...titles].filter((title) => !available.has(folderKey(title)));
}
