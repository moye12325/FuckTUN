"""Windows offline probe: SDK NuGet command, synthetic explicit config only."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def check(sdk):
    dotnet = sdk.parent.parent / 'dotnet.exe'
    cli = sdk / 'NuGet.CommandLine.XPlat.dll'
    if not (re.fullmatch(r'\d+\.\d+\.\d+', sdk.name) and dotnet.is_file() and cli.is_file()):
        raise RuntimeError('Expected an installed Windows SDK version directory')
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        work = root / 'empty'
        work.mkdir()
        env = {'SystemRoot': os.environ['SystemRoot'], 'DOTNET_ROOT': str(dotnet.parent),
               'DOTNET_CLI_TELEMETRY_OPTOUT': '1', 'DOTNET_NOLOGO': '1',
               'DOTNET_CLI_UI_LANGUAGE': 'en-US', 'DOTNET_GENERATE_ASPNET_CERTIFICATE': 'false',
               'DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE': 'true', 'NUGET_CLI_LANGUAGE': 'en-US'}
        for key in ('USERPROFILE', 'HOME', 'DOTNET_CLI_HOME', 'APPDATA', 'LOCALAPPDATA',
                    'ProgramFiles(x86)', 'ProgramFiles', 'ProgramW6432', 'PROGRAMDATA',
                    'NUGET_PACKAGES', 'NUGET_HTTP_CACHE_PATH', 'NUGET_SCRATCH',
                    'NUGET_PLUGINS_CACHE_PATH', 'TEMP', 'TMP'):
            (root / key).mkdir()
            env[key] = str(root / key)
        nuget = root / 'APPDATA/NuGet'
        extra = nuget / 'config'
        extra.mkdir(parents=True)
        main = nuget / 'NuGet.Config'
        other = extra / 'probe.config'
        a, b = 'https://a.invalid/v3/index.json', 'https://b.invalid/v3/index.json'

        def sources(url):
            return f'<add key="probe" value="{url}" protocolVersion="3" />'

        def config(items, more=''):
            return f'<configuration><packageSources>{items}</packageSources>{more}</configuration>'

        other.write_text(config(sources(b)), encoding='utf-8')

        def expect(label, xml, lines, target=main):
            main.write_text(xml, encoding='utf-8')
            # No implicit SDK selection, first-use setup, restore or directory traversal.
            command = [dotnet, 'exec', cli, 'list', 'source', '--format', 'Short',
                       '--configfile', target]
            result = subprocess.run(command, env=env, cwd=work, capture_output=True,
                                    stdin=subprocess.DEVNULL, timeout=15)
            output = result.stdout.decode('utf-8', 'replace').strip().splitlines()
            if lines is None:
                if result.returncode != 1 or a in str(output) or b in str(output):
                    raise RuntimeError(f'{label} did not fail closed (output withheld)')
            elif result.returncode or output != lines:
                raise RuntimeError(f'{label} failed (output withheld)')

        source = sources(a)
        expect('explicit main', config(source), ['E ' + a])
        expect('explicit additional file', config(source), ['E ' + b], other)
        expect('clear and add', config('<clear/>' + source), ['E ' + a])
        expect('clear only', config('<clear/>'), [])
        expect('disabled', config(source, '<disabledPackageSources><add key="probe" value="true"/>'
                                          '</disabledPackageSources>'), ['D ' + a])
        expect('mapping', config(source, '<packageSourceMapping><packageSource key="probe">'
                                         '<package pattern="Fixture.*"/></packageSource>'
                                         '</packageSourceMapping>'), ['E ' + a])
        expect('credentials', config(source, '<packageSourceCredentials><probe>'
                                             '<add key="Username" value="fixture"/>'
                                             '<add key="ClearTextPassword" value="fixture"/>'
                                             '</probe></packageSourceCredentials>'), ['E ' + a])
        expect('proxy', config(source, '<config><add key="http_proxy" value="http://127.0.0.1:9"/>'
                                       '<add key="no_proxy" value="localhost"/></config>'), ['E ' + a])
        expect('truncated XML', config(source)[:-1], None)
        print(f'.NET SDK {sdk.name}: 9 explicit NuGet source checks passed')


if __name__ == '__main__':
    sdk = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r'C:\Program Files\dotnet\sdk\10.0.405')
    check(sdk.resolve())
