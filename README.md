# @protegey/sdk

Official Protegey SDK for JavaScript/TypeScript. One package for Node.js, the browser (React, Angular, plain JS), and React Native — device intelligence, transaction and cash-deposit reporting, identity verification and behavioral biometrics, called directly from your app with your own API key.

## Install

Not yet published to npm — install directly from GitHub for now:

```bash
npm install git+https://github.com/protegey/protegey_js_sdk.git
# or pin a specific commit/tag: git+https://github.com/protegey/protegey_js_sdk.git#v0.1.0
```

Once published, this becomes:

```bash
npm install @protegey/sdk
```

Source: [github.com/protegey/protegey_js_sdk](https://github.com/protegey/protegey_js_sdk)

## Usage

```ts
import { Protegey } from "@protegey/sdk";

const protegey = new Protegey({ apiKey: "YOUR_API_KEY", baseUrl: "https://api.protegey.com" });

// Device intelligence — call on login / session start.
// In a browser, this computes a real device fingerprint automatically.
const { visitorId, action, riskScore } = await protegey.device.identify({
  externalCustomerId: "cust-9981",
  phoneNumber: "+22890000001", // optional — you already have it, never read off the device
});

// Transactions
const result = await protegey.transactions.report({
  externalTransactionId: "tx-00234",
  externalCustomerId: "cust-9981",
  customerName: "Awa Diallo", // self-declared, shows up directly in the Pan Studio transactions table
  direction: "DEBIT",
  amount: 250000,
  currency: "XOF",
  transactionType: "cashout",
  isCash: true,
  visitorId, // fold the same device signal into this transaction's decision
  location: { latitude: 5.3599, longitude: -4.0083, accuracyMeters: 25 }, // optional GPS fix your app already has
});
// result.location: the GPS fix it was scored with (rounded to ~100 m, plus gpsIpDistanceKm, isNewGpsArea, ...) or null
// result.decision: "CLEAR" | "REVIEW" | "BLOCKED"; result.alerts: the alerts it raised
const page = await protegey.transactions.list({ decision: "BLOCKED", page: 1, limit: 20 });
const tx = await protegey.transactions.get("tx-00234"); // Protegey id or your own externalTransactionId
// Note: `amount` is a decimal string ("250000.00") in list results.

// Cash deposits — record the cash taken at your branches/agents; same rules and alerts as transactions
const deposit = await protegey.cashDeposits.record({
  externalTransactionId: "dep-0001", // optional (generated when omitted) — send yours: a re-send is a 409
  externalCustomerId: "cust-9981",
  amount: 2500000,
  currency: "XOF", // required, ISO 4217
  channel: "BRANCH",
  branchId: "DKR-PLATEAU",
  depositorName: "Awa Diallo", // who physically brought the cash, if not the account holder
});
// deposit.decision: "CLEAR" | "REVIEW" | "BLOCKED"; deposit.alerts
const deposits = await protegey.cashDeposits.list({ dateFrom: "2026-11-01", minAmount: 1000000, channel: "BRANCH", limit: 100 });
const one = await protegey.cashDeposits.get("dep-0001"); // Protegey cashDepositId or your externalTransactionId; includes alerts
// Note: `amount` is a decimal string ("2500000.00") in list/get results.

// Alerts — triage from your own back office
const open = await protegey.alerts.list({ status: "OPEN" }); // pass UPPERCASE; the SDK sends the casing the API expects
await protegey.alerts.update(open.data[0].id, { status: "CONFIRMED", disposition: "CONFIRMED_FRAUD" });
const { case: createdCase } = await protegey.alerts.convertToCase(open.data[0].id);
await protegey.alerts.flagTransaction(result.transactionId); // Protegey transaction uuid, not your external id

// Identity verification (KYC) — the SDK starts the session and hands back the hosted link
const { sessionId, url: verificationUrl, expiresAt } = await protegey.kyc.startSession({
  externalUserId: "cust-9981",
  phone: "+22890000001", // optional, as is `email`
});
// expiresAt: when the link stops working — your capture-link lifetime in the portal's KYC settings
// (30 min, 1 h, 24 h, 3 days or 7 days), 24 h by default.
const current = await protegey.kyc.getSession(sessionId); // status, outcome, recommendation, decision, photos
// current.groupPresence: partner groups only — the same person's KYC at sister entities of your group
// ([{ entity, status, createdAt, matchedOn: ["FACE" | "GOVERNMENT_ID" | "PHONE" | "EMAIL"] }]) or null.
// current.status is the final decision; current.recommendation is Protegey's own verdict (APPROVE | REVIEW | REJECT | null),
// unchanged by a manual override.
// current.images.{documentFront, documentBack, selfie, documentFaceCrop}: { url, expiresAt } | null — pre-signed links
// valid ONE HOUR, re-issued on every GET. Download within the hour; call getSession() again for fresh links, never store them.
await protegey.kyc.listSessions({ status: "IN_REVIEW" });
const forCustomer = await protegey.kyc.listSessions({ externalUserId: "cust-9981" }); // exact match; rows carry recommendation + images
await protegey.kyc.updateSession(sessionId, { status: "APPROVED", reviewNote: "Document checked by hand" }); // fires kyc.status_changed
const { url: freshLink } = await protegey.kyc.resendSession(sessionId); // new link, new expiresAt

// 3D liveness — a separate, paid product (KYC above is unaffected). Same pattern: start a session,
// hand the hosted link (single-use, 30 minutes) to the person, then read the result.
const check = await protegey.liveness.startSession({ externalUserId: "cust-9981" }); // selfie-only: is a real person there?
const again = await protegey.liveness.startReverification({ externalUserId: "cust-9981" }); // same person as their KYC? (face match)
// -> { sessionId, url, ... }; a reverification of someone with no KYC face rejects with errorCode "NO_3D_ENROLLMENT"
const liveness = await protegey.liveness.getSession(again.sessionId);
// liveness.status: "PENDING" | "COMPLETED" | "EXPIRED"; liveness.livenessProven; liveness.matched (reverification only);
// liveness.billableChecks / amount (USD) — billed per check where liveness was proven, matched or not
await protegey.liveness.listSessions({ externalUserId: "cust-9981", mode: "REVERIFICATION" });

// Business onboarding (KYB) — invite by email and/or phone (at least one)
const invited = await protegey.kyb.inviteApplicant({ contactName: "Kofi Mensah", contactPhone: "+233200000000" });
// Protegey only emails the link when contactEmail is set — send invited.applicationUrl yourself otherwise (SMS, WhatsApp, ...)
const applicant = await protegey.kyb.getApplicant(invited.id); // includes `submission` once they've responded
const screening = await protegey.kyb.screenApplicant(invited.id); // sanctions/PEP: business + each owner
// applicant.submission.screeningResult.networkFlags[].groupEntities: sister entities of your partner group that
// reported that identifier (present only then).
await protegey.kyb.decide(invited.id, { decision: "REQUEST_MORE_INFO", note: "Please upload your licence" });
// -> { ..., status: "MORE_INFO_REQUIRED", applicationUrl } (applicationUrl only for REQUEST_MORE_INFO)
await protegey.kyb.resendInvitation(invited.id); // -> the submission + a fresh applicationUrl
const idCheck = await protegey.kyb.requestKycVerification(invited.id, { fullName: "Kofi Mensah", email: "kofi@example.com" });
// -> { sessionId, kybClientId, url, expiresAt, emailedTo } — see "KYB identity check" below
const { data: checks } = await protegey.kyb.listKycVerifications(invited.id); // also on getApplicant(): kycVerifications
const report = await protegey.kyb.importApplicants(existingClients, { dryRun: true }); // see "KYB import" below

// Sanctions / PEP screening of a single name
const hit = await protegey.sanctions.screen({ name: "John Doe", type: "person" }); // type is lowercase
// hit.decision: "BLOCKED" | "REVIEW" | "CLEAR"; hit.pepMatch; hit.matches[]

// Shared fraud signal network (must be enabled on your account for 7 days first)
const signal = await protegey.sharedSignals.check({ phoneNumber: "+22890000001", externalCustomerId: "cust-9981" });
// { flagged, category, reportedDaysAgo, flagConfidence, matchCount, groupMatchCount,
//   matches: [{ category, reportedDaysAgo, groupEntity }] }
// Partner groups: groupEntity names the sister entity of your group that made the report (null for the
// public network, which stays anonymous); groupMatchCount counts those reports (0 outside a group).

// Behavioral biometrics — aggregated keystroke/touch/navigation metadata only, never raw content
const behavioral = await protegey.behavioral.report({
  externalCustomerId: "cust-9981",
  sessionId: "sess-20260115-01",
  keystroke: { avgInterKeyLatencyMs: 145, typingSpeedCharsPerSec: 4.2, errorRate: 0.02 },
  touch: { avgSwipeVelocity: 22, scrollBehaviorScore: 0.8 },
  navigation: { screenSequence: ["login", "dashboard", "transfer", "confirm"] },
});
// behavioral.status === "LEARNING" for the first few sessions of any given customer — expected, not an error.
// Once scored: behavioral.stepUpRecommended tells you whether to challenge this user yourself (OTP, biometric, ...).
```

## Device location (browser)

In production your backend reports transactions server-to-server. The app's only location job is to
keep Protegey up to date with the customer's last device position: a transaction of the same
customer within ~15 minutes reuses it (GPS/IP distance, impossible travel, new area, mock location).

```ts
// e.g. on login / app open — reads navigator.geolocation and sends it with the device identify call
const sent = await protegey.location.update({ externalCustomerId: "cust-9981" });
// sent: the GpsLocationInput that was sent, or null (no permission, no fix, not a browser)

// Only read it, without sending anything (e.g. to pass it yourself to device.identify())
const position = await protegey.location.current({ timeoutMs: 3000, highAccuracy: false });
```

- **No prompt unless you ask.** By default the position is only read when the browser permission is
  already `granted` (checked with the Permissions API first), so collection stays silent. Pass
  `requestPermission: true` to let the browser show its prompt when the user hasn't decided yet —
  ideally after your own explanation. A denied permission is never re-asked; a refusal simply means
  no position.
- `timeoutMs` (default 1500) bounds the wait for a fresh fix, then the browser's cached position is
  used if it has one. `highAccuracy` defaults to `true` (GPS); `false` saves battery.
- **Never throws.** No position, or a failed identify call, resolves to `null` — nothing else.
- **Node.js / servers:** a no-op that resolves to `null` (there is no `navigator.geolocation`).
  React Native: use `@protegey/react-native-sdk`, which has the same `location.update()`.

## KYB identity check

Once a business has submitted its application, `kyb.requestKycVerification(clientId, input?)`
asks the person behind it — the applicant's contact by default, or e.g. a director via
`fullName` — to verify their identity. It is a regular KYC session (billed as one) linked to the
applicant; call it as many times as you need, one session per call.

- Protegey emails the link **only when you pass `email`** (`emailedTo` echoes it, else `null`) —
  otherwise deliver the returned `url` yourself.
- The link lasts your capture-link lifetime setting, and never less than 7 days for a KYB-linked
  check (`expiresAt`).
- The name read on the ID document is compared with `fullName` (default: the contact name):
  `nameMatch` is `MATCH` / `MISMATCH` (order, case and accents ignored; extra middle names
  tolerated), `null` before a result.
- Results arrive on `kyc.status_changed` with `kybClientId` and `kybNameMatch`; read them with
  `kyb.listKycVerifications()`, `getApplicant().kycVerifications` or `kyc.getSession()`.
- 400 if the applicant hasn't submitted their application yet; 404 for an unknown `clientId`.

## KYB import

`kyb.importApplicants(applicants, { dryRun? })` brings your existing KYB clients (1 to 1000 per
call) into Protegey. The columns are the same as the portal's CSV template: `legalName`,
`country` (ISO 3166-1 alpha-2) and `contactName` are required, plus `contactEmail` or
`contactPhone`; `status` is `APPROVED` (default) or `PENDING_REVIEW`; `externalReference` is your
own unique id.

- Imported clients are created already submitted and are **never emailed**.
- Invalid or duplicate applicants are reported in `errors` (`row` = 0-based index, `field`,
  `code`) and skipped — the call still returns 200. `dryRun: true` validates only.
- Sanctions/PEP screening runs in the background: follow it with `kyb.getImport(importId)`
  (`status` SCREENING → COMPLETED, `flaggedClientIds`) and `listApplicants({ importId })`.
  Protegey never auto-rejects a match — reviewing flagged clients is up to you.
- Applicants carry `source` (`invitation` | `import`), `externalReference` and `importBatchId`.

## Transaction risk context (optional)

`transactions.report()` accepts three optional objects. Send what you know, omit the rest: a rule on a
field you never send simply never fires.

```ts
await protegey.transactions.report({
  externalTransactionId: 'tx-9', externalCustomerId: 'cust-1', direction: 'DEBIT', amount: 50000, transactionType: 'withdrawal',
  paymentInstrument: { type: 'card', id: cardFingerprint, holderMatchesCustomer: false, country: 'GH' },
  accountActivity: { lastPayoutDetailsChangeAt: '2026-12-21T09:00:00Z', failedLoginsLast24h: 4 },
  bet: { sport: 'football', marketType: 'match_result', odds: 2.5, status: 'placed', eventStartAt: '2026-12-22T18:00:00Z' }, // betting only
});
```

`paymentInstrument.id` is hashed on receipt and never stored as sent.

## Data erasure

Erase a customer's (or a KYB applicant's) personal data, for example on that person's request. The API key
decides sandbox vs live data. Records you must keep by law are anonymized or retained, never silently
dropped: the receipt lists each category with its `action` (`DELETED`, `ANONYMIZED`, `RETAINED`) and,
when retained, a `retentionReason`. Run it with `dryRun` first to see what would happen.

