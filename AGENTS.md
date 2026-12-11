Git and Commit Policy
Never create a commit unless the user explicitly instructs you to commit.

- Make working-tree changes freely when requested, but leave them uncommitted until the user gives a commit instruction.
- Do not interpret finishing a task, passing checks, or preparing a change as permission to commit.
- When the user explicitly asks for a commit, inspect the working tree and diff first. Stage only files belonging to the intended change; never blindly stage all changes when unrelated work may be present.
- Write every commit message in English and follow the Conventional Commits format:
  <type>(<optional-scope>): <imperative summary>
- Use the appropriate Conventional Commit type. Common types include feat, fix, chore, docs, style, refactor, perf, test, build, and ci. Use feat, not feature, for feature commits.
- Keep commit subjects concise, specific, and in English. Do not use Chinese commit messages.
- For a large set of changes that implements one coherent feature, consider a batch of related commits when the work can be divided into logical, independently understandable steps. Keep those commits in a sensible order. If splitting would make the history fragmented, misleading, or leave commits in a broken state, use one commit for the feature instead.
- When a small change touches files from different categories or represents unrelated concerns, split it into separate commits by category rather than combining unrelated work.
- Do not split commits mechanically by file. Group files according to the logical change they implement.
- Before committing, summarize the proposed commit grouping when the grouping is non-obvious. If the user's instruction clearly authorizes committing, proceed according to the rules above without asking for redundant confirmation.
- Do not amend existing commits, rewrite history, force-push, or push changes unless the user explicitly requests that action.
