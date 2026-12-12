# Kajal v107 release checklist — review before activating

This branch deliberately does not change production Sarvam, Supabase or Vercel.

1. Review the callback-preference migration and take a database snapshot. Apply the migration to a test Supabase branch first. The code requires preferred_callback_at, so the approved migration must precede website/API promotion. No existing requested_at is removed.
2. Verify a cloned QA Kajal draft (do not modify production v106), its prompt, human callback tool, and all currently active booking/cancellation tools. The new complaint-update route is available after code deployment but requires a separately authorized Sarvam tool addition. The existing complaint-create tool can reuse and append the same verified unresolved category without adding a callback when advisor_followup_requested=false.
3. For AI return calls, retain existing controlled enablement, dedicated v77 callback agent, explicit number allowlist, campaign source verification and calling hours. A request/preference is not proof of a scheduled/attempted call; Kajal must not promise automatic return calls without a verified eligible queue entry.
4. Test human callback in 30 minutes with an existing open complaint. Confirm one pending task with preferred_callback_at and no second task.
5. Test complaint correction: same reference, original and new statements present, no additional callback.
6. Test a confirmed booking alongside an open complaint; agent recognizes both and never creates another booking without separate approval.
7. Test website callback rows: explicit time appears; unknown time reads "Time to be agreed"; status/dial state remain distinct.
8. Test read-only QA Playground Calls listing and transcript recovery as IT Super User; ensure ordinary dealership users receive 403.
9. Run npm test, npm run lint and npm run build on final branch head. If a provider route or tool config differs, resolve before publishing.
10. Open PR for review. Separate approvals are necessary for merge, migration, deployment, Sarvam draft commit and any real outbound calls.

Known limitation: QA playground list retrieves recent debug attempts and transcripts, not provider execution traces, which remain in Sarvam. It intentionally does not populate operational call records.
