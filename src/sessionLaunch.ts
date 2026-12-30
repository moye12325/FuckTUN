import { shellPayload } from "./terminalHub.ts";

export const launchTargets = {
  powershell: { name: "Windows PowerShell", agent: false },
  pwsh: { name: "PowerShell 7", agent: false },
  cmd: { name: "CMD", agent: false },
  gitbash: { name: "Git Bash", agent: false },
  codex: { name: "Codex", agent: true },
  claude: { name: "Claude Code", agent: true },
  gemini: { name: "Gemini CLI", agent: true },
} as const;
export type Target = keyof typeof launchTargets;
export type SessionRequest = {
  target: Target;
  request: string;
  replace: boolean;
};

export function sessionRequest(
  target: string,
  available: readonly string[],
  port: string,
  presets: readonly string[],
  consent?: SessionRequest,
): SessionRequest | null {
  const request = shellPayload(port, presets);
  if (
    !request ||
    !Object.hasOwn(launchTargets, target) ||
    !available.includes(target)
  )
    return null;
  return {
    target: target as Target,
    request,
    replace: consent?.target === target && consent.request === request,
  };
}
