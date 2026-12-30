import { shellPayload } from "./terminalHub.ts";

export const launchTargets = {
  powershell: { name: "Windows PowerShell" },
  pwsh: { name: "PowerShell 7" },
  cmd: { name: "CMD" },
  gitbash: { name: "Git Bash" },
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
