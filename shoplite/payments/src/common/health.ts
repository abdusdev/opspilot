import { ServiceUnavailableException } from '@nestjs/common';

/**
 * Runs one check per required dependency. Answers 200 when all pass,
 * and 503 naming the dependency that is down otherwise.
 */
export async function runHealthChecks(
  checks: Record<string, () => Promise<unknown>>,
  timeoutMs = 2000,
) {
  const results = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          check(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('timed out')), timeoutMs);
          }),
        ]);
        return [name, 'up'] as const;
      } catch {
        return [name, 'down'] as const;
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  const healthy = results.every(([, state]) => state === 'up');
  const body = { status: healthy ? 'ok' : 'error', checks: Object.fromEntries(results) };
  if (!healthy) throw new ServiceUnavailableException(body);
  return body;
}
