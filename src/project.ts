// Only fixed declarations cross IPC. These labels are not network evidence.
type Registry = "none" | "official" | "mirror";
type Layer = {
  status: "ok" | "protected" | "unreadable" | "redirected";
  registry: Registry;
  proxy: boolean;
  httpsProxy: boolean;
  bypass: boolean;
};
export type ProjectReport = {
  user: Layer;
  project: Layer;
  environment: { redirected: boolean; overrideConfig: boolean; route: boolean };
};
export type Origin = "none" | "user" | "project" | "unknown";
export type Scenario = {
  registry: Registry | "unknown";
  source: Origin;
  proxy: Origin;
  httpsProxy: Origin;
  bypass: Origin;
};
export function compare({ project, user, environment }: ProjectReport) {
  function scenario(local: boolean): Scenario {
    if (
      environment.redirected ||
      environment.overrideConfig ||
      user.status !== "ok" ||
      (local && project.status !== "ok")
    ) {
      return {
        registry: "unknown",
        source: "unknown",
        proxy: "unknown",
        httpsProxy: "unknown",
        bypass: "unknown",
      };
    }
    const fromProject = local && project.registry !== "none";
    function origin(key: "proxy" | "httpsProxy" | "bypass"): Origin {
      if (environment.route) return "unknown";
      if (local && project[key]) return "project";
      return user[key] ? "user" : "none";
    }
    return {
      registry: fromProject ? project.registry : user.registry,
      source: fromProject
        ? "project"
        : user.registry !== "none"
          ? "user"
          : "none",
      proxy: origin("proxy"),
      httpsProxy: origin("httpsProxy"),
      bypass: origin("bypass"),
    };
  }
  return { local: scenario(true), global: scenario(false) };
}

export type ProjectState = {
  busy?: boolean;
  failure?: "root" | "manifest" | "workspace" | "picker";
  report?: ProjectReport;
};
// The picker is modal. Never keep the last report while waiting or on cancel.
export async function openProject(
  pick: () => Promise<ProjectReport | null>,
  update: (state: ProjectState) => void,
) {
  update({ busy: true });
  try {
    const report = await pick();
    update(report ? { report } : {});
  } catch (error) {
    update({
      failure:
        error === "root" || error === "manifest" || error === "workspace"
          ? error
          : "picker",
    });
  }
}
