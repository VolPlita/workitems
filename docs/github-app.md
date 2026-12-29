# GitHub App setup

Not created yet. Needs your approval.

The dashboard reads only the issues and PRs that you paste. It does not import items assigned to you.

## Create the app

1. Go to GitHub > Settings > Developer settings > GitHub Apps > **New GitHub App**.
2. Name: for example `volplita-workitems-reader`. Homepage: `https://volplita.github.io/workitems/`.
3. Turn off **Webhook**.
4. Repository permissions (all **Read-only**):
   - Metadata
   - Issues
   - Pull requests
5. No account or organization permissions.
6. **Only on this account.**
7. Create the app. Note the **App ID**.
8. Generate a **private key**. A `.pem` file downloads.

## Install on selected repositories only

1. In the app settings, select **Install App**.
2. Choose **Only select repositories** and pick the repositories you want.
3. For a repository in an organization, an organization owner must approve the installation.

## Store the key in Key Vault

Never commit the key. `.gitignore` ignores `*.pem`.

```powershell
az keyvault secret set --vault-name <keyVaultName> -n github-app-private-key -f .\your-app.private-key.pem
Remove-Item .\your-app.private-key.pem
```

Set the App ID on the function app:

```powershell
az functionapp config appsettings set -g rg-workitems -n <functionAppName> --settings GITHUB_APP_ID=<app-id>
```

## How links behave

- When you add a link, the API reads its title and state.
- **Refresh from GitHub** reads them again.
- If GitHub fails, the last known data stays and the link shows **Stale**.
- If the app is not installed on the repository, the link shows **Repository not available**. The item stays a manual item.
