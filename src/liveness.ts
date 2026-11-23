import { withQuery, type ProtegeyHttpClient } from './client.js';
import type { Paginated } from './types.js';

/** `errorCode` of a re-verification requested for someone with no 3D record from KYC. */
export const NO_3D_ENROLLMENT = 'NO_3D_ENROLLMENT';

/** `LIVENESS`: a selfie-only 3D liveness check. `REVERIFICATION`: a 3D liveness check, then a 3D:3D
 * match against the face enrolled during the person's KYC verification. */
export type LivenessMode = 'LIVENESS' | 'REVERIFICATION';

/** `PENDING` while waiting for the person (also after an inconclusive scan, which they can
 * retry), then `COMPLETED`, or `EXPIRED` when the link lapsed unused. */
export type LivenessStatus = 'PENDING' | 'COMPLETED' | 'EXPIRED';

export interface StartLivenessSessionResult {
  sessionId: string;
  mode: LivenessMode;
  status: LivenessStatus;
  externalUserId: string | null;
  /** Hosted capture link — single-use, valid 30 minutes. */
  url: string;
  captureUrl: string;
  expiresInMinutes: number;
}

export interface LivenessSession {
  sessionId: string;
  mode: LivenessMode;
  status: LivenessStatus;
  externalUserId: string | null;
  /** Null until a scan was evaluated. True: a real, live person was in front of the camera. */
  livenessProven: boolean | null;
  /** Re-verification only: same person as their KYC verification (3D:3D match). */
  matched: boolean | null;
  /** Re-verification only: 0 = different person, 15 = same person. */
  matchLevel: number | null;
  /** The KYC verification the face was matched against (re-verification only). */
  referenceEnrollmentId: string | null;
  /** Earlier KYC verifications of yours with the same face (liveness checks only). */
  duplicateFaceEnrollmentIds: string[] | null;
  attempts: number;
  /** Billed checks of this session and their amount (USD, decimal string). */
  billableChecks: number;
  amount: string;
  currency: 'USD';
  isSandbox: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface ListLivenessSessionsQuery {
  externalUserId?: string;
  mode?: LivenessMode;
  page?: number;
  limit?: number;
}

function sessionPath(sessionId: string): string {
  return `/partner-api/liveness/sessions/${encodeURIComponent(sessionId)}`;
}

/**
 * 3D liveness — a selfie-only check that a real, live person is in front of the camera, or a
 * re-verification that a returning customer is the same person as their KYC verification. A
 * separate, paid product (billed per proven check); KYC is unaffected.
 */
export class LivenessModule {
  constructor(private readonly http: ProtegeyHttpClient) {}

  /** Starts a selfie-only 3D liveness check. */
  async startSession(input: { externalUserId?: string } = {}): Promise<StartLivenessSessionResult> {
    return this.http.post<StartLivenessSessionResult>('/partner-api/liveness/sessions', { mode: 'LIVENESS', ...input });
  }

  /** Starts a re-verification of a customer you already verified with KYC, matched against the
   * face of their latest KYC verification under `externalUserId`. Rejects with a
   * `ProtegeyApiError` whose `errorCode` is `NO_3D_ENROLLMENT` when no 3D record (KYC) exists for
   * that person. */
  async startReverification(input: { externalUserId: string }): Promise<StartLivenessSessionResult> {
    return this.http.post<StartLivenessSessionResult>('/partner-api/liveness/sessions', { mode: 'REVERIFICATION', externalUserId: input.externalUserId });
  }

  async getSession(sessionId: string): Promise<LivenessSession> {
    return this.http.get<LivenessSession>(sessionPath(sessionId));
  }

  async listSessions(query: ListLivenessSessionsQuery = {}): Promise<Paginated<LivenessSession>> {
    return this.http.get<Paginated<LivenessSession>>(withQuery('/partner-api/liveness/sessions', { ...query }));
  }
}
