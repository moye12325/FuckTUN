const official = "https://registry.npmjs.org/";
const mirror = "https://registry.npmmirror.com/";
export type LabMode = "official" | "current" | "dual";

export function registryHost(value: string | null | undefined) {
  return value === official || value === mirror
    ? new URL(value).hostname
    : null;
}

// Never pass a scanned address to the runner: select a static backend preset.
export function labCases(
  target: string,
  mode: LabMode,
  source: string | null | undefined,
  upgrade: boolean,
  port: string,
  rounds: number,
  refs = false,
) {
  const npm = ["claude", "codex", "gemini"].includes(target);
  if (!npm && !["github", "gitlab", "pip", "conda", "pnpm-meta", "uv-meta", "cargo-index"].includes(target)) return [];
  const registries = !npm
    ? [""]
    : mode === "dual"
      ? [official, mirror]
      : mode === "official"
        ? [official]
        : source && registryHost(source)
          ? [source]
          : [];
  return registries.map((registry) => {
    const task =
      refs && (target === "github" || target === "gitlab")
        ? `${target}-refs`
        : upgrade && target === "claude"
          ? "claude-upgrade"
          : target;
    const id = registry === mirror ? `${task}-mirror` : task;
    return {
      id,
      registry,
      key: `${npm ? mode : "base"}:${id}:${port}:${rounds}`,
    };
  });
}

// Render state alone cannot arbitrate two actions in the same event turn.
type ActivityKind = "scan" | "bench" | "verify";
export class Activity {
  get active() {
    return this.current !== undefined;
  }
  private current?: ActivityKind;
  begin(kind: ActivityKind) {
    if (this.current) return false;
    this.current = kind;
    return true;
  }
  end(kind: ActivityKind) {
    if (this.current === kind) this.current = undefined;
  }
}
