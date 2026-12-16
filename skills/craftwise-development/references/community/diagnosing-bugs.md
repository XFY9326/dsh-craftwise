# Diagnosing hard bugs: reusable methods

Adapted from Matt Pocock's MIT-licensed diagnosing-bugs skill; source, modifications and license are in [the index](index.md). This is reference knowledge, not a prescribed sequence. Choose relevant methods according to evidence, risk, time and available tools. Do not require a runnable reproduction for every explanation or investigation. Do not make production writes, add load, or collect sensitive artifacts without authorization.

## Build a useful feedback signal

### Ways to construct one, (select by the actual symptom)

1. **Failing test** at whatever seam reaches the bug: unit, integration, e2e.
2. **Curl / HTTP script** against a running dev server.
3. **CLI invocation** with a fixture input, diffing stdout against a known-good snapshot.
4. **Headless browser script** (Playwright / Puppeteer) that drives the UI and asserts on DOM/console/network.
5. **Replay a captured trace.** Save a real network request / payload / event log to disk; replay it through the code path in isolation.
6. **Throwaway harness.** Spin up a minimal subset of the system (one service, mocked deps) that exercises the bug code path with a single function call.
7. **Property / fuzz loop.** If the bug is "sometimes wrong output", run 1000 random inputs and look for the failure mode.
8. **Bisection harness.** If the bug appeared between two known states (commit, dataset, version), automate "boot at state X, check, repeat" so you can `git bisect run` it.
9. **Differential loop.** Run the same input through old-version vs new-version (or two configs) and diff outputs.
10. **HITL bash script.** Last resort. If a human must click, drive _them_ with `scripts/hitl-loop.template.sh` so the loop is still structured. Captured output feeds back to you.

Build the right feedback loop, and the bug is 90% fixed.

### Tighten the loop

Treat the loop as a product. Once you have _a_ loop, **tighten** it:

- Can I make it faster? (Cache setup, skip unrelated init, narrow the test scope.)
- Can I make the signal sharper? (Assert on the specific symptom, not "didn't crash".)
- Can I make it more deterministic? (Pin time, seed RNG, isolate filesystem, freeze network.)

A fast, specific and repeatable signal is preferable; its cost and repeatability depend on the target system.

### Minimise

Once it's red, shrink the repro to the **smallest scenario that still goes red**. Cut inputs, callers, config, data, and steps **one at a time**, re-running the loop after each cut, and keep only what's load-bearing for the failure.

Why bother: a minimal repro shrinks the hypothesis space in Phase 3 (fewer moving parts left to suspect) and becomes the clean regression test in Phase 5.

Minimize enough to distinguish plausible causes, without discarding conditions needed to reproduce the actual symptom.

Do not proceed until you have reproduced **and** minimised.

For an intermittent failure, improve the signal under authorized, isolated conditions: record the input, seed, ordering, timing, environment and observed failure rate. Use controlled schedules, targeted stress or replay where meaningful. Do not impose a fixed iteration count. If no reproducible signal is available, state what is missing and use read-only evidence to narrow the cause; label conclusions as hypotheses.

## Hypotheses and probes

Each material hypothesis must be **falsifiable**: state the prediction it makes.

> Format: "If <X> is the cause, then <changing Y> will make the bug disappear / <changing Z> will make it worse."

If you cannot state the prediction, the hypothesis is a vibe: discard or sharpen it.

Each probe must map to a specific prediction from Phase 3. **Change one variable at a time.**

Tool preference:

1. **Debugger / REPL inspection** if the env supports it. One breakpoint beats ten logs.
2. **Targeted logs** at the boundaries that distinguish hypotheses.
3. Never "log everything and grep".

Mark temporary instrumentation so it can be removed reliably. Preserve intentionally useful observability and never log credentials or sensitive payloads.

**Perf branch.** For performance regressions, logs are usually wrong. Instead: establish a baseline measurement (timing harness, `performance.now()`, profiler, query plan), then bisect. Measure first, fix second.

## Validate the fix

A correct seam is one where the test exercises the **real bug pattern** as it occurs at the call site. If the only available seam is too shallow (single-caller test when the bug needs multiple callers, unit test that can't replicate the chain that triggered the bug), a regression test there gives false confidence.

**If no correct seam exists, that itself is the finding.** Note it. The codebase architecture is preventing the bug from being locked down. Flag this for the next phase.

When possible, demonstrate the original failure, repair at the appropriate boundary and verify the same symptom plus adjacent valid behavior. A regression test before or after the fix is useful if it would catch the actual defect; do not fabricate a test or force a large refactor to create a seam. For performance, compare measurements under comparable conditions. Remove temporary instrumentation and fixtures that are no longer needed; retain durable knowledge and useful tests. If the original issue cannot be reproduced, say what was verified and what remains unknown.
