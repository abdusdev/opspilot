export const DB_SETTINGS = Symbol('DB_SETTINGS');

/** Read once at start-up, so changing one means recreating the container. */
export interface DbSettings {
  /** Largest number of database connections. The "small pool" fault lowers it to 2. */
  poolMax: number;
  /** Work done while a new order holds its connection, as a real shop would have. */
  workMs: number;
  /** Length of the deliberately slow query, or 0 when the "slow query" fault is off. */
  slowQueryMs: number;
}

function wholeNumber(value: string | undefined, fallback: number, minimum: number): number {
  const number = value?.trim() ? Number(value) : NaN;
  return Number.isInteger(number) && number >= minimum ? number : fallback;
}

export function readDbSettings(env: NodeJS.ProcessEnv = process.env): DbSettings {
  const slow = env.SLOW_QUERY_ENABLED?.trim().toLowerCase() === 'true';
  return {
    poolMax: wholeNumber(env.DB_POOL_MAX, 20, 1),
    workMs: wholeNumber(env.DB_WORK_MS, 150, 0),
    slowQueryMs: slow ? wholeNumber(env.SLOW_QUERY_MS, 600, 1) : 0,
  };
}
