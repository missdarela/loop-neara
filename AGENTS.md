<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Completion reports

At the end of every completed task, output the final report inside a single
fenced code block so it is copyable as a prompt/handoff. Include only the
sections relevant to the work: summary of what changed, files created or
modified, API/schema changes, commands run with actual results (never claim
passes that did not run), known limitations, and required setup steps.
