// Structural subset of Snapshot.sources. No paths, raw notes or installation guesses.
type Candidate = Readonly<{
  tool: string;
  purpose: string;
  layer: string;
  endpoint: string | null;
  review: boolean;
  switchable: boolean;
  bypass: boolean;
}>;

type Status = "shared" | "independent" | "unknown";
const limit = "优先级和实际生效情况未知。";
const unknown = `pnpm、Bun 的换源影响待核对。${limit}`;

function publicRow(row: Candidate) {
  return (
    row.review === false &&
    row.bypass === false &&
    (row.endpoint === "https://registry.npmjs.org/" ||
      row.endpoint === "https://registry.npmmirror.com/")
  );
}

// These exact purpose/layer pairs come from sources/js.rs. Drift is not proof.
function registryHint(rows: readonly Candidate[]): string {
  const base = rows.filter((r) => r?.tool === "npm");
  const npm = base[0];
  if (
    base.length !== 1 ||
    npm.purpose !== "默认 registry" ||
    npm.layer !== "用户 .npmrc" ||
    npm.switchable !== true ||
    // sources::npm marks a switchable mirror for route review, not a registry conflict.
    !(
      publicRow(npm) ||
      (npm.review === true &&
        npm.bypass === true &&
        npm.endpoint === "https://registry.npmmirror.com/")
    )
  )
    return unknown;

  const pnpm = rows.filter((r) => r?.tool === "pnpm");
  const bun = rows.filter((r) => r?.tool === "bun");
  const old = "10 · 源候选";
  const modern = "11 / 12 · 源候选";
  function classify(
    group: Candidate[],
    purpose: string,
    independent: string[],
  ): Status {
    const matches = group.filter((r) => r.purpose === purpose);
    const row = matches[0];
    if (matches.length !== 1 || row.switchable !== false || !publicRow(row))
      return "unknown";
    if (independent.includes(row.layer)) return "independent";
    return row.layer === "共享 .npmrc" && row.endpoint === npm.endpoint
      ? "shared"
      : "unknown";
  }

  const groups: Record<Status, string[]> = {
    shared: [],
    independent: [],
    unknown: [],
  };
  if (pnpm.some((r) => r.purpose !== old && r.purpose !== modern)) {
    groups.unknown.push("pnpm");
  } else {
    const a = classify(pnpm, old, []);
    const b = classify(pnpm, modern, ["auth.ini", "config.yaml"]);
    if (a === b) groups[a].push("pnpm");
    else {
      groups[a].push("pnpm 10");
      groups[b].push("pnpm 11/12");
    }
  }
  const status =
    bun.length === 1
      ? classify(bun, "1.5 · 源候选", [".bunfig.toml"])
      : "unknown";
  groups[status].push("Bun");

  const shared = groups.shared.join("、");
  const independent = groups.independent.join("、");
  const pending = groups.unknown.join("、");
  if (!shared && !independent) return unknown;
  const parts = [
    shared && `换源可能影响 ${shared}`,
    independent && `${independent} 有独立配置`,
    pending && `${pending} 待核对`,
  ];
  return `${parts.filter(Boolean).join("；")}。${limit}`;
}

// Informational only. Registry candidates say nothing about proxy key support.
export function npmPreviewHint(
  tool: string,
  key: string,
  sources: readonly Candidate[] | null | undefined,
): string | null {
  if (tool !== "npm") return null;
  switch (key) {
    case "registry":
      return Array.isArray(sources) ? registryHint(sources) : unknown;
    case "proxy":
    case "https-proxy":
      return `pnpm、Bun 的代理联动待核对。${limit}`;
    case "noproxy":
    case "mirror-bypass":
      return `pnpm、Bun 的代理排除联动待核对。${limit}`;
    default:
      return `pnpm、Bun 联动待核对。${limit}`;
  }
}

// Combine only the explicitly identified user registry with its own declarations.
// Project diagnostics have a separate snapshot, never a lab authorization.
export function npmSummary(
  sources: readonly (Candidate & { lab_registry?: string })[],
  config: {
    error: string;
    rows: { key: string; editable: boolean; value: string }[];
  },
) {
  const matches = sources.filter((s) => s.tool === "npm");
  const row = matches[0];
  if (
    matches.length !== 1 ||
    row.purpose !== "默认 registry" ||
    row.layer !== "用户 .npmrc" ||
    !row.switchable ||
    row.lab_registry !== row.endpoint ||
    ![
      "https://registry.npmjs.org/",
      "https://registry.npmmirror.com/",
    ].includes(row.lab_registry) ||
    row.review !== row.bypass ||
    config.error
  )
    return "unknown";
  const seen = new Set<string>();
  for (const item of config.rows) {
    if (
      !item.editable ||
      !item.value ||
      seen.has(item.key) ||
      !["proxy", "https-proxy", "noproxy"].includes(item.key)
    )
      return "unknown";
    seen.add(item.key);
  }
  const proxy = seen.has("proxy") || seen.has("https-proxy");
  if (row.bypass)
    return proxy && row.endpoint === "https://registry.npmmirror.com/"
      ? "mirrorProxy"
      : "unknown";
  if (seen.has("noproxy")) return "checkExclusion";
  return proxy ? "proxy" : "noProxy";
}
