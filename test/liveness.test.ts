import { describe, expect, it, vi } from 'vitest';
import { LivenessModule, NO_3D_ENROLLMENT } from '../src/liveness.js';
import { Protegey } from '../src/index.js';

function buildHttp(response: unknown = { sessionId: 'ls_1', url: 'https://kyc.protegey.com/?livenessSessionId=ls_1' }) {
  return { post: vi.fn(async () => response), get: vi.fn(async () => response) };
}

describe('LivenessModule', () => {
  it('starts a selfie-only liveness check', async () => {
    const http = buildHttp();
    await new LivenessModule(http as never).startSession({ externalUserId: 'cust-1' });
    expect(http.post).toHaveBeenCalledWith('/partner-api/liveness/sessions', { mode: 'LIVENESS', externalUserId: 'cust-1' });
  });

  it('starts a re-verification against the customer KYC face', async () => {
    const http = buildHttp();
    await new LivenessModule(http as never).startReverification({ externalUserId: 'cust-1' });
    expect(http.post).toHaveBeenCalledWith('/partner-api/liveness/sessions', { mode: 'REVERIFICATION', externalUserId: 'cust-1' });
  });

  it('gets and lists sessions', async () => {
    const http = buildHttp({ data: [], total: 0, page: 1, limit: 20, totalPages: 1 });
    const liveness = new LivenessModule(http as never);
    await liveness.getSession('ls/1');
    expect(http.get).toHaveBeenCalledWith('/partner-api/liveness/sessions/ls%2F1');
    await liveness.listSessions({ externalUserId: 'cust-1', mode: 'REVERIFICATION' });
    expect(http.get).toHaveBeenLastCalledWith(expect.stringMatching(/^\/partner-api\/liveness\/sessions\?.*externalUserId=cust-1.*mode=REVERIFICATION/));
  });

  it('is available as protegey.liveness, with the NO_3D_ENROLLMENT error code exported', () => {
    expect(new Protegey({ apiKey: 'k', baseUrl: 'https://api.example.test' }).liveness).toBeInstanceOf(LivenessModule);
    expect(NO_3D_ENROLLMENT).toBe('NO_3D_ENROLLMENT');
  });
});
