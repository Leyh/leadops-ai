# LeadOps AI maintenance handoff

LeadOps AI is a portfolio project for residential solar enquiries. The [project README](../README.md) describes the demo and its verification status. The [qualification guide](../lead-qualification/README.md) covers local setup, manager review, and HubSpot synchronization.

## Behavior to preserve

- Send synthetic enquiries through n8n to create a HubSpot contact and follow-up task with campaign attribution. Reuse the same records on replay.
- Qualify a staged recording and retain its original quotes and timestamps. Restore saved drafts after a server restart without contacting the transcription or AI providers again.
- Scope each draft to its enquiry. Reject stale approvals after a replacement and reject a draft from another enquiry.
- Let the manager edit or omit findings, play cited excerpts from the matching recording, and explicitly approve the final summary before it is written to HubSpot.
- Keep the approved summary, survey confirmation, and sample WhatsApp history on the same task. Repeating an unchanged write should return `already_synced`.
- Export the confirmed survey as an `.ics` file for manual calendar import. Existing v0 enquiries should still open, with a recovery path when they have no saved draft.

## Entry points

- [Intake and review API](../leadops-intake/server.mjs)
- [Manager review UI](../lead-qualification/review.html)
- [Audio qualification pipeline](../lead-qualification/qualify.mjs)
- [Approved-summary n8n workflow](../lead-qualification/hubspot-approved-summary.n8n.json)
- [Twilio WhatsApp Sandbox setup](../lead-qualification/twilio-whatsapp.md)

Run the preview or test suite from the repository root with Node.js 24:

```powershell
node leadops-intake/preview.mjs
node --test lead-qualification/verify.mjs lead-qualification/verify-live-whatsapp.mjs leadops-intake/verify.mjs
```

Use synthetic data and mocked providers for automated tests. Keep credentials, local databases, and private recordings outside Git. The bundled recording is staged demo material.
