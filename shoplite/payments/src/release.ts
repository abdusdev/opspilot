export const RELEASE = Symbol('RELEASE');

/** The release this image was built as. `v2` is the deliberately bad one of the "bad deploy" fault. */
export interface Release {
  version: string;
  /** Share of charges that fail. Only the bad release has any. */
  failureRate: number;
  random: () => number;
}

export function readRelease(env: NodeJS.ProcessEnv = process.env): Release {
  const version = env.APP_VERSION?.trim() || 'v1';
  return { version, failureRate: version === 'v2' ? 0.3 : 0, random: Math.random };
}
