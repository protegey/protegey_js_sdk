import { withQuery, type ProtegeyHttpClient } from './client.js';
import type { DataErasure, EraseOptions } from './types.js';

/** Erase a customer's or a KYB applicant's personal data (e.g. on that person's request). The API
 * key decides sandbox vs live data. Records you must keep by law are anonymized or retained, never
 * silently dropped — the receipt says which. Try it first with `{ dryRun: true }`. */
export class DataErasureModule {
  constructor(private readonly http: ProtegeyHttpClient) {}

  /** POST /partner-api/customers/{customerId}/erasure — `customerId` is your externalCustomerId. */
  async eraseCustomer(customerId: string, options: EraseOptions = {}): Promise<DataErasure> {
    return this.http.post<DataErasure>(withQuery(`/partner-api/customers/${encodeURIComponent(customerId)}/erasure`, { dryRun: options.dryRun }));
  }

  /** POST /partner-api/kyb/applicants/{clientId}/erasure. */
  async eraseKybApplicant(clientId: string, options: EraseOptions = {}): Promise<DataErasure> {
    return this.http.post<DataErasure>(withQuery(`/partner-api/kyb/applicants/${encodeURIComponent(clientId)}/erasure`, { dryRun: options.dryRun }));
  }

  /** GET /partner-api/erasures/{erasureId} — a stored receipt. */
  async getReceipt(erasureId: string): Promise<DataErasure> {
    return this.http.get<DataErasure>(`/partner-api/erasures/${encodeURIComponent(erasureId)}`);
  }
}
