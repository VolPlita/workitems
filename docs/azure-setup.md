# Azure setup

Nothing in this file has been created yet. Each step needs your approval.

## Resources (from `infra/main.bicep`)

`<s>` is a short unique suffix from the resource group ID.

| Resource | Name | Purpose |
| --- | --- | --- |
| Resource group | `rg-workitems` (you choose) | Holds everything below. |
| Storage account (Standard LRS) | `stworkitems<s>` | Tables `WorkItems` (private) and `PublishedItems` (public copy). Blob container `app-package` for the function code. Shared-key access is off. |
| Function app plan (Flex Consumption, FC1) | `plan-workitems-<s>` | Runs the API only when called. |
| Function app (Node.js 22) | `func-workitems-<s>` | The API. System-assigned managed identity. CORS allows only `https://volplita.github.io`. |
| Key Vault (Standard, RBAC) | `kv-workitems-<s>` | Stores the GitHub App private key. |
| Role assignments | — | Function identity gets Storage Blob Data Owner, Storage Queue Data Contributor, and Storage Table Data Contributor on the storage account, and Key Vault Secrets User on the vault. |

No Application Insights is included, so no request data goes to a log store.

## Estimated cost

For one person, the expected cost is **less than USD 1 per month**:

- Flex Consumption: the monthly free grant (100,000 GB-s and 250,000 executions) covers personal use. No always-ready instances.
- Storage: about USD 0.05 per GB per month, plus about USD 0.0004 per 10,000 table operations.
- Key Vault: about USD 0.03 per 10,000 secret operations.

Prices change by region. Check the [Azure pricing calculator](https://azure.microsoft.com/pricing/calculator/).

## Required permissions

- **Azure:** Contributor and Role Based Access Control Administrator (or Owner) on the resource group. To create the group, you need these at subscription scope.
- **Microsoft Entra ID:** permission to create app registrations in the tenant (for example, Application Developer).
- **Key Vault:** Key Vault Secrets Officer on the vault, to add the GitHub App key.

## Microsoft Entra ID app registrations

Create two single-tenant registrations:

1. **API** (`workitems-api`):
   - Expose an API. Application ID URI: `api://<api-client-id>`.
   - Add the delegated scope `WorkItems.ReadWrite`.
   - In the manifest, set `requestedAccessTokenVersion` (or `accessTokenAcceptedVersion`) to `2`.
2. **Site** (`workitems-spa`):
   - Platform: Single-page application. Redirect URI: `https://volplita.github.io/workitems/redirect.html`.
   - API permissions: add `workitems-api` / `WorkItems.ReadWrite`.
   - No client secret.

The API accepts a token only when all of these are true: the signature is valid, the issuer is your tenant, the audience is the API client ID, the scope is `WorkItems.ReadWrite`, and `oid` and `tid` match your account. Other accounts get `403`.

Find your own object ID with `az ad signed-in-user show --query id -o tsv`.

## Deploy (after approval)

```powershell
az login
az group create -n rg-workitems -l swedencentral
$env:ENTRA_TENANT_ID = '<tenant-id>'
$env:ENTRA_API_CLIENT_ID = '<api-client-id>'
$env:OWNER_OBJECT_ID = '<your-object-id>'
az deployment group create -g rg-workitems --parameters infra/main.bicepparam
```

Publish the API code:

```powershell
cd api
npm ci --omit=dev
func azure functionapp publish <functionAppName>
```

Then set these **repository variables** (not secrets) in GitHub: Settings > Secrets and variables > Actions > Variables:

| Variable | Value |
| --- | --- |
| `API_BASE_URL` | `apiBaseUrl` output of the deployment |
| `ENTRA_TENANT_ID` | tenant ID |
| `ENTRA_SPA_CLIENT_ID` | client ID of `workitems-spa` |
| `ENTRA_API_SCOPE` | `api://<api-client-id>/WorkItems.ReadWrite` |

Run the **Test and deploy Pages** workflow. The site leaves demo mode and uses the API.

## Local run against Azure Storage (optional)

Set `STORAGE_CONNECTION_STRING` to an Azurite connection string, or set `STORAGE_TABLE_ENDPOINT` and sign in with `az login`. Then run `func start` in `api/`. Keep these values in `api/local.settings.json`, which git ignores.
