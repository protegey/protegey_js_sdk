## 0.12.0

**Data erasure (new)**
- `dataErasure.eraseCustomer(customerId, { dryRun? })` (POST `/partner-api/customers/{customerId}/erasure`) and `dataErasure.eraseKybApplicant(clientId, { dryRun? })` (POST `/partner-api/kyb/applicants/{clientId}/erasure`): erase a person's data and return the receipt. `dryRun: true` reports what would happen and changes nothing (`erasureId` is then `null`).
- `dataErasure.getReceipt(erasureId)` (GET `/partner-api/erasures/{erasureId}`).
- Receipt `DataErasure` `{ erasureId, subjectType, subjectReference, livemode, dryRun, items: [{ category, action, count, retentionReason }], createdAt }`. New types `EraseOptions`, `ErasureSubjectType`, `ErasureCategory`, `ErasureAction`, `ErasureRetentionReason`, `ErasureItem`.

**Transactions: optional risk context**
- `transactions.report()` accepts `paymentInstrument` (`type`, `id`, `holderMatchesCustomer`, `country`), `accountActivity` (`lastAddressChangeAt`, `lastPayoutDetailsChangeAt`, `failedLoginsLast24h`, `failedPaymentsLast24h`, `limitIncreaseRequestsLast30d`, `selfExcluded`) and `bet` (`sport`, `marketType`, `odds`, `status`, `eventStartAt`). All optional. New types `PaymentInstrumentInput`, `AccountActivityInput`, `BetDetailsInput`.

**KYB sandbox**
- KYB applicants are now split by mode (a sandbox key sees only sandbox applicants), and `contactName` prefixes `sandbox_kyb_submit` / `_review` / `_pep` / `_sanctions` create a simulated application. Documented in the README; no code change.

## 0.11.0

