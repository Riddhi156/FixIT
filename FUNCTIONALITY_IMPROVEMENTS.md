 # FixIt: Functionality Improvement Opportunities

This list is prioritised by impact. The first group addresses gaps that must be resolved before treating the product as a real customer-facing service.

## Priority 0 — Security and Data Isolation

| Improvement | Current behaviour | Recommended change |
| --- | --- | --- |
| Use one authenticated API | The active UI uses email-based mock login; several `/api/*` endpoints accept no credentials. | Make the JWT marketplace API the single API contract, or implement equivalent secure authentication for `/api/*`. Remove mock users outside development. |
| Scope every resource to its owner | `GET /api/bookings`, appliance endpoints, tracking, cancellation, and reviews can expose or alter records without verifying the requester. | Require authentication and enforce ownership/role checks in every query and mutation. Never accept an email or property ID as proof of access. |
| Separate roles safely | Customer, technician, and admin screens can access the sandbox booking list. | Add role-based authorization middleware and dedicated dashboard endpoints that return only permitted records. |
| Protect secrets and browser storage | The mock profile is held in `localStorage`; AI and payment setup depends on environment values. | Use short-lived access tokens with refresh-token protection or secure cookies; keep secrets only on the server; rotate compromised keys. |
| Add rate limits and abuse controls | AI diagnosis and chat endpoints are public and potentially expensive. | Add per-user/IP limits, request-size limits, CAPTCHA or bot protection where needed, quotas, and audit logs. |

## Priority 1 — Make the Core Service Real

### Unify the two product implementations

There are currently two parallel concepts of users, bookings, technicians, diagnosis, and payments. This creates duplicated business rules and makes the UI difficult to trust.

Recommended path:

1. Choose the JWT marketplace schema and API as the source of truth.
2. Update the React application to call those APIs using an authenticated Axios client.
3. Migrate any useful `fx2_*` sandbox data into the main schema only if required.
4. Retire the compatibility routes after the UI transition and test coverage are complete.

### Replace simulations with integrations

- **Technician location:** accept opt-in background location updates from a technician app, persist timestamped positions, and calculate ETA using a routing provider. Label any demo location clearly until then.
- **IoT:** ingest authenticated device/webhook events through a device registry. Store time-series readings, retain alert history, and allow threshold configuration per property/device.
- **Payments:** create an order server-side, open the provider checkout in the client, verify the signed webhook server-side, and make payment state transitions idempotent. Do not mark a payment paid from a client-provided amount.
- **Technician availability:** use schedules, service areas, workload, acceptance time, and skills—not just first matching comma-separated skills.

### Improve booking state management

- Define a state machine with allowed transitions, actor permissions, timestamps, and reasons for cancellation.
- Use database transactions and locking when accepting a bid or assigning a technician so two users cannot claim the same worker/job.
- Include rescheduling, no-show, refund, support escalation, and dispute states.
- Send notifications for new bids, assignment, arrival, cancellation, payment, and review reminders; Socket.io should be complemented by durable push/email/SMS notifications.

## Priority 2 — Improve Diagnosis Quality and Safety

- Show a prominent safety disclaimer and emergency advice for electrical, gas, flooding, and structural risks. Direct immediate dangers to emergency services or qualified professionals rather than DIY.
- Validate model output against a complete schema, reject or repair invalid responses, and avoid presenting fabricated costs/parts as facts.
- Save diagnosis inputs, model/version, response, confidence, and user feedback for quality evaluation—with consent, retention limits, and redaction of personal data.
- Use a category-specific price catalogue, locality, technician rates, and job complexity to create estimate ranges. Present the estimate as provisional until inspection.
- Add an AI fallback message that is useful and transparent when Gemini, Groq, iFixit, or image processing fails. The customer should not receive a generic server error.
- Deduplicate the repeated translation instruction in `backend/src/routes/fixit2/diagnosis.ts` and centralise prompts/configuration so they can be tested and versioned.
- Add image malware/content checks, EXIF stripping, object storage, signed URLs, and automatic deletion policies instead of serving uploads directly from the app filesystem.

## Priority 3 — Product Experience

- Add a clear first-run choice: customer, technician, or administrator. The current customer role is forced from cached state, which makes role testing and use ambiguous.
- Let customers save multiple addresses, choose a service time, see real arrival windows, compare bids/technicians by price, rating, verification, and distance, and communicate with the technician in-app.
- Add booking detail pages with a timeline, invoice, parts approval, photos before/after repair, and download/share options.
- Make technician workflows mobile-first: onboarding/KYC, document verification, service areas, availability calendar, job accept/decline, navigation, earnings, and payout history.
- Turn the admin screen into a controlled operations console: verification queues, flagged jobs, refunds, pricing configuration, technician quality metrics, and audit trails.
- Make Home Health useful beyond the demo: warranty reminders, recurring maintenance plans, health-score explanations, confirmed device ownership, notification preferences, and actionable alerts.
- Ensure all user-facing language options are fully supported. The UI exposes Spanish while the repository locales are English, Hindi, Tamil, Marathi, and Telugu; align selectable languages with available translations and provide fallback handling.

## Priority 4 — Engineering Quality and Operations

- Add unit tests for validation, matching, booking transitions, payment verification, and authorization; add integration tests for full customer-to-completion workflows; add end-to-end browser tests for diagnosis and booking.
- Add a CI pipeline that runs type checks, linting, tests, dependency/security scans, and production builds.
- Introduce API versioning and generate an OpenAPI specification so frontend and backend contracts stay aligned.
- Use structured logs, error tracking, uptime checks, and metrics for API latency, model failures, booking conversion, and payment success.
- Add database migrations for both schemas, backups, restore drills, connection pooling, indexes based on query patterns, and geospatial indexing for real worker matching.
- Consolidate configuration and provide `.env.example` files for both applications with clear development, staging, and production settings.
- Resolve the frontend/backend default-port mismatch (`5000` vs. `4000`) or document a single development command that configures both consistently.
- Use React Query for server data already listed in the dependencies: cache bookings/technicians, invalidate mutations, provide loading/error states, and avoid manual polling where real-time events are available.

## Suggested Delivery Sequence

1. Secure and unify authentication, authorization, and data ownership.
2. Move the current UI onto one API and test the complete booking flow.
3. Implement real payment confirmation and reliable booking state transitions.
4. Replace technician/tracking/IoT simulations with production integrations.
5. Improve AI safety, observability, quality measurement, and customer experience.

This order prevents investment in polished features built on unprotected or duplicated backend paths.
