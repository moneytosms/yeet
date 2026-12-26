# Overnight workers

**Verdict: run two workers on the 16 GB Mac, each in its own Orca worktree, under `caffeinate`; keep tool permissions sandboxed and scoped.** Use Claude `--permission-mode auto`, Codex `--sandbox workspace-write --ask-for-approval never`, and Antigravity `--mode auto --sandbox`. Put heavier independent jobs on a paired Orca server with `--on <server>`. No permission flag bypasses account quotas or guarantees uninterrupted work.

## Comparison

| CLI | Recommended invocation flags | Permission trade-off |
|---|---|---|
| Claude Code | `claude --permission-mode auto --model claude-sonnet-5-6` | Automatically runs safe actions while preserving permission checks for risky ones; those can still block or be denied. `--dangerously-skip-permissions` bypasses all permission checks and is documented for isolated environments only. [Claude CLI help, `claude --help`](#local-evidence) |
| Codex | `codex --model gpt-6-luna --sandbox workspace-write --ask-for-approval never` | Writes and routine commands stay within workspace boundaries, but no approval prompt is shown; failed or outside-sandbox actions return errors. `--dangerously-bypass-approvals-and-sandbox` removes sandbox and confirmations, giving commands unrestricted access. [Codex CLI help, `codex --help`](#local-evidence); [sandbox and approvals](https://developers.openai.com/docs/codex/sandboxing) |
| Antigravity (`agy`) | `agy --model gemini-helium-high --mode auto --sandbox` | Workspace edits and safe commands proceed in sandbox; risky or irreversible actions can still ask for approval, while headless actions that cannot get approval are soft-denied. `--dangerously-skip-permissions` approves every tool call, including writes and commands. [agy CLI help, `agy --help`]; [headless mode](https://antigravity.google/docs/cli/headless/) |

## Setup

Keep a Mac awake for the lifetime of the Orca process with `caffeinate -dimsu orca`. macOS `caffeinate` holds system and display idle sleep assertions while its utility runs; closing the lid, power loss, network loss, or app/runtime failure are not solved by it. [Apple `caffeinate(8)`](https://developer.apple.com/library/archive/documentation/Darwin/Reference/ManPages/man8/caffeinate.8.html)

Start two workers maximum on a 16 GB Mac: one Claude and one Codex or Antigravity, in separate worktrees with non-overlapping files. This is a conservative operating recommendation, not a vendor memory limit; **UNVERIFIED** without profiling this project and selected models. Scale up only after observing memory pressure and swap during representative work. Keep an Orca coordinator separate from the worker budget if it consumes substantial memory; **UNVERIFIED** exact overhead.

For a worker on a paired server, use the same Orca Run and task but pass `--on <server>` to `orca orchestration worker-start`; choose a server-side repo setup with `hostId: local` and `kind` not `folder`, or use an existing worktree selector. The Orca skill says SSH targets behind a server cannot host new worktrees through this path; consult `orca skills get orchestration --reference references/placement-and-remote.md`. [Orca orchestration guide](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/cli/orchestration.mdx)

Example starts, with the usual task/run identifiers and project repo selector filled in:

```sh
orca orchestration worker-start --task <task> --run <run> --on <server> \
  --worktree new-top-level --repo id:<repoId> --name overnight-a \
  --agent codex
```

For local workers omit `--on <server>` and use `--environment local`; select `--agent claude --model claude-sonnet-5-6`, `--agent codex --model gpt-6-luna`, or `--agent antigravity --model gemini-helium-high`. These are within the models allowed by issue 1; `agy models` locally lists `gemini-helium-high` as available. Verify provider model IDs on the execution host before dispatch. Give each a bounded task and its own worktree. [Issue 1](https://github.com/moneytosms/yeet/issues/1); [Orca guide](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/cli/orchestration.mdx)

## Limits and recovery

Treat overnight as best-effort. Codex usage is subject to plan limits and credits; inspect `/status` and the account Usage page. [OpenAI usage limits](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) Antigravity exposes `/usage` or `agy usage`; quotas vary by account/model. [Antigravity usage](https://antigravity.google/docs/cli/commands/usage/) Claude plan/session limits and reset timing are account-dependent; check the current account usage surface before starting. Exact late-2026 Claude Code CLI quota behavior: **UNVERIFIED**. None of the three reviewed help outputs provides a flag to reserve quota or auto-resume after quota exhaustion.

For stalls, first inspect `orca orchestration worker-show --dispatch <id>` and `worker-read --dispatch <id>`. If liveness is `lost` or `unverifiable`, do not retry: the original may still run. Retry only after confirmed exit/settled failure and a changed cause, with `worker-start --task <task> --retry-of <id> ...`. Orca’s recovery guide caps a retry chain at three failed starts; then report and stop automatic retries. `worker-stop` must confirm stop; `worker-abandon` fences assignment but does not prove the process exited. [Orca recovery guide](https://github.com/stablyai/orca/blob/main/skill-guides/orchestration/references/recovery-and-cleanup.md)

## Risks

Unattended approval bypasses can let prompt-injected or mistaken workers modify files and run destructive commands. Prefer workspace-scoped modes, separate worktrees, bounded tasks, and no broad credentials. Quotas, provider outages, server disconnects, and an approval-required action can still stop progress. Remote Orca execution requires a paired/available server and a usable repo setup; **UNVERIFIED** that a particular server’s capacity or uptime is sufficient.

## Local evidence

- `claude --help` (local version: `claude --version`); `codex --help` (`codex --version`); `agy --help` and `agy --version`.
- `orca skills get orchestration` and `orca skills get orchestration --reference references/placement-and-remote.md`; `orca skills get orchestration --reference references/recovery-and-cleanup.md`.