**Device location (browser)**
- `protegey.location.update({ externalCustomerId, requestPermission?, timeoutMs?, highAccuracy? })`: reads `navigator.geolocation` and sends the position with the device identify call (POST `/partner-api/device-events`, `location` field), so a server-to-server transaction of the same customer within ~15 minutes reuses it. Resolves to the `GpsLocationInput` sent, or `null`; never throws.
- `protegey.location.current(options?)`: the same read, without sending anything.
- No permission prompt by default: the Permissions API state is checked first and the position is read only when already `granted`. `requestPermission: true` lets the browser prompt when undecided; a denied permission is never re-asked. `timeoutMs` defaults to 1500 (then the browser's cached position, if any); `highAccuracy` defaults to `true`.
- A no-op resolving to `null` outside a browser (Node.js).
- New exports: `LocationModule`, `LocationReadOptions`, `UpdateLocationInput`.

**Partner groups (types)**
- `sharedSignals.check()`: `groupMatchCount` (number) and, per match, `groupEntity` (string | null — the sister entity that reported it; null for the anonymous public network).
- `kyc.getSession()`: `groupPresence` (`KycGroupPresence[] | null` — `{ entity, status, createdAt, matchedOn }`). New types `KycGroupPresence`, `KycGroupMatchedOn`.
- KYB `screeningResult.networkFlags[]`: optional `groupEntities` (string[]).

## 0.10.0

**KYB identity checks (new)**
- `kyb.requestKycVerification(clientId, input?)` (POST `/partner-api/kyb/applicants/{clientId}/kyc-sessions`): asks the person behind a submitted application to verify their identity — a regular KYC session linked to the applicant. Body all optional: `fullName`, `email`, `phone`, `externalUserId`. Returns `{ sessionId, kybClientId, url, expiresAt, emailedTo }`; the link is emailed only when `email` is given (`emailedTo` is `null` otherwise). 400 when the applicant hasn't submitted yet, 404 for an unknown applicant.
- `kyb.listKycVerifications(clientId)` (GET, same path) → `{ data: KybKycVerification[] }`, newest first; `getApplicant()` also carries `kycVerifications`. Each check has `expectedName`, `documentFullName` and `nameMatch` (`MATCH` | `MISMATCH` | `null`).
- New types: `RequestKybKycVerificationInput`, `RequestKybKycVerificationResult`, `KybKycVerification`, `KybNameMatch`.

**KYB import (new)**
- `kyb.importApplicants(applicants, { dryRun? })` (POST `/partner-api/kyb/applicants/import`): imports 1–1000 existing clients (same columns as the portal CSV template), created already submitted and never emailed. Returns `KybImportReport` `{ totalRows, importedCount, rejectedCount, errors: [{ row, field, code, error }], importId }` — invalid/duplicate applicants are skipped, never failing the call.
- `kyb.getImport(importId)` (GET `/partner-api/kyb/imports/{importId}`): background screening progress — `status` (`SCREENING` | `COMPLETED`), `screenedCount`, `flaggedCount`, `flaggedClientIds`. Protegey never rejects a flagged applicant for you.
- `listApplicants({ importId })` filter; applicants now carry `source` (`invitation` | `import`), `externalReference` and `importBatchId`.
- New types: `KybImportApplicant`, `ImportKybApplicantsOptions`, `KybImportReport`, `KybImportError`, `KybImportErrorCode`, `KybImport`, `KybApplicantSource`.

**KYC**
- `kybClientId` (string | null) on `listSessions()` rows, `getSession()` and `updateSession()`; `kybNameMatch` on `getSession()`; `decision.documentFullName`.
- `kyc.status_changed` webhook: `kybClientId` and `kybNameMatch`.
- `startSession()` / `resendSession()` return `expiresAt`. The capture-link lifetime is no longer a fixed 30 minutes: it is set in the portal's KYC settings (30 min, 1 h, 24 h, 3 days or 7 days), 24 h by default; a KYB-linked check always gets at least 7 days. 3D liveness links are unchanged (30 minutes).

**GPS location**
- Optional `location` (`GpsLocationInput`: `latitude`, `longitude`, `accuracyMeters?`, `capturedAt?`, `isMocked?`) on `transactions.report()` and `device.identify()` — a fix your app already has; the SDK never reads the device location itself.
- `location` (`TransactionLocation | null`, position rounded to ~100 m, plus `gpsIpDistanceKm`, `impliedTravelSpeedKmh`, `isNewGpsArea`) on the `transactions.report()` result and `transactions.get()`.

## 0.9.0

**Renamed fields (KYC decision)** — the API renamed these wire fields; update any code reading them.
- `KycDecision.documentChecks` replaces the previous document-check field, with keys `mrz`, `nfc`, `barcode`, `portrait`, `printedText`, `securityFeatures`, `templateMatched`.
- `KycDecision.riskFactors`: the age, document-scan and presentation-attack keys are now `ageBand`, `documentScanStatus` and `presentationAttackStatus` (`matchLevel`, `platform`, `deviceModel`, `rootedDevice`, `emulator` unchanged).

## 0.8.0

Brings the SDK in line with the November 2026 partner API.

**New endpoints**
- `protegey.cashDeposits` (new namespace): `record()` (POST `/partner-api/cash-deposits`), `list()` (filters `dateFrom`, `dateTo`, `externalCustomerId`, `minAmount`, `maxAmount`, `currency`, `channel`, `decision`, `branchId`, `agentId`, `page`, `limit` ≤ 100) and `get()` (by `cashDepositId` or your `externalTransactionId`, with its alerts). A duplicate `externalTransactionId` throws a 409 `ProtegeyApiError`. `amount` is a decimal string in `list()`/`get()` results. New types: `RecordCashDepositInput`, `RecordCashDepositResult`, `ListCashDepositsQuery`, `CashDeposit`, `CashDepositDetail`, `CashDepositChannel`.

**KYC**
- `recommendation` (`KycRecommendation`: `APPROVE` | `REVIEW` | `REJECT` | `null`) on `listSessions()` rows, `getSession()`, `updateSession()` and the `kyc.status_changed` webhook — Protegey's own verdict, unchanged by a manual override (`status` is the final decision).
- `images` (`KycSessionImages`: `documentFront`, `documentBack`, `selfie`, `documentFaceCrop`, each `{ url, expiresAt } | null`) on `listSessions()` rows and `getSession()`. Pre-signed URLs valid **1 hour**, re-issued on every GET — download within the hour, never store the URL. The base64 photo fields remain on `getSession()`.
- `listSessions({ externalUserId })` — exact (case-sensitive) lookup of a customer's sessions.
- `updateSession()` docs: a status change now fires `kyc.status_changed`.

**Webhooks (type/doc fixes)**
- `kyc.status_changed`: `sessionId` is now the session id `startSession()` returned (typed `string`, was documented as always `null`); also sent on manual status changes; carries `recommendation`.
- `kyb.status_changed.submissionStatus` is now UPPER_SNAKE_CASE (`APPROVED` | `REJECTED` | `MORE_INFO_REQUIRED`).
- `KycManualReview.previousStatus` / `newStatus` are UPPER_SNAKE_CASE (typed `KycStatus` / `KycReviewStatus`).
- Retries: up to 5 attempts over ~3 hours, same `eventId` — deduplicate on it. Signature verification is unchanged.

## 0.7.0

Brings the SDK in line with the current partner API (all 23 endpoints). Contains breaking type changes (see below).

**New endpoints**
- `protegey.alerts` (new namespace): `list()`, `get()`, `update()`, `flagTransaction()`, `convertToCase()`. The `status`/`disposition` list filters take the UPPERCASE values and are sent lowercase, as the API requires.
- `protegey.kyb` (new namespace): `listApplicants()`, `getApplicant()`, `inviteApplicant()`, `resendInvitation()`, `screenApplicant()`, `decide()`. Invites take `contactEmail` and/or `contactPhone` (at least one, enforced in the type). Invite, resend and decide (REQUEST_MORE_INFO only) return `applicationUrl`. `resendInvitation()` returns the submission, not the business. The leaked internal fields `tokenHash` and `documentFilePath` are deliberately not modelled.
- `protegey.kyc`: `listSessions()` (the UPPERCASE `status` filter is converted to the Title Case value the API requires), `updateSession()` (PATCH, manual status override), `resendSession()`.
- `protegey.transactions`: `list()` and `get()` (by Protegey or external id).
- `protegey.sanctions.screen()` and `protegey.sharedSignals.check()` (with `governmentId` / `personIdentityId`; result has `flagConfidence`, `matchCount` and `matches: [{ category, reportedDaysAgo }]`).
- Webhooks: `verifyWebhookSignature()` / `constructWebhookEvent()` (HMAC-SHA256 hex over `{X-Timestamp}.{rawBody}`, 5-minute replay window) and a `WebhookEvent` union typing all six events (`kyc.status_changed`, `kyb.status_changed`, `alert.created`, `alert.status_changed`, `transaction.blocked`, `webhook.test`).

**Breaking type changes**
- `Alert` is now the exact alert record (no `[key: string]: unknown` index signature); `status` is `AlertStatus`, plus typed `decisionVerdict`, `disposition`, etc. `ReportTransactionResult.alerts` is `Array<Alert | AlertWithContext>`.
- `KycSessionStatus.status` is now the `KycStatus` union (was `string`); `decision` is the typed `KycDecision` (was `Record<string, unknown>`).
- `IdentifyResult.action` / `riskScore` are no longer nullable (the API always returns them).
- All types are now re-exported from the package root (`export type *`).

**Other**
- `ProtegeyApiError` gains `errorCode` (`PARTNER_SUSPENDED`, `PARTNER_CONTRACT_REQUIRED`) and the raw `body`.
- Docs: webhook delivery is retried up to 5 times over ~3 hours (the old "one retry, no queue" note was wrong); sandbox quotas documented.

## 0.6.0

- `StartKycSessionInput` gains `email` and `phone` — both optional, feed Protegey's cross-partner identity-resolution matching alongside `externalUserId`.
- `KycSessionStatus` (the `kyc.getSession()` response) gains `fullName`, `documentType`, `country`, `livenessScore`, `faceMatchScore`, `documentPhoto`, `documentBackPhoto`, `selfiePhoto`, `documentFaceCrop` — these were already returned by the backend but missing from the type. Also corrected its doc comment: this is the GET-response shape, not the same shape as the outbound `kyc.status_changed` webhook payload (the webhook's payload is narrower and has no top-level `outcome`).
- `ReportTransactionInput.segment` is now typed against the new exported `CustomerSegment` union (`'KYC1' | 'KYC2' | 'AGENT' | 'SUPER_AGENT' | 'MERCHANT' | 'CORPORATE'`) instead of a loose `string`.
- `DeviceAttributes` gains `manufacturer`, `totalStorageMb`, `freeStorageMb`, `batteryLevel`, `isCharging`, `isVpnActive` — all optional. The browser fingerprint path still doesn't populate these (no browser API backs them reliably), but native/React Native callers can now fill them in from platform device-info APIs.
- Fixed a stale doc comment on `DeviceAttributes`.

## 0.5.0

- `ReportTransactionInput` gains `customerName` — shows up directly in the Pan Studio transactions table instead of just the opaque `externalCustomerId`. Self-declared, never verified by Protegey. Send it once and it's remembered on this customer's later transactions too, even if you omit it on some of them.

## 0.4.0

- `ReportTransactionInput` gains `accountBalanceBefore` — lets a Pan Studio rule flag a withdrawal/transfer that drains most of the account balance, a classic mule-account/account-drain signal. Omit it and the corresponding rule field simply never fires.

## 0.3.0

- `ReportTransactionInput` gains `lastPasswordChangeAt`, `lastEmailChangeAt`, `lastPhoneChangeAt` (ISO 8601) — lets a Pan Studio rule flag a large transaction shortly after an account credential change, a classic account-takeover pattern. `lastPhoneChangeAt` also covers a SIM swap for telcos. Omit any of them and the corresponding rule field simply never fires — Protegey never guesses this.

## 0.2.0

- `ReportTransactionInput` gains `channel` (new `TransactionChannel` type: branch/atm/pos/online/mobile_app/ussd/agent/api/call_center), `counterpartyInstitutionCode`, and `counterpartyCountry` — lets Pan Studio rules target bank-wire and cross-border scenarios, not just mobile-money structuring.

## 0.1.0

- Initial release.
- `protegey.device.identify()` — device/session intelligence (real browser fingerprinting via ThumbmarkJS, wrapped internally).
- `protegey.transactions.report()` — transaction monitoring.
- `protegey.kyc.startSession()` / `protegey.kyc.getSession()` — identity verification + webhook-polling fallback.
- `protegey.behavioral.report()` — behavioral biometrics.
- `baseUrl` is a required constructor option, with no built-in default — see the README for why.
