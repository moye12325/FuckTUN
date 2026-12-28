// Optional offline Edge smoke: build first, expose an existing Playwright via NODE_PATH.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
async function check(browser, en, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(2800);
  const blocked = [];
  page.on("pageerror", (error) => blocked.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin !== "https://ft.invalid" ||
      !(
        url.pathname === "/" ||
        /^\/assets\/(?:index|connection)-[a-zA-Z0-9_-]+\.(js|css|svg)$/.test(
          url.pathname,
        )
      )
    ) {
      blocked.push(url.host);
      return route.abort();
    }
    return route.fulfill({
      path: "dist" + (url.pathname === "/" ? "/index.html" : url.pathname),
    });
  });
  await page.addInitScript((en) => {
    localStorage.setItem("fucktun.ui.language", en ? "en" : "zh-CN");
    const blank = {
      status: "ok",
      registry: "none",
      proxy: false,
      httpsProxy: false,
      bypass: false,
    };
    const result = {
      environment: { overrideConfig: false, route: false, redirected: false },
      project: { ...blank, registry: "mirror" },
      user: { ...blank, registry: "official", httpsProxy: true },
    };
    const empty = { rows: [], error: "" };
    let rev = 0,
      value = "",
      pending;
    window.calls = [];
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd, args) => {
        window.calls.push(cmd);
        switch (cmd) {
          case "choose_project":
            return result;
          case "scan":
            return {
              rev: ++rev,
              git: {
                ...empty,
                rows: value
                  ? [{ key: "github.com", editable: true, value }]
                  : [],
              },
              npm: empty,
              pip: empty,
              conda: empty,
              yarn: empty,
              cargo: empty,
              clash: empty,
              info: {
                online: false,
                port: 7897,
                groups: [],
                count: 0,
                mode: "rule",
              },
              installed: [],
              git_context: "",
              git_version: "",
              env: [],
              history: value ? ["git · github.com"] : [],
              sources: [],
              evidence: [value ? "proxy" : "inherit", "inherit", "default"].map(
                (declared) => ({ declared, reason: "clean" }),
              ),
            };
          case "preview":
            pending = args.request;
            return {
              token: 1,
              label: "GitHub",
              file: ".gitconfig",
              from: null,
              to: pending.value,
            };
          case "apply":
            value = pending.value;
            return true;
          case "undo":
            value = "";
            return true;
          case "verify":
            return ["blocked", "match", "match"];
          default:
            throw Error("Unexpected operation");
        }
      },
    };
  }, en);
  await page.goto("https://ft.invalid/");
  const text = (zh, eng) => (en ? eng : zh);
  const button = (zh, eng) =>
    page.getByRole("button", { name: text(zh, eng), exact: true });
  async function press(target, key = "Enter") {
    await target.waitFor();
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((el) => document.activeElement === el))
        return page.keyboard.press(key);
      await page.keyboard.press("Tab");
    }
    throw Error(`Not reachable via Tab: ${target}`);
  }
  async function audit(step) {
    const issues = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          "body,.shell,main,aside,header,dialog, .ft-guide,.ft-overview,.ft-grid,.ft-line,.ft-list,.projectView,button",
        ),
      ]
        .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1)
        .map((n) => [n.tagName, n.className, n.scrollWidth - n.clientWidth]),
    );
    assert.deepEqual(issues, [], step + ": " + JSON.stringify(issues));
  }
  const start = button("设置 GitHub 代理", "Set up GitHub proxy");
  const preview = button("预览修改", "Preview changes");
  const apply = button("应用并检查", "Apply and check");
  await start.waitFor();
  await audit("home");
  async function setup() {
    await press(start);
    await press(button("使用本地代理", "Use local proxy"), "Space");
    await press(
      page.getByLabel(
        text("HTTP 代理端口 · 127.0.0.1", "HTTP proxy port · 127.0.0.1"),
      ),
      "Control+a",
    );
    await page.keyboard.type("70000");
    assert.ok(await preview.isDisabled());
    await page.keyboard.press("Control+a");
    await page.keyboard.type("3128");
    await audit("guide");
    await press(preview);
    await apply.waitFor();
    assert.ok(
      await page
        .getByText(
          text(
            "GitLab 保持不变。项目配置仍可覆盖这条用户规则。",
            "GitLab stays unchanged. Project settings can override this user rule.",
          ),
          { exact: true },
        )
        .count(),
      "Preview must explain project overrides",
    );
    await audit("preview");
  }
  await setup();
  await page.keyboard.press("Escape");
  await apply.waitFor({ state: "hidden" });
  assert.deepEqual(await page.evaluate(() => window.calls), [
    "scan",
    "preview",
  ]);
  await press(preview);
  await press(apply);
  await press(button("复核 Git 设置", "Check Git settings"));
  await page
    .getByText(text("复核受阻", "Check blocked"), { exact: true })
    .waitFor();
  await audit("result");
  await press(button("撤销本次修改", "Undo this change"));
  await press(button("确认撤销", "Confirm undo"));
  await press(button("网络诊断", "Diagnostics"));
  await press(button("选择项目", "Choose project"), "Space");
  const clear = button("清除结果", "Clear report");
  await clear.waitFor();
  await audit("project");
  await press(clear);
  await press(button("首页", "Home"));
  await setup();
  await press(apply);
  await press(button("前往 GitHub 测速", "Go to GitHub test"));
  assert.equal(
    await page
      .getByLabel(text("测速代理端口", "Benchmark proxy port"))
      .inputValue(),
    "3128",
  );
  assert.deepEqual(await page.evaluate(() => window.calls), [
    "scan",
    "preview",
    "preview",
    "apply",
    "scan",
    "verify",
    "undo",
    "scan",
    "choose_project",
    "preview",
    "apply",
    "scan",
  ]);
  assert.deepEqual(
    await page.evaluate(() => [
      Object.keys(localStorage),
      sessionStorage.length,
    ]),
    [["fucktun.ui.language"], 0],
  );
  assert.deepEqual(blocked, []);
  console.log(
    en ? "English" : "Chinese",
    width,
    height,
    "OK: Tab, Enter, Space, Escape, bounds, storage, port, requests",
  );
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const en of [false, true])
      for (const [width, height] of [
        [930, 680],
        [744, 544],
      ])
        await check(browser, en, width, height);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
