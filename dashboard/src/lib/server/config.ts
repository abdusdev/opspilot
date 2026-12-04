/** Settings read on the server while the dashboard runs. */

/** process.env, or a stand-in for it in tests. */
export type Env = Record<string, string | undefined>;

export type DataSource = 'sample' | 'api';

/** Sample data until the OpsPilot API exists. A mistyped value is an error, not a silent fallback. */
export function dataSource(env: Env = process.env): DataSource {
  const value = env.DASHBOARD_DATA?.trim().toLowerCase() || 'sample';
  if (value !== 'sample' && value !== 'api') throw new Error('DASHBOARD_DATA must be "sample" or "api".');
  return value;
}

export function apiUrl(env: Env = process.env): string {
  return (env.OPSPILOT_API_URL?.trim() || 'http://localhost:4100').replace(/\/+$/, '');
}
