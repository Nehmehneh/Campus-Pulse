# Git workflow for Member 1 (branch `feature/member-1-resources`)

Replace `YOUR-ORG/campus-pulse` with your group's real repository. The commands work the same in macOS/Linux Terminal, Windows Git Bash and PowerShell (only the copy commands differ, shown below).

```bash
# 1. Clone the group repository
git clone https://github.com/YOUR-ORG/campus-pulse.git

# 2. Enter the project folder
cd campus-pulse

# 3. Create and switch to your branch (use "git switch feature/member-1-resources" if it already exists)
git switch -c feature/member-1-resources
```

**Add my files.** Unzip `campus-pulse-member1.zip` and copy its contents *into* the cloned folder. If the repository already has files, **do not delete or overwrite anything of other members** – when your operating system asks about replacing a file, check what it is first (see step 6).

```bash
# macOS / Linux (adjust the path to where you unzipped)
cp -rn ~/Downloads/campus-pulse/. .          # -n = never overwrite existing files
# Windows PowerShell
#   Copy-Item "$HOME\Downloads\campus-pulse\*" . -Recurse -Force:$false
```

```bash
# 4. Install dependencies, then configure .env (see README.md)
npm install
cp .env.example .env        # Windows: copy .env.example .env   -> then edit .env

# 5. Run locally
npm run db:setup
npm run create-admin
npm start                   # open http://localhost:3000
npm test                    # unit tests

# 6. Check the changes before committing
git status
git diff --stat
# Confirm that .env and node_modules are NOT listed:
git status --short | grep -E "\.env$|node_modules" || echo "good: no secrets/dependencies staged"
# If package.json / README.md already existed, compare and merge by hand:
git diff package.json README.md

# 7. Add and commit
git add .
git commit -m "Add authentication, resource directory, admin resource management and reputation display"

# 8. Push the branch
git push -u origin feature/member-1-resources
```

## 9. Open a Pull Request into `main`

1. Open the repository on GitHub – a yellow banner "Compare & pull request" appears after the push (or: *Pull requests → New pull request*).
2. Set **base: `main`** ← **compare: `feature/member-1-resources`**.
3. Title: `Member 1: authentication, resources, admin management, reputation display`.
4. Description: summarise the work, mention that status/reports/reputation use **placeholder** endpoints until Members 2 and 3 merge theirs (see `docs/API.md`), and how to test (`npm test`).
5. Request a review from a teammate and wait for approval before merging. Do not force-push to `main`.

Command-line alternative (GitHub CLI): `gh pr create --base main --head feature/member-1-resources`

## 10. Update my branch after other members merge into `main`

```bash
git switch main
git pull origin main
git switch feature/member-1-resources
git merge main               # or: git rebase main  (only if your team agrees to rebase)
# If Git reports conflicts: open each marked file, keep BOTH members' work where it makes sense,
# then:
git add <the-resolved-files>
git commit                   # finishes the merge
npm install                  # dependencies may have changed
npm test
git push
```

Never run `git push --force` on a shared branch, and never delete another member's files to "fix" a conflict – ask them.
