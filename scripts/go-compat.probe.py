"""Manual Windows probe. Uses only a temporary home, no module downloads."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def check(go):
    official = "https://proxy.golang.org,direct"
    mirror = "https://goproxy.cn|direct"
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp)
        env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "ComSpec", "PATHEXT")}
        for key in ("USERPROFILE", "HOME", "TEMP", "TMP", "APPDATA", "LOCALAPPDATA"):
            env[key] = tmp
        env.update(GOTOOLCHAIN="local", GOWORK="off", GOTELEMETRY="off")

        telemetry = home / "go/telemetry"
        telemetry.mkdir(parents=True)
        (telemetry / "mode").write_bytes(b"off")

        def expect(key, value, **extra):
            p = subprocess.run([go, "env", key], env={**env, **extra}, cwd=tmp,
                               capture_output=True, text=True, timeout=15)
            if p.returncode or p.stdout.strip() != value:
                raise RuntimeError(f"Unexpected {key} (output withheld)")

        config = home / "go/env"
        expect("GOENV", str(config))
        config.parent.mkdir(exist_ok=True)
        config.write_bytes(f"GOPROXY={mirror}\nGOPRIVATE=private.invalid\n".encode())
        expect("GOPROXY", mirror, HTTPS_PROXY="http://127.0.0.1:12345")
        expect("GONOPROXY", "private.invalid")
        expect("GOPROXY", "direct", GOPROXY="direct")
        expect("GOPROXY", official, GOENV="off")
        other = home / "other.env"
        other.write_bytes(b"GOPROXY=off\n")
        expect("GOPROXY", "off", GOENV=str(other))
        print("Go configuration probe: 6 checks passed")


if __name__ == "__main__":
    check(str(Path(sys.argv[1]).resolve()) if len(sys.argv) > 1 else "go.exe")
