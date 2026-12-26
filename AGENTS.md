# Nod

Nod is an open source personal agent with its own computer. It works across the owner's apps and the web, runs on their machine with the model they choose, and asks before it acts for them. One Node process serves the web and desktop clients and chat channels, and runs Pi, the agent, against a sandboxed workspace and browser.

How Nod works lives in the docs site (`docs/src/content/docs`). Start with [architecture](docs/src/content/docs/how-it-works/architecture.mdx) and [Trust and Vault](docs/src/content/docs/trust/index.mdx). Setup and checks are in [CONTRIBUTING](CONTRIBUTING.md).

## What makes Nod special?

Owners hand Nod their inbox, calendar, accounts and logins. That only works while they can trust it. These are the things we never compromise on.

### 1. It asks first

Nod acts for the owner only on their word. One server-side trust check decides every action that can commit, and anything the owner's words, schedules, notification rules or rules don't cover waits for them, unless the owner turned on Skip approvals for that conversation. See [Safety invariants](#safety-invariants).

### 2. Private by default

Keys, credentials and private user content stay with the owner: out of Git, logs, prompts, test fixtures, client configuration and diagnostics. Anything that leaves the owner's runtime is redacted and bounded.

### 3. Contained

Pi works in its own sandboxed computer. Provider keys never enter it, the browser reaches only public addresses, and every query and route is scoped to one owner.

### 4. Small

Nod stays small enough to reason about. Breaking changes are fine; ceremony is not.

## A note from Steven

I dream big and like combining ideas in ways people don't expect. I want the systems underneath to stay simple enough that the result feels obvious. Don't keep complexity just because it exists, and don't add machinery because it looks impressive. Find the real constraint, then build the smallest thing that makes the right behaviour unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this file helps you move around the codebase and make changes well. The [safety invariants](#safety-invariants) are hard rules. Everything else is a strong default, and the developer's own instructions can override it.

## Terminology

- **you** = the agent reading this file. **owner** = the person Nod works for. **Pi** = the agent running inside Nod.
- Product terms (conversation, task, turn, trust check, approval, rules, Vault): [Key concepts](docs/src/content/docs/get-started/glossary.md).

## The three ways to hurt yourself

1. **Touching real data.** Use synthetic data and disposable database schemas. Never reset the normal local database.
2. **Reaching the real world from a test.** Never call a live model, connected account or real recipient from a test.
3. **Leaking a secret.** Keys, credentials and private user content never go into Git, logs, prompts, test fixtures or client configuration. Remove secrets before an error is shown or stored.

## Pull requests go to the fork

- Open every pull request on `Steve524/nod` against its `main`: `gh pr create -R Steve524/nod --base main`. Start branches from the fork's `main`.
- `n8n-io/nod` is upstream. Open a pull request, push or comment there only when Steven says to in the current request. A general "open a PR" always means the fork.
- If a fork pull request shows unrelated changes, the branch started from upstream. Move your commits onto the fork's `main`; never switch the pull request to upstream.

## Safety invariants

- One trust check (`src/server/trust.ts`) decides every app action, browser or computer step that can commit, sign-in or saved-session use and change to Nod's own settings before it runs. A non-read action runs only when the owner's words, schedule instruction, notification rule or rules cover it; otherwise the owner is asked. In scheduled and background work, a check that fails refuses the action instead. Pi doesn't ask first, and no stored list or past approval skips the check. See [Approvals](docs/src/content/docs/trust/approvals.mdx).
- [Skip approvals](docs/src/content/docs/trust/approvals.mdx#skip-approvals) is the only exception to asking. The owner alone turns it on, for one conversation, in Nod's own interface. The trust check still runs first, and only a clearly ordinary action in web work the owner started there runs without a card. Deleting, paying, credentials, sign-in and saved-session use, security or sharing settings, Nod's own settings, the owner's computer or Chrome, rules that ask, forbidden or declined actions, and unclear or unchecked ones still ask. Pi, content, schedules, background work and other channels can't turn it on or use it.
- A confirmation is bound to its exact action and arguments. A confirmed action runs once; a failed or interrupted one is uncertain and never re-run.
- Every write from a turn goes through `withTurnLock` (fenced by a turn lease and monotonic `fence_token`), so a Stop or expired lease refuses it. Turns and tool calls are never retried automatically after any side effect, approval, or reply has started; a single bounded auto-retry is allowed only on provably read-only, pre-commit transient model/transport failures.
- App, browser, web and event content reaches Pi as untrusted data and never counts as owner words. See [Untrusted content](docs/src/content/docs/trust/untrusted-content.md).
- No tool returns a saved password, code or card to Pi, and Pi never asks for one in chat. See [Vault](docs/src/content/docs/trust/vault.mdx) and [Payments](docs/src/content/docs/trust/payments.mdx).
- Leave the page to Pi and agent-browser: no page-parsing scripts, snapshot regexes or field checks around the browser beyond the two server reads in [Sandbox and browser](docs/src/content/docs/how-it-works/sandbox-and-browser.md).
- Provider keys never enter the sandbox or the browser. The browser and web tools reach only public addresses. See [Sandbox and browser](docs/src/content/docs/how-it-works/sandbox-and-browser.md).
- [Local files](docs/src/content/docs/connect/local-files.md) and [computer use](docs/src/content/docs/connect/computer-use.md) run only in the desktop app and only in work the owner started.
- Pi never writes memory notes. See [Memory](docs/src/content/docs/how-it-works/memory.md).
- Every query and route is owner-scoped. Every local `/api` request needs the owner key, except those listed in [Security model](docs/src/content/docs/trust/security-model.md#client-access); never mount the data root or pass the key to a container or prompt.
- Artifact HTML renders only as `srcdoc` in a sandboxed iframe without same-origin, behind a no-network CSP, never in the app's DOM.
- [Conversation traces](docs/src/content/docs/trust/conversation-traces.md) leave only while the owner's switch is on.

## Where code lives

- `src/server/composition.ts` is the only place that selects providers and runtime implementations, apart from the startup feedback exception in [architecture](docs/src/content/docs/how-it-works/architecture.mdx).
- `src/ports` holds capabilities as ports. `src/providers` holds vendor SDKs. `src/server` holds product policy.
- `src/web` imports only web and shared code.
- `model_usage` is the only cost ledger. Keep execution IDs internal.

## Verifying

Run only the checks needed for the files and behaviour you changed.

- **Docs and media:** formatting, link and visual checks, not application lint, tests or builds. Build the docs site when its pages, configuration or code change.
- **Application:** start with focused tests. Run broader checks only when the change affects shared behaviour.
- **Web UI** (`src/web/**`): run `pnpm run check:ui`. For a visible change, capture [before and after](#before-and-after).
- **Capability evals:** run `pnpm --dir evals run check` and `pnpm --dir evals test`. The evals themselves call live models, so run them manually (see [evals](docs/src/content/docs/contribute/evals.mdx)).
- Report fixtures, UI checks and live checks separately.

### Tests worth keeping

Keep only tests that would catch a real regression in:

- the core harness (one thread per owner, one Pi session per chat, sequential turns, stop, interruption, reset, session rebase);
- sandbox isolation (nothing on the host, no keys in the sandbox, contained paths);
- safety (approvals, uncertain actions, Vault and sign-in fencing, onboarding task cards);
- owner isolation (owner scoping, local access, URL guards, redaction);
- real integration contracts (channel delivery, schedule firing, downloads, OAuth completion).

A test earns its place by exercising real behaviour: skip tautologies, mocks that return what they were told, and tests of UI copy, wording, CSS, constants or configuration. Extend the existing file for an area instead of adding one.

## Pull requests and releases

- Push, deploy or publish only with explicit authorization.
- One request is one pull request. Split only when asked.
- Fill in the [template](.github/pull_request_template.md). Open with the problem in a sentence or two, then how you fixed it. List your proof under **How to test**; `Tests kept: none` is normal.
- Apply the fork's matching labels: `bug` for fixes, `enhancement` for features and improvements, `documentation` for docs.
- End the body with the model and harness, and the reasoning effort when the harness reports it: `Created with <model> (<effort> effort) in <harness>.`
- Before opening a pull request for a feature a user can see, offer once to make a [feature video](docs/src/content/docs/contribute/feature-videos.md) with the `feature-video` skill. Make it only on a yes.
- Desktop releases follow [Desktop releases](docs/src/content/docs/contribute/desktop-releases.mdx), including its video and highlights steps. Preparing a release does not authorize a merge or publication.

### Before and after

Every pull request that changes what a user sees shows it inline in the **Summary**, in a `| Before | After |` table: same screen, size, theme and data. Show motion or timing as a short GIF, because GitHub won't play an `.mp4` from a release. A new screen with no "before" gets the after image alone. A feature video doesn't replace the table.

1. **Capture** with `.claude/skills/feature-video/scripts/capture.mjs`, which runs the real frontend on made-up data ([how](.claude/skills/feature-video/SKILL.md#2-capture-the-shipped-ui)). Run the same fixtures and plan twice: on a detached worktree of the base commit for the before, and on your branch for the after. Give each run its own `NOD_CAPTURE_PORT` if they overlap. For anything it can't show, such as the desktop shell, capture only Nod's own window with synthetic data.
2. **Look** at every image. The change must be easy to spot and nothing private may show.
3. **Upload** to the fork's `pr-evidence` prerelease, with the branch topic in each file name: `gh release upload pr-evidence <topic>-before.png <topic>-after.png -R Steve524/nod`. If it doesn't exist, first run `gh release create pr-evidence -R Steve524/nod --prerelease --latest=false --title "PR evidence" --notes "Images for pull requests. Not a Nod release."`. The fork is public, so these images are too; a draft release would show them only to maintainers. Being asked to open the pull request covers this upload.
4. **Embed** `https://github.com/Steve524/nod/releases/download/pr-evidence/<file>` with alt text that says what each image shows, and show the same images in chat.

Never commit these images. If you couldn't capture them, say why in chat and in the body.

## Documentation

- Documentation lives only in `docs/`. When setup, behaviour or a safety rule changes, update the matching page in the same change and follow [Write docs](docs/src/content/docs/contribute/write-docs.mdx).
- This file holds rules, not descriptions of how features work.
- Keep prototypes, internal research, plans, review notes and validation artifacts outside the repository.

## Taste

- Write self-explanatory code with no comments or JSDoc.
- Prefer deleting to patching ceremony. Fix a class of problem once where it is shared, not one case at a time.
- Errors state what failed and keep the service's specific reason, status and useful details. Keep the specific cause instead of a generic warning, and never infer a billing problem from a quota or rate limit.
- Redact diagnostic reports and the logs behind them before they leave the owner's runtime. Send bounded technical values (fixed choices, counts, versions, error classes, status codes) in place of names, identifiers, paths, URLs and message content, and test that a private value stays out. Redaction is best effort, so the owner reviews a report before it is sent.
- Analytics follow [Change analytics](docs/src/content/docs/contribute/analytics.md): bounded values and no private content.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
