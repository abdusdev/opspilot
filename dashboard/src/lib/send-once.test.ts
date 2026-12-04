import { describe, expect, it, vi } from 'vitest';
import { sendOnce } from './send-once';

describe('sendOnce', () => {
  it('sends once, however often it is asked while sending or afterwards', async () => {
    const send = vi.fn(async () => undefined);
    const once = sendOnce(send);
    expect(await Promise.all([once(), once()])).toEqual([true, false]);
    expect(await once()).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('can be tried again after a failure', async () => {
    const send = vi.fn<(reason: string) => Promise<void>>().mockRejectedValueOnce(new Error('down'));
    const once = sendOnce(send);
    await expect(once('no')).rejects.toThrow('down');
    expect(await once('no')).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
