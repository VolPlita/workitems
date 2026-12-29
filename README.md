# Work items dashboard

A personal dashboard that shows work items as tiles.

- Site: https://volplita.github.io/workitems/
- Until the Azure API is connected, the site runs in **demo mode** with fictional sample data.

## What it does

- Tiles show an icon, title, status, priority (P0 is highest), and deadline.
- Tiles are grouped by workstream and sorted by priority, then deadline.
- Select a tile (click, Enter, or Space) to open the detail panel: description, linked issues and PRs, priority, deadline, and expected time to finish.
- Arrow keys, Home, and End move between tiles. Escape closes the panel.
- A work item has zero or more GitHub issue or PR links, in any repository.
- The title comes from the first (primary) link, unless you set a title.
- Every new item is **private**. Signed-out visitors see only items you publish, and only the fields you approve. Notes are never published.

## How it works

| Part | Where | Purpose |
| --- | --- | --- |
| Static site | GitHub Pages (`web/`) | Tiles, detail panel, editor. No private data in the build. |
| API | Azure Functions (`api/`) | Reads and writes items. Private routes accept only your Entra ID account. |
| Private items | Azure Table `WorkItems` | Full items, including notes and links. |
| Public copy | Azure Table `PublishedItems` | Only published items, only approved fields. The public endpoint reads only this table. |
| GitHub App secret | Azure Key Vault | Private key of the read-only GitHub App. |

GitHub sync changes only the GitHub data of each link (title, state). It never changes fields you own. If GitHub fails, the item keeps the last known data and shows **Stale**. If the repository is not available, the item stays a manual item.

## Files and folders

| Path | Purpose |
| --- | --- |
| `api/src/model.js` | Item fields, validation, title and status rules, public-copy filter. |
| `api/src/app.js` | API routes and authorization checks. |
| `api/src/auth.js` | Entra ID token check. Allows only the owner account. |
| `api/src/store.js` | Azure Table Storage store and in-memory store. |
| `api/src/github.js` | Read-only GitHub App client. |
| `api/src/sync.js` | GitHub sync. Keeps owner fields and last known data. |
| `api/src/functions/http.js` | Azure Functions entry point. |
| `api/test/` | Tests for authorization, private-data filtering, and GitHub sync. |
| `web/src/` | Site code: sorting, tiles, detail panel, editor, sign-in. |
| `web/public/` | HTML, CSS, demo config, and fictional sample data. |
| `web/test/` | Tests for tile sorting. |
| `web/build.mjs` | Builds the site into `web/dist/`. |
| `infra/` | Bicep for the Azure resources. |
| `scripts/dev-server.mjs` | Local server with fake sign-in, fake GitHub, and fictional data. |
| `scripts/dev-seed.json` | Fictional items for the local server. |
| `scripts/write-config.mjs` | Writes the site config during the Pages build. |
| `.github/workflows/pages.yml` | Runs tests, builds, and deploys to GitHub Pages. |
| `docs/azure-setup.md` | Azure resources, cost, permissions, and deploy steps. |
| `docs/github-app.md` | GitHub App setup. |

## Run locally

Requires Node.js 22 or later.

```powershell
npm run setup     # install packages
npm test          # run all tests
npm run dev       # build and start http://localhost:5173
```

The local server keeps data in memory. It uses fake sign-in and a fake GitHub. Only `contoso-example/*` links "exist". Other links show as "Repository not available".

## Try it locally

1. Run `npm run dev` and open http://localhost:5173. You are signed out. You see only the published fictional benchmark.
2. Select **Sign in** and type `owner`. You now see all items, including private ones.
3. Select **New item**. Type a title. Select **Save**. The item is private.
4. Select the item, then **Edit**. In **GitHub issue and PR links**, paste `https://github.com/contoso-example/widgets/pull/9`. Save. The link shows its (fake) GitHub title.
5. Select **Edit** again. Change priority, deadline, estimate, and workstream. Save. The tile moves to the new group and position.
6. Select **Edit**, set **Visibility** to **Published**, and choose the fields to publish. Save. Open http://localhost:5173 in a private browser window: the item is there, with only the approved fields.
7. Set **Visibility** back to **Private** and save. Reload the private window: the item is gone.
8. Sign out and sign in as `stranger`. You see a warning and only published items.

## Try it on the live site

After the Azure setup in [docs/azure-setup.md](docs/azure-setup.md), the same steps work on https://volplita.github.io/workitems/ with your Microsoft account.
