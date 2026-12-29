using './main.bicep'

// Fill these in at deploy time. Do not commit real values.
param entraTenantId = readEnvironmentVariable('ENTRA_TENANT_ID', '')
param entraApiClientId = readEnvironmentVariable('ENTRA_API_CLIENT_ID', '')
param ownerObjectId = readEnvironmentVariable('OWNER_OBJECT_ID', '')
param githubAppId = readEnvironmentVariable('GITHUB_APP_ID', '')
