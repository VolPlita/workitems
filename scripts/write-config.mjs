// Writes the site config from environment variables during the Pages build.
// With no API_BASE_URL the site stays in demo mode with fictional sample data.
import { writeFileSync } from 'node:fs';

const out = process.argv[2] ?? 'web/dist/config.json';
const { API_BASE_URL, ENTRA_CLIENT_ID, ENTRA_TENANT_ID, ENTRA_API_SCOPE } = process.env;

const config = API_BASE_URL
  ? {
    mode: 'api',
    apiBaseUrl: API_BASE_URL.replace(/\/$/, ''),
    auth: { type: 'entra', clientId: ENTRA_CLIENT_ID, tenantId: ENTRA_TENANT_ID, scope: ENTRA_API_SCOPE },
  }
  : { mode: 'demo', apiBaseUrl: '', auth: { type: 'none' } };

writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Wrote ${out} (mode: ${config.mode})`);