```ts
const preview = await protegey.dataErasure.eraseCustomer('cust-1', { dryRun: true }); // changes nothing
const receipt = await protegey.dataErasure.eraseCustomer('cust-1');
await protegey.dataErasure.eraseKybApplicant(clientId);
await protegey.dataErasure.getReceipt(receipt.erasureId!);
```

## Errors

Every non-2xx response throws `ProtegeyApiError` with `status`, `message` (validation messages
joined with ", "), `errorCode` and the raw `body`. `errorCode` is set for the account-gating 403s:
`PARTNER_SUSPENDED` and `PARTNER_CONTRACT_REQUIRED` (both only block write calls; reads keep
working), and for `NO_3D_ENROLLMENT` (a 400: 3D liveness reverification of someone with no KYC
face on record — export `NO_3D_ENROLLMENT` to compare against). A duplicate `externalTransactionId` (transaction or cash deposit) is a 409.

## Sandbox vs live

There's no flag to set: the API key you pass decides. Your sandbox key sees only sandbox KYC
sessions, transactions, cash deposits, alerts and KYB applicants, and is limited to 100 transactions (cash
deposits included) and 10 KYC sessions per day (UTC).

KYB test mode: with a sandbox key, an applicant whose `contactName` starts with `sandbox_kyb_submit`,
`sandbox_kyb_review`, `sandbox_kyb_pep` or `sandbox_kyb_sanctions` gets a simulated, already-submitted
application (business `SANDBOX TEST COMPANY`) whose owner screening comes out clear, to review, PEP or
sanctioned respectively. No email is sent.

