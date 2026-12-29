# Campaign customer outcomes

Rule version 1 is a read-only classification of existing records. No history backfill or production migration is needed. The raw provider status remains available in attempt history.

Eight primary filters: Booked, Action Required, Service Planned, Closed, No Decision, Not Reached, Call Failed, Pending. Each row shows the reason and the latest attempt result. Date, duration and summary describe the outcome-selected interaction. A sync date is not displayed as a call date.

Booked requires an exact active CRM reference and matching dealership, phone and available vehicle suffix. A request or agent-reported booking reference alone cannot confirm a booking. Pending callbacks are matched by source call ID. Cancelled/completed operational records do not count as active confirmations.

Human reach requires customer speech in a structured transcript. Provider human flags, duration, agent-only transcripts and summaries alone do not establish human contact. Explicit machine evidence with conflicting human evidence requires review. Zero-second answered calls await reconciliation; a settled result with missing evidence requires review. Explicit silence is Not Reached. Ambiguous legacy S2 (sold vehicle or wrong number) remains under review.

An active booking or pending CRM callback persists across unsuccessful retries. An unresolved request also persists across an acknowledgement without a new decision. A later substantive human outcome supersedes an earlier intention. Explicit DNC remains sticky. Service refusal alone is not DNC.

Outcome cards count customers; Calls Attempted counts provider attempts. Human Conversations counts customers with verified human speech. Chart contact counts use the same classifier. Status/reason search and filters operate on customer outcomes.

Retries use the shared evidence rules on both queue submission and cron dispatch. Explicit voicemail and silence can be manually selected only when other restrictions permit. Unknown/conflicting evidence, conversations, completed feedback, opt-outs, active CRM appointments/callbacks and duplicate/in-flight retries remain blocked. Existing calling windows, agent pinning, chargeable-call confirmation and audit reservations remain enforced. History at the query safety bound is held for review.

No automated calls or production writes are part of this change. Historical reports outside campaign details retain their existing contracts. Full typecheck/build and authenticated rendering must pass CI/release validation before deployment.
