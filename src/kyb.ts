import { withQuery, type ProtegeyHttpClient } from './client.js';
import type {
  DecideKybApplicantInput,
  DecideKybApplicantResult,
  ImportKybApplicantsOptions,
  InviteKybApplicantInput,
  InviteKybApplicantResult,
  KybApplicant,
  KybImport,
  KybImportApplicant,
  KybImportReport,
  KybKycVerification,
  KybScreeningResult,
  ListKybApplicantsQuery,
  Paginated,
  RequestKybKycVerificationInput,
  RequestKybKycVerificationResult,
  ResendKybInvitationResult,
} from './types.js';

function applicantPath(clientId: string): string {
  return `/partner-api/kyb/applicants/${encodeURIComponent(clientId)}`;
}

/** Business onboarding (KYB): invite a business, let it fill in its questionnaire, then screen and
 * decide. KYB has no sandbox/live split — both keys act on the same applicants. */
export class KybModule {
  constructor(private readonly http: ProtegeyHttpClient) {}

  async listApplicants(query: ListKybApplicantsQuery = {}): Promise<Paginated<KybApplicant>> {
    return this.http.get<Paginated<KybApplicant>>(withQuery('/partner-api/kyb/applicants', { ...query }));
  }

  async getApplicant(clientId: string): Promise<KybApplicant> {
    return this.http.get<KybApplicant>(applicantPath(clientId));
  }

  /** Invites a business by email and/or phone (at least one). Protegey emails the link only when
   * `contactEmail` is set — the returned `applicationUrl` lets you deliver it yourself otherwise. */
  async inviteApplicant(input: InviteKybApplicantInput): Promise<InviteKybApplicantResult> {
    return this.http.post<InviteKybApplicantResult>('/partner-api/kyb/applicants', input);
  }

  /** Imports your existing KYB clients (1 to 1000) — same columns as the portal CSV template. Each
   * valid applicant is created already submitted (APPROVED by default, or PENDING_REVIEW) and is
   * never emailed. Invalid or duplicate applicants are reported in `errors` and skipped, never
   * failing the call. Screening then runs in the background: follow it with `getImport()`. */
  async importApplicants(applicants: KybImportApplicant[], options: ImportKybApplicantsOptions = {}): Promise<KybImportReport> {
    return this.http.post<KybImportReport>('/partner-api/kyb/applicants/import', { applicants, ...options });
  }

  /** Progress of an import's background sanctions/PEP screening, and which applicants were flagged. */
  async getImport(importId: string): Promise<KybImport> {
    return this.http.get<KybImport>(`/partner-api/kyb/imports/${encodeURIComponent(importId)}`);
  }

  /** Rotates the invitation link. Only allowed while the application is PENDING or
   * MORE_INFO_REQUIRED. Returns the submission (not the business) plus the new `applicationUrl`. */
  async resendInvitation(clientId: string): Promise<ResendKybInvitationResult> {
    return this.http.post<ResendKybInvitationResult>(`${applicantPath(clientId)}/resend-invitation`);
  }

  /** Runs sanctions/PEP screening of the business and each beneficial owner now, and stores the
   * result on the submission. */
  async screenApplicant(clientId: string): Promise<KybScreeningResult> {
    return this.http.get<KybScreeningResult>(`${applicantPath(clientId)}/screen`);
  }

  /** Approves, rejects (with `reason`) or requests more info (with `note`) on a SUBMITTED
   * application. Fires `kyb.status_changed`. */
  async decide(clientId: string, input: DecideKybApplicantInput): Promise<DecideKybApplicantResult> {
    return this.http.patch<DecideKybApplicantResult>(`${applicantPath(clientId)}/decide`, input);
  }

  /** Asks the person behind a submitted application (by default its contact) to verify their
   * identity — a regular KYC session linked to the applicant, billed as one. Protegey emails the
   * link only when `email` is set; otherwise deliver the returned `url` yourself. The name read on
   * the ID document is compared with `fullName` (`nameMatch`). Callable any number of times;
   * results arrive on `kyc.status_changed` (with `kybClientId`). 400 when the applicant hasn't
   * submitted their application yet. */
  async requestKycVerification(
    clientId: string,
    input: RequestKybKycVerificationInput = {},
  ): Promise<RequestKybKycVerificationResult> {
    return this.http.post<RequestKybKycVerificationResult>(`${applicantPath(clientId)}/kyc-sessions`, input);
  }

  /** Every identity check requested for an applicant, newest first. */
  async listKycVerifications(clientId: string): Promise<{ data: KybKycVerification[] }> {
    return this.http.get<{ data: KybKycVerification[] }>(`${applicantPath(clientId)}/kyc-sessions`);
  }
}
