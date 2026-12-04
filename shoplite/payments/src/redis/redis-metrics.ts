import { Histogram } from 'prom-client';
import { metrics } from '../common/metrics';

const redisDuration = new Histogram({
  name: 'redis_command_duration_seconds',
  help: 'Time taken by Redis commands, including failed ones',
  labelNames: ['command', 'outcome'],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metrics],
});

/** Runs one Redis command and records how long it took. */
export async function timedRedis<T>(command: string, run: () => Promise<T>): Promise<T> {
  const stop = redisDuration.startTimer({ command });
  try {
    const result = await run();
    stop({ outcome: 'ok' });
    return result;
  } catch (error) {
    stop({ outcome: 'error' });
    throw error;
  }
}