## Webhooks

Protegey POSTs JSON events to your webhook URL, signed with your webhook secret:
`X-Signature = hex(HMAC_SHA256(secret, "{X-Timestamp}.{rawBody}"))`. Verify against the **raw**
request body, server-side only (never ship the secret to a browser):

```ts
import express from "express";
import { constructWebhookEvent } from "@protegey/sdk";

app.post("/webhooks/protegey", express.raw({ type: "application/json" }), async (req, res) => {
  let event;
  try {
    event = await constructWebhookEvent({
      rawBody: req.body, // Buffer — not a re-serialized object
      signature: req.header("X-Signature"),
      timestamp: req.header("X-Timestamp"),
      secret: process.env.PROTEGEY_WEBHOOK_SECRET!,
    });
  } catch {
    return res.sendStatus(400);
  }
  // Deduplicate on event.eventId — failed deliveries are retried up to 5 times over ~3 hours.
  switch (event.type) {
    case "kyc.status_changed": /* event.sessionId (= startSession's), event.status: APPROVED | IN_REVIEW | DECLINED, event.recommendation */ break;
    case "kyb.status_changed": /* event.clientId, event.status, event.submissionStatus (UPPER_SNAKE), event.decision */ break;
    case "alert.created":
    case "alert.status_changed": /* event.alertId, event.status */ break;
    case "transaction.blocked": /* event.transactionId, event.amount (a number here) */ break;
    case "webhook.test": break;
  }
  res.sendStatus(200);
});
```

