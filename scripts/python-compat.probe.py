"""Optional Windows CLI checks. Run from the repository; see docs/V04-PYTHON.md."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


TARGET = Path(__file__).resolve().parents[1] / "src-tauri/target/python-check"
MIRROR = "https://pypi.tuna.tsinghua.edu.cn/simple/"
OTHER = "https://other.invalid/simple/"


class Sources(unittest.TestCase):
    def setUp(self):
        # Require the tested platformdirs override API before starting a CLI.
        for package in ("platformdirs-4.16.0", "poetry-2.5.3", "pdm-2.30.0"):
            self.assertTrue((TARGET / f"{package}.dist-info").is_dir(),
                            "Prepare an isolated target as in docs/V04-PYTHON.md")
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "ComSpec", "PATHEXT")}
        for key in ("USERPROFILE", "HOME", "TEMP", "TMP", "APPDATA", "LOCALAPPDATA", "PROGRAMDATA"):
            self.env[key] = str(self.root / key)
            Path(self.env[key]).mkdir()
        for folder, key in [("APPDATA", "APPDATA"), ("LOCAL_APPDATA", "LOCALAPPDATA"), ("COMMON_APPDATA", "PROGRAMDATA")]:
            self.env[f"WIN_PD_OVERRIDE_{folder}"] = self.env[key]
        self.env.update(PYTHONPATH=str(TARGET), PYTHONNOUSERSITE="1", PYTHONDONTWRITEBYTECODE="1",
                        PDM_CHECK_UPDATE="false", POETRY_KEYRING_ENABLED="false", PIP_INDEX_URL=OTHER)
        self.write(self.root / "pyproject.toml", '[project]\nname="fixture"\nversion="1.0.0"\n')

    def write(self, path, text):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def check(self, args, **extra):
        proc = subprocess.run(args, cwd=self.root, env={**self.env, **extra},
                              capture_output=True, text=True, timeout=30)
        self.assertEqual(proc.returncode, 0, "CLI check failed (output withheld)")
        return proc.stdout.strip()

    def test_uv(self):
        config = self.root / "uv.toml"
        self.write(config, f'[[index]]\nname="mirror"\nurl="{MIRROR}"\ndefault=true\n')
        args = [shutil.which("uv.exe"), "--offline", "--no-cache", "--no-python-downloads",
                "--config-file", str(config), "pip", "install", "--show-settings", "--dry-run", "sample"]
        out = self.check(args)
        self.assertTrue(MIRROR in out and OTHER not in out)
        self.assertTrue(OTHER in self.check(args, UV_DEFAULT_INDEX=OTHER))
        self.write(config, f'index-url="{MIRROR}"\n')
        self.assertTrue(MIRROR in self.check(args))

    def test_pdm(self):
        self.write(Path(self.env["LOCALAPPDATA"]) / "pdm/pdm/config.toml", f'[pypi]\nurl="{MIRROR}"\n')
        args = [sys.executable, "-S", "-m", "pdm", "config", "pypi.url"]
        self.assertTrue(self.check(args) == MIRROR)
        self.assertTrue(self.check(args, PDM_PYPI_URL=OTHER) == OTHER)

    def test_poetry(self):
        self.write(Path(self.env["APPDATA"]) / "pypoetry/config.toml", f'[repositories.upload]\nurl="{OTHER}"\n')
        args = [sys.executable, "-S", "-m", "poetry", "--no-plugins", "--no-ansi"]
        self.assertTrue(OTHER in self.check([*args, "config", "repositories.upload"]))
        show = [*args, "source", "show"]
        self.assertTrue("No sources configured" in self.check(show))
        project = self.root / "pyproject.toml"
        self.write(project, project.read_text() + f'[[tool.poetry.source]]\nname="mirror"\nurl="{MIRROR}"\npriority="primary"\n')
        out = self.check(show)
        self.assertTrue(MIRROR in out and OTHER not in out)


if __name__ == "__main__":
    unittest.main()
