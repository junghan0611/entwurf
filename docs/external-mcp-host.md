# Wiring `entwurf-bridge` into an external MCP host

Per-harness registration for Claude Code, Codex CLI, Antigravity and GitHub Copilot CLI,
plus the PATH/env boundary and the external vs garden-native semantics. `README.md` keeps only
the one-line registration; everything an operator needs to actually wire a host is here.

`entwurf-bridge` can also be registered in a separate MCP-aware harness (Claude Code, Codex CLI, Antigravity/`agy`, GitHub Copilot CLI, …). That host does **not** become a pi session and does **not** need to be ACP-backed. There are now two honest cases:

- **plain external MCP host**: no garden meta-record or authoritative identity carrier. It can call the read surfaces (`entwurf_peers`, `entwurf_inbox_read`), but `entwurf_v2` sends are **refused by default** (#50 C4: "if we don't know who sent it, we don't send it"). The operator may wire the explicit hatch below; the send then goes out external/non-replyable.
- **garden-native native session**: a trusted lifecycle event minted a garden id — `SessionStart` for Claude Code and Codex, `PreInvocation` for agy, `userPromptSubmitted`/`sessionStart` for GitHub Copilot CLI. Claude/Copilot/agy then use record-backed process markers; Codex instead carries its matching native `threadId` on every MCP request. It is not a pi control-socket session, but it can be replyable by garden id when its own mailbox/probe rail says so.

  **Being garden-native is not the same as being replyable, and Copilot is the case that separates them.** Its hook writes a sender marker, so an `entwurf_v2` send carries its own garden id and the receiver learns who wrote — measured 2026-08-21 on Copilot CLI 1.0.80, where a live send arrived under its own garden id with `origin: "meta-session"` and `replyable: false`. Replyability arrived later and through a different process: a first-party extension (`run.sh install-copilot-receive`) that the CLI forks, which binds to the same V3 record and writes a receiver marker owned by its own pid (#82 RAIL 5). So a Copilot citizen is `replyable: true` exactly while that extension is armed for it, and `replyable: false` — honestly, with a real garden identity — when it is not installed, not launched with `COPILOT_CLI_ENABLED_FEATURE_FLAGS=EXTENSIONS` (which is what `entwurf copilot` sets for one invocation), not yet born, or gone. Read the two facts off different rails: the sender marker answers *who sent this*; the receiver marker answers *can a reply land*. The onboarding obligations are in [`adding-a-harness.md`](./adding-a-harness.md) step 7, and the evidence boundary — the managed LIVE acceptance that moved receive to D6, and what D7-partial / D3-pending still exclude — is in [`DELIVERY.md`](../DELIVERY.md).

**Which verb an external agent should reach for:** to deliver to / reply to a garden id, use **`entwurf_v2`** — it is the canonical delivery surface and resolves the target's current rail: a live pi control socket, a deliverable self-fetch mailbox (pi-durable, Claude Code or Copilot), or probe-alive Codex native push. Dormant pi and undeliverable targets reject; Antigravity native push is paused and rejects before probing (#152). Discover targets with `entwurf_peers`, confirm your own identity with `entwurf_self`, drain a mailbox with `entwurf_inbox_read`, and use `entwurf_register_native` only as the explicit/manual fallback for binding an already-running agy conversation. Open a NEW sibling with **`entwurf_fresh_call {backend, model, task, cwd?, placement?}`**, and reopen a DORMANT pi, pi-durable or Claude Code citizen under the same id with **`entwurf_resume_call {target}`**. **`entwurf_retire_call {target}`** (new in 0.41.0) attempts retirement of exactly one target, and only one the human operator explicitly requested; mounting or seeing the tool, a coordinator role or caller identity is not permission, and an unknown result is not a reason to replay.

Observed: Claude Code, Codex CLI, Antigravity CLI and GitHub Copilot CLI all reach this MCP bridge. Claude and Copilot become replyable through deliverable mailbox-backed meta-sessions; Codex uses native push, while Antigravity's native-push rail is paused (#152). Codex's identity is request-scoped `_meta.threadId`, and its replyability requires that exact record plus a loaded app-server thread. Plain external hosts still need an identity lane to send.

Prerequisites on the host running the external MCP client:

- A live pi session launched with `--entwurf-control` populates `~/.pi/entwurf-control/<gardenId>.sock` — the key is the **record's** garden id, never a transcript/session id (`PI_SESSION_ID` only carries the id record birth already established). Required for `entwurf_v2` control-socket dispatch and `entwurf_peers`.

> **PATH boundary.** MCP servers are often launched by GUI/editor daemons and may not inherit the interactive shell's PATH. No `entwurf_v2` rail launches a process, so this does not affect delivery — but `entwurf_fresh_call` and `entwurf_resume_call` do open a fixed runtime. If that runtime works in your terminal but an external-host call fails with `spawn pi ENOENT`, `spawn claude ENOENT`, `spawn entwurf ENOENT`, or `spawn codex ENOENT`, pass a full PATH in the MCP server `env`, set `ENTWURF_BRIDGE_ENV_FILE` to a small shell file that exports PATH, or point the host at a wrapper that can find the runtime. `start.sh` sources only the explicit `ENTWURF_BRIDGE_ENV_FILE`; it never reads personal dotfiles automatically.

> **Identity-carrier boundary.** The bridge reconciles every authoritative claim available to
> the request: the complete `PI_SESSION_ID` + `PI_AGENT_ID` pair, a native sender marker, and
> Codex request `_meta`. Zero claims is refused; multiple claims must name the same garden id or
> the call throws. Nothing silently wins. Those pi variables are correct only inside the pi
> process that planted them from record birth; they are foreign identity in another native
> harness. Every managed fresh launch therefore empties both variables at the tmux seam and lets
> the launched harness establish its own identity. Clearing only one is not a repair: an
> incomplete pair is itself invalid, while retaining either carrier invites future reader drift.
> An unmanaged launch that inherits them is unsupported. A native-harness admission must add a
> doctor or request-level contract that names contamination rather than trusting precedence.
>
> **The defenses are layered.** Copilot's managed launcher unsets both carriers before `exec`,
> and `doctor-copilot-receive` detects a contaminated live CLI. The shared fresh-call tmux seam
> empties them for every backend. Codex's request-level reconciler adds a different last line: a foreign pi claim and
> `_meta.threadId` claim cannot coexist under different garden ids. These are complementary;
> no backend's cell is evidence for another's unmanaged launch.
>
> **The strip is not a per-vendor launcher.** It sits at the shared launch seam every
> `entwurf_fresh_call` backend passes through: `SCRUBBED_INHERITED_ENV` empties `PI_SESSION_ID`
> and `PI_AGENT_ID` on the `new-window` argv itself (`pi-extensions/lib/mux-fresh-call.ts`), for
> every backend, because the leak is a property of tmux and not of a vendor. `-e VAR=` sets the
> variable empty rather than unsetting it — tmux has no per-window unset — and every carrier
> reader trims and tests truthiness, so empty and absent are the same answer by construction.
> Pinned by `[QK:FRESHCALL-IDENTITY-SCRUB]` in the `check-mux-fresh-call` vitest lane, inside
> `check:full`. A seam covers only the launches that pass through it: a harness the operator
> started from a pi citizen's bash never touched it and is still unsupported, exactly as this
> boundary says.

Example env file:

```bash
# ~/.config/entwurf-bridge/env.sh
export PATH="$HOME/.local/share/pnpm:$HOME/.local/bin:$HOME/.nvm/versions/node/v24.15.0/bin:$PATH"
```

Then add it to the external MCP config:

```json
{
  "env": {
    "ENTWURF_BRIDGE_ENV_FILE": "/home/operator/.config/entwurf-bridge/env.sh",
    "ENTWURF_BRIDGE_EXTERNAL_AGENT_ID": "external-mcp/claude-code"
  }
}
```

**Anonymous sender hatch (explicit, documented — never a default).** The bridge refuses an `entwurf_v2` send when the process has neither pi-session env nor a trusted native identity claim. A deliberately-anonymous plain external host may opt out by adding `"ENTWURF_BRIDGE_ALLOW_ANONYMOUS_SENDER": "1"` to the MCP server `env`. The cost is honest and fixed: the send lands with `origin: "external-mcp"`, `replyable: false`, and `wants_reply: true` stays pointless. A managed Codex citizen does **not** use this hatch; request `_meta` supplies its authoritative identity.

Emergency/manual workaround when the MCP server environment is wrong but an existing entwurf session must be resumed: run `pi --session /path/to/entwurf.jsonl ...` from an interactive shell whose PATH is known-good. Treat this as a debug escape hatch, not a replacement for fixing the MCP launch environment.

External/meta-session semantics:

- `entwurf_v2` from a plain external host is **refused by default** (no authoritative sender — #50 C4). With the explicit `ENTWURF_BRIDGE_ALLOW_ANONYMOUS_SENDER=1` hatch it delivers with `origin: "external-mcp"` / `replyable: false`; there is still no reply address.
- `entwurf_v2` from a trusted meta-session delivers with `origin: "meta-session"`, and `replyable` is **derived from that sender's own rail — not granted by being trusted**: a self-fetch sender (Claude Code, Copilot) is replyable only while its receiver is live and armed; Antigravity requires a live native probe, and while its native push is paused (#152) it is `false` by name without a probe; Codex requires a matching request-scoped record and loaded app-server thread. Identity survives either way; only `replyable` drops to `false`.
- `entwurf_v2` never launches a process, so no delivery path needs `pi` on PATH. A dormant pi target is refused as `dormant-fire-forget-unsupported`: the hidden background resume that used to answer there was withdrawn under the visible-first rule, and re-opening the session is the separate `entwurf_resume_call` verb — which DOES need `pi` on PATH, because it starts one.
- `entwurf_self` returns the same authoritative identity for pi sessions **and** trusted meta-sessions. A plain external host with no pi env, native marker, or Codex request claim still fails because there is no reply address to report.

#### Claude Code

Plain MCP registration works independently of the native lifecycle. A garden-native
mailbox citizen requires Claude Code >=2.1.306 plus the managed meta-bridge installer;
older versions silently drop exec-hook arguments and are refused.

Claude Code supports both CLI registration and a separated global MCP config. The separated file is recommended for dotfile / `agent-config` workflows because `~/.claude.json` also carries OAuth-bearing state.

**Option A — CLI add:**

```bash
claude mcp add --scope user entwurf-bridge \
  bash /absolute/path/to/entwurf/mcp/entwurf-bridge/start.sh
```

This writes the entry into `~/.claude.json`'s top-level `mcpServers`. Good for one-off setup; do not version-control the resulting `~/.claude.json`.

**Option B — separated `~/.mcp.json`:**

```json
{
  "mcpServers": {
    "entwurf-bridge": {
      "type": "stdio",
      "command": "bash",
      "args": [
        "/absolute/path/to/entwurf/mcp/entwurf-bridge/start.sh"
      ],
      "env": {
        "ENTWURF_BRIDGE_EXTERNAL_AGENT_ID": "external-mcp/claude-code"
      }
    }
  }
}
```

Claude Code reads `~/.mcp.json` in addition to `~/.claude.json`'s top-level `mcpServers`. The `env` block identifies the calling host on the receiver render — omit it and `entwurf_v2` shows `external-mcp/unknown-host`. If Claude Code permissions are locked down, allow `mcp__*` or `mcp__entwurf-bridge__*` in `~/.claude/settings.json`.

#### Codex CLI

Use the owned surfaces rather than editing `~/.codex/config.toml`:

```bash
entwurf install-codex-birth
entwurf install-codex-mcp
entwurf install-codex-statusline
entwurf install-codex-terminal-title

entwurf doctor-codex-birth
entwurf doctor-codex-mcp
entwurf doctor-codex-statusline
entwurf doctor-codex-terminal-title
```

The birth unit owns a `SessionStart` declaration in `$CODEX_HOME/hooks.json`, which the vendor
runs only after the operator trusts it once in a visible Codex; the other three units own
only `[mcp_servers.entwurf-bridge]`, the `thread-title` status-line member, and the `thread-id`
terminal-title member (that last one is the CALLER seat input: without it a Codex citizen opening
a sibling is refused with `codex-caller-title-missing`). The MCP
entry carries `ENTWURF_BRIDGE_NATIVE_HOST=codex`, which tells the bridge to require and
reconcile Codex request `_meta`. Do not add the anonymous hatch.

Native receive and visible fresh require the operator-owned default app-server. Entwurf
does not start or supervise it:

```bash
entwurf codex-app-server
```

`entwurf codex-app-server` owns the spelling of that one vendor command — it `exec`s
`codex app-server --listen unix://<default socket>` in the terminal it was typed in, resolving
the address through the same leaf delivery reads. It never supervises, restarts or daemonizes
what it becomes.

Birth occurs on the first turn, not window open. It mints
`record.nativeSessionId = threadId` and sets the visible thread title to the garden id.
`entwurf_v2` probes the loaded-thread list and sends once through `codex queue`; it never
retries. `entwurf_fresh_call` accepts `backend: "codex"` after the birth, MCP and status-line units
and the default socket pass preflight; the fourth unit, `install-codex-terminal-title`, is what a
Codex CALLER needs to open a sibling at all (without it the caller has no resolvable seat and the
call is refused as `codex-caller-title-missing`). Codex remains outside ACP and has no resume surface.

#### Antigravity CLI (`agy`)

Use the managed install surface rather than editing agy's files by hand:

```bash
entwurf install-agy-bridge
entwurf install-agy-statusline
entwurf install-agy-hooks

entwurf doctor-agy-bridge
entwurf doctor-agy-statusline
entwurf doctor-agy-hooks
```

The three adapters deliberately own different atoms:

- bridge: one `entwurf-bridge` server in `~/.gemini/config/mcp_config.json`, plus one narrow permission string per tool the normal agy workflow calls — `mcp(entwurf-bridge/entwurf_v2)`, `mcp(entwurf-bridge/entwurf_peers)`, `mcp(entwurf-bridge/entwurf_self)` — in `~/.gemini/antigravity-cli/settings.json`. agy defaults every `mcp` action to Ask, so a tool that ships without its own rule stops for a y/n on every call; `entwurf_inbox_read` is deliberately not granted (native-push has no inbox), neither is the manual `entwurf_register_native` fallback, neither are `entwurf_fresh_call` / `entwurf_resume_call` (both launch into the caller's own tmux server, which an agy conversation has none of), and `entwurf_retire_call` stays at agy's default Ask (a retirement is one operator-requested action, never a standing grant);
- statusline: the complete `statusLine` subtree pointing at the bare stable bin `entwurf-agy-statusline`;
- hooks: one named `PreInvocation` hook pointing at the bare stable bin `entwurf-agy-imprint`.

Unrelated servers, permissions, settings, and hooks are preserved; every adapter has a state-backed honest inverse and refuses symlink-owned SSOTs. The installer never grants broad `command(*)`, `unsandboxed(*)`, or other YOLO policy — those remain operator decisions.

The **global** MCP config live agy reads is `~/.gemini/config/mcp_config.json`. `~/.gemini/antigravity-cli/mcp_config.json` is not the global MCP root; the bridge installer one-way cleans only a stale entwurf-owned entry there. After the first model invocation, the imprint hook binds the native `conversationId` to a garden id, the statusline shows `🪛 <garden-id> agy`, and sends from that MCP child carry `agentId=meta-session/antigravity`. While native push is paused (#152), the record-backed sender is `replyable:false` by name without a probe; this native rail is separate from the agy ACP adapter.

#### OMP (`omp`, oh-my-pi) — removed

OMP support was removed on 2026-11-29. Entwurf no longer registers the bridge with OMP, and
an `entwurf-bridge` started by an OMP MCP entry (`ENTWURF_BRIDGE_EXTERNAL_AGENT_ID=external-mcp/omp`)
exits at once with `omp-backend-retired`. A host that installed OMP with an earlier release
removes the two extensions with the `entwurf uninstall-omp-*` commands and the `mcp.json` key by hand:
[Removing an earlier OMP install](./setup-clean-host.md#removing-an-earlier-omp-install).

#### External-host skills and commands

MCP registration gives the external harness the tools; the host still needs workflow guidance. Put the Mitsein-over-MCP (cross-harness collaboration) rules in that host's instruction file or, when supported, as a host-native skill. Do not assume pi slash commands are portable across external hosts — if a workflow must work across Claude Code, Codex CLI, Antigravity, and future hosts, make it a skill or MCP tool rather than a command shortcut.

For the maintained multi-harness setup and skill/command packaging details, see
[agent-config](https://github.com/junghan0611/agent-config). See also the
[concepts](../README.md#concepts), the sender-envelope contract in
[AGENTS.md](../AGENTS.md), and [custom skills](./setup-clean-host.md#custom-skills).
