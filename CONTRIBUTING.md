# Working in one repository

If you extracted the source ZIP, open its inner folder in VS Code. Open a Command Prompt terminal and run `git status`. If the folder is outside a repository, run `git init -b main`, then `git add .` and `git status --short`. Check that node_modules, .generated, dist and private files are absent. Create a local baseline with `git commit -m "Set up Gesture Lab foundation"`. A Git clone already has history. Do not reinitialize it.

Start from the latest integrated main branch. Use a separate local branch per study, for example `git switch -c feat/lyra`. Stay inside the assigned app and its named tests. Bring a shared contract change to the master chat with a failing example and compatibility plan. Keep private information outside the repository.

Use `npm run verify` at the root and follow docs/VERIFICATION.md. Format only changed files with the installed Prettier. Review git diff and git status. Document observable behavior, test coverage, limitations and attribution. Integrate one branch at a time and refresh the master status before starting the next. Never push, publish or change a remote without authorization.
