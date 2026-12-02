# LeadOps AI

![Product demo: submit a solar enquiry, approve a timestamped call finding, and download the confirmed survey as a calendar event](docs/leadops-product-demo.gif)

*Captured in the local preview with simulated integrations.*

LeadOps AI connects inbound enquiries, AI-assisted call qualification, and follow-up scheduling. It gives managers a review screen where they can check what a lead said, approve a summary, and save the outcome to HubSpot. The included workflow uses residential solar enquiries and roof surveys.

[Run the demo](#quick-start) · [See the workflow](#how-it-works) · [Check what was verified](#implementation-status)

## Who it’s for

- **Solar installers and home-service teams** that qualify inbound leads by phone and schedule site visits.
- **Sales operations and CRM teams** that want campaign attribution, approved call notes, and appointment details recorded against the same HubSpot task.
- **Agencies and automation builders** looking for a reference workflow they can adapt to another service, qualification checklist, or CRM.

## How it works

![Workflow: solar enquiry, HubSpot intake, call qualification, manager approval, HubSpot update, and calendar handoff](docs/leadops-demo-flow.gif)

| Step | What happens |
| --- | --- |
| Capture an enquiry | The browser form passes a synthetic enquiry and its UTM attribution to n8n. HubSpot receives a contact and a first-contact task. |
| Qualify a call | Deepgram transcribes a staged recording. Gemini drafts findings with quotes and timestamps so reviewers can check the evidence. |
| Review and approve | A manager can play cited clips, edit or omit findings, and explicitly approve the summary before it is saved to HubSpot. |
| Confirm a survey | The manager records an agreed time in Europe/Kyiv. The app saves the confirmation and exports an `.ics` file for manual calendar import. |
| Record message history | An optional workflow saves a sample WhatsApp conversation to the same task. Repeating the save returns `already_synced`. |

## Quick start

**Try the browser demo without credentials.** Install Node.js 24, then run the preview from the repository root. The demo has no package dependencies.

```sh
npm run demo
```

Open [the local preview](http://127.0.0.1:8791/demo) and follow this one-minute walkthrough.

1. **Intake.** Select **Lviv** and **Meta Ads**, send the demo enquiry, and point out the contact and task IDs. Resending the same enquiry keeps the same records.
2. **Manager review.** Choose **Use demo recording**, then **Qualify recording**. Play the **Interest** excerpt. The quote includes the lead's interest in rooftop solar and the south-facing roof. Check the approval box and save the summary.
3. **Survey.** Enter an agreed date and time in Europe/Kyiv, confirm the survey, and download the `.ics` file. It can be imported manually into Google Calendar.

The preview simulates HubSpot, n8n, and the AI providers using local fixtures. It uses a timed cue track if a staged WAV is unavailable. The fixture supplies the text shown in the review. Preview state lives in a separate local SQLite database.

**Run the automated tests or print a sample qualification.**

```sh
node lead-qualification/qualify.mjs --demo
npm test
```

**Run the integrated demo.** Copy [`.env.example`](.env.example) to `.env`. Configure local n8n, HubSpot, Deepgram, and Gemini as described in the [intake setup](leadops-intake/README.md) and [call qualification setup](lead-qualification/README.md). Once the workflows are configured, start the server from the repository root.

```sh
npm start
```

1. Open the [local lead form](http://127.0.0.1:8787/demo) and submit a synthetic enquiry.
2. Open **Manager review**, select **Use demo recording** or upload a staged recording, and click **Qualify recording**. The staged WAV is included.
3. Play a cited clip, review the findings, and save the approved summary to HubSpot. **Save draft changes** lets you resume the review after a restart. Reattach the original recording for playback.
4. Enter the agreed survey time, choose **Confirm & sync**, and import the downloaded calendar event into your calendar.
5. If you enabled the [sample WhatsApp workflow](lead-qualification/hubspot-demo-whatsapp.n8n.json), save the sample conversation and check the same HubSpot task for all three updates.

## Repository layout

- [`leadops-intake/`](leadops-intake/) contains the Node.js service, SQLite-backed intake, browser form, and n8n workflows for routing enquiries.
- [`lead-qualification/`](lead-qualification/) contains the transcription and AI pipeline, manager review interface, and workflows for syncing the approved summary, appointment, and sample messages.
- [`prototype/`](prototype/) contains a standalone interface prototype with light, dark, and system themes.
- [`docs/`](docs/) contains the animated workflow walkthrough.

## Implementation status

| Mode | What has been verified |
| --- | --- |
| Local preview | Synthetic enquiry, duplicate handling, playback of cited excerpts, manager approval, survey confirmation, and calendar export. The CRM and AI integrations are simulated. |
| Integrated workflow | A staged enquiry and an edited draft restored after restart were verified in HubSpot. Repeating the approval returned `already_synced`. |
| Twilio WhatsApp sandbox | A real test message was received through the sandbox and saved by n8n as a note on the matching HubSpot contact. See the [Twilio WhatsApp setup](lead-qualification/twilio-whatsapp.md). |

Live outbound calls are future work.

The demo supports English and Ukrainian, searchable selection across 23 cities, and nine campaign sources. The Manager review includes a staged stereo WAV. The [experimental Meta workflow](lead-qualification/whatsapp-live.md) is available for a separate setup.

## Contributing and license

See [Contributing](CONTRIBUTING.md) for local checks and pull requests, and [Security](SECURITY.md) for vulnerability reporting.

The project source code and documentation are available under the [MIT License](LICENSE). Third-party names and marks, including HubSpot and n8n logos, remain subject to their owners' terms.