`verifyWebhookSignature()` returns a boolean instead of throwing. Both reject deliveries whose
timestamp is more than 5 minutes off (`toleranceSeconds` to change).

`kyc.status_changed` fires on an automated result **and** on a manual status change (portal or
`kyc.updateSession()`). Its `sessionId` is the same id `startSession()` returned, and it carries
`recommendation` (Protegey's verdict) next to `status` (the final decision). Every status-like
field is UPPER_SNAKE_CASE, including `kyb.status_changed.submissionStatus` and
`decision.manualReview.previousStatus` / `newStatus`. Failed deliveries are retried up to 5 times
over ~3 hours with the same `eventId` — deduplicate on it.

## `baseUrl` — no default, on purpose

This package ships inside apps (especially mobile) that can't be force-updated the moment
Protegey's own API domain changes. Baking in a guess would risk every already-shipped app
silently talking to a stale host later — so `baseUrl` is required, with no fallback. Confirm the
current value with Protegey before you ship (it can differ between environments and change
independently of this package's version).

## Outside the browser (Node.js, React Native)

`device.identify()` needs a DOM to compute a real fingerprint. Outside a browser there's no DOM,
so it falls back to a fresh random id on every call — fine for a quick check, but not a stable
per-device identifier. If you have your own persistent id (e.g. one you store with AsyncStorage
on React Native, or generate once per server-side account), pass it explicitly:

```ts
await protegey.device.identify({ visitorId: myStoredDeviceId, externalCustomerId: "cust-9981" });
```

## What's in v0.8

The full partner API (all 33 endpoints):

- `protegey.device.identify()` — device/session intelligence.
- `protegey.location.update()` / `.current()` — browser GPS position, sent with the device identify call.
- `protegey.transactions.report()` / `.list()` / `.get()` — transaction monitoring.
- `protegey.cashDeposits.record()` / `.list()` / `.get()` — cash deposits.
- `protegey.alerts.list()` / `.get()` / `.update()` / `.flagTransaction()` / `.convertToCase()` — alert triage.
- `protegey.kyc.startSession()` / `.listSessions()` / `.getSession()` / `.updateSession()` / `.resendSession()` — identity verification.
- `protegey.kyb.inviteApplicant()` / `.listApplicants()` / `.getApplicant()` / `.resendInvitation()` / `.screenApplicant()` / `.decide()` / `.requestKycVerification()` / `.listKycVerifications()` / `.importApplicants()` / `.getImport()` — business onboarding.
- `protegey.sanctions.screen()` — sanctions/PEP name screening.
- `protegey.sharedSignals.check()` — cross-partner shared fraud signal network.
- `protegey.behavioral.report()` — behavioral biometrics (keystroke/touch/navigation/session).
- `protegey.dataErasure.eraseCustomer()` / `.eraseKybApplicant()` / `.getReceipt()` — personal data erasure.
- `verifyWebhookSignature()` / `constructWebhookEvent()` — webhook verification + typed events.

## Security note

Your API key is used directly from your app (browser or mobile) — the same key your backend would
otherwise use server-side. Keep it out of source control and public repos the same way you would
any other secret. Protegey does not perform request rate-limiting or origin allowlisting on your
behalf today.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```
