export type LabScan = {
  rev: number;
  port: number | null;
  routes: readonly ("direct" | "proxy" | "unknown")[];
};

export function batchKey(rev: number, cases: { key: string }[]) {
  return `${rev}|${cases.map((c) => c.key).join("|")}`;
}

// A match describes the scanned user file, never the running terminal.
export function baseline(
  { id, registry }: { id: string; registry: string },
  scan: LabScan,
  port: string,
  source?: string | null,
) {
  const index =
    !registry && ["github", "github-refs"].includes(id)
      ? 0
      : !registry && ["gitlab", "gitlab-refs"].includes(id)
        ? 1
        : registry &&
            registry === source &&
            /^(claude(-upgrade)?|codex|gemini)(-mirror)?$/.test(id) &&
            registry ===
              (id.endsWith("-mirror")
                ? "https://registry.npmmirror.com/"
                : "https://registry.npmjs.org/")
          ? 2
          : -1;
  const route = scan.routes[index];
  if (route === "direct") return route;
  return route === "proxy" && scan.port && String(scan.port) === port
    ? route
    : null;
}
