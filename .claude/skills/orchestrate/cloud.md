# Running agents in a Claude Code cloud session

Read this before the first subagent of a session in the cloud. Each point cost time once.
The versions of Node and pnpm are in `AGENTS.md`, the merge through the API is in `SKILL.md`,
section 5. When a point is no longer true, delete it.

## Starting them

- **A clone for each agent.** `isolation: worktree` was denied, and that is no reason to
  put two agents into one checkout. Clone next to the main checkout, set the remote to
  GitHub, and use a clone of your own for commits to `BACKLOG.md` while an agent works in
  the main one. A clone of your local one takes a second, and GitHub allows only two at once.
- **A folder in `/tmp` for each agent, too.** Two agents had a script with the same name there:
  one ran the other's, and changed files in the wrong clone for six minutes.
- **They run in the background,** also when told not to. Look at their branch, their notes
  and CI with commands of at most 10 minutes each, and keep your turn open: after your
  reply, nobody hears of their result until the owner writes again.
- **Look at the page yourself,** in pictures of the built one, next to what the owner said yes
  to. A verifier finds what is wrong, and only the owner knows what looks different.
- **Sessions get cut off,** by a usage limit or a restart. Tell every agent to push often.
  A verifier does not push, so it keeps notes in a file outside the repository, after each
  point. A new agent can go on from there.
- **After a restart, look before you start anybody again.** The process restarts now and then, and
  the agents go on by themselves. Look at their branches and notes first: a second agent
  for the same item writes into the same clone.

## What to put into their prompts

- There is no `pwsh`, so `pnpm verify` stops at `smoke`, on `main` too. Run the steps with
  `pnpm verify --only=<step>`, and let CI decide.
- An item that touches processes, files or Windows gets three full attempts of CI on its
  last commit. One green run hid flaky tests in B-104.
- `GIT_CONFIG_GLOBAL` is set, so `git config --global` changes the real file under a
  throwaway HOME too. Most likely that is how the author of our commits once became a test
  name. Set an identity only inside the repository of a test.
- A hub or an install in a test gets a throwaway HOME, `M_CONTROL_STATE_DIR` and
  `M_CONTROL_HUB_PORT`. End only processes that you started, by their id.
- GitHub answers only to REST (`gh api repos/…`). GraphQL is blocked, and with it most of
  `gh pr`.
- A pull request that conflicts with `main` starts no CI, and nothing says so. When no run
  appears, merge `main` into the branch.
- In the body of a pull request, an address of more than about 145 characters gets backticks
  around it on its way to GitHub, and is no link any more. Give pictures short names, and
  read the body again after sending it.
- A denied permission is reported, never worked around.
