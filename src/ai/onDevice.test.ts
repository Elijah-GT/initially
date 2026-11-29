import { describe, expect, it, vi } from 'vitest';
import { createOnDeviceCaller, type OnDeviceRequest } from './onDevice';

const req: OnDeviceRequest = { key: 'k', system: 's', prompt: 'p', schema: {}, timeoutMs: 20 };

function deferred() {
  let resolve!: (v: string) => void;
  const promise = new Promise<string>((r) => (resolve = r));
  return { promise, resolve };
}

describe('createOnDeviceCaller', () => {
  it('uses Firebase AI Logic when it answers in time', async () => {
    const direct = vi.fn(async () => 'direct');
    const call = createOnDeviceCaller({ sdk: async () => 'sdk', direct });
    expect(await call(req)).toEqual({ raw: 'sdk', via: 'firebase-ai-logic' });
    expect(direct).not.toHaveBeenCalled();
  });

  it('fails a runaway SDK call, uses the Prompt API until it settles, then goes back to the SDK', async () => {
    const runaway = deferred();
    const sdk = vi.fn().mockReturnValueOnce(runaway.promise).mockResolvedValue('sdk again');
    const call = createOnDeviceCaller({ sdk, direct: async () => 'direct' });

    await expect(call(req)).rejects.toThrow('took longer');
    expect(await call(req)).toEqual({ raw: 'direct', via: 'prompt-api' });
    expect(sdk).toHaveBeenCalledTimes(1);

    runaway.resolve('late');
    await new Promise((r) => setTimeout(r, 0));
    expect(await call(req)).toEqual({ raw: 'sdk again', via: 'firebase-ai-logic' });
  });

  it('retries an SDK error once on the Prompt API', async () => {
    const call = createOnDeviceCaller({
      sdk: async () => {
        throw new Error('not available');
      },
      direct: async () => 'direct',
    });
    expect(await call(req)).toEqual({ raw: 'direct', via: 'prompt-api' });
  });
});
