# FuckTUN v0.6.0 · Configure one tool at a time

Start with the failing command, not the whole shell. If an Agent runs Git, configure Git first. FuckTUN supplies no proxy service, enables no TUN and does not change Windows proxy settings or shared Clash rules.

## 0 · Install and verify

Choose **v0.6.0** in [GitHub Releases](https://github.com/moye12325/FuckTUN/releases). Save the Windows x64 ZIP and its `.sha256` together. If this version is not listed yet, do not apply these instructions to an older build. In PowerShell run:

```powershell
$zip = 'FuckTUN-v0.6.0-windows-x64.zip'
(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -eq ((Get-Content -LiteralPath "$zip.sha256" -Raw) -split '\s+')[0]
```

Proceed only on `True`. This checks integrity, not publisher identity. This unsigned portable build needs WebView2 Runtime. Extract everything into a trusted writable folder. Keep `FuckTUN.exe` beside `WebView2Loader.dll`. Check the sidebar version and select English there.

## 1 · GitHub is slow but GitLab works

1. Copy the local **HTTP or mixed port** from Clash into Home. Do not use its controller or a SOCKS-only port. A listening socket does not prove connectivity.
2. Choose **Set up GitHub proxy → Use local proxy → Preview changes**. Check Git HTTPS for `github.com` and the loopback port. Choose Back to settings to stop without writing. GitLab is unchanged.
3. This user rule spans projects, including IDEs and Agents that invoke Git with the same config. It does not configure SSH, the `gh` API, model requests or browsers. Cancel if this is too broad.
4. Choose **Allow this scope → Apply and check**, then **Check Git settings**. Matching file bytes and an isolated tool readback do not prove that a clone succeeded.
5. Use **Undo this change** or **Change history**, newest first. Only the last 20 changes in this session can be undone. Saved files persist after exit; undo does not. If another editor changed the file, preserve that edit, rescan and start a new preview.

**GitLab is slow instead?** Leave working rules alone. If Git inherits an unwanted proxy, open Developer tools → Proxy rules → Git. For `gitlab.com`, preview an empty proxy value. Removing a host rule restores inheritance instead. For self-hosted GitLab, import the local direct list and preview a Git HTTPS entry by line number. Saving the optional plaintext list locally does not apply its entries.

## 2 · Why does npm still proxy a mirror?

| Look at | Decision |
| --- | --- |
| Developer tools → Source hub: official npm or npmmirror? | Switching registries does not change proxy settings. Keep the registry if only the path is wrong. |
| Proxy rules → npm: `https-proxy`, `proxy`, `noproxy` | Proxy settings span registries. Review exclusions before deleting a proxy just to bypass one mirror. |
| Advanced → Project diagnostics: project `.npmrc` | pnpm, Bun and others may read the user `.npmrc`. Cancel a shared write if only one project or pnpm should change. |

Preview and verify one edit at a time. Tarballs, scoped registries, scripts and Git dependencies can use different paths. Check pip, Conda and uv in Source hub. Leave protected settings untouched.

## 3 · The file changed but an Agent still stalls

- **Identify the client.** Git HTTPS, SSH, `gh` and npm are different. Check the working directory, user, flags and environment. No user proxy declaration does not mean a direct connection.
- **Compare environments.** Run the executable by its full path from each shell. This reports redacted process environment only, offline. `local` means a loopback endpoint; `unset` means no variable here. Neither determines egress.

```powershell
.\FuckTUN.exe doctor --json | Out-String
```

- **Check responses.** Advanced → Config checks → Check six sites. Only a click sends traffic. One HEAD per site and path, up to 6 seconds each. HTTP 405 rejects the method; redirects are not followed. A 351 ms response versus 2181 ms does not rank clone speed. Recheck after changing ports.
- **Compare downloads only if needed.** In Network lab, review data use and tool requirements first. Keep source, task and version fixed. Compare several runs, including failures. Avoid large tests while gaming.
- **Migrating?** Existing settings are not removed automatically. Home only removes recognized legacy Profile blocks. Undo restores their window-wide effects. Review old rules in Clash itself. A temporary terminal requires separate permission and affects descendants. Skip it for Git-only or npm-only changes. Children can outlive the window.
