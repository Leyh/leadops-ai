# Lead qualification after a call

Deepgram transcribes a staged stereo WAV. Gemini or OpenAI returns findings with transcript segment IDs. LeadOps resolves those IDs to exact quotes and start and end times. Findings without supporting evidence can be `null`. LeadOps rejects manager speech and unknown segment IDs as evidence. A contact ID can associate the draft with a synthetic enquiry.

## Run the local checks

From the repository root with Node.js 24:

```powershell
node lead-qualification/qualify.mjs --demo
node --test lead-qualification/verify.mjs
```

The `--demo` command reads the sample transcript and model response in `demo-call.json` without calling an external API. Its timestamps correspond to the bundled `demo-call.wav`.

## Test Deepgram and Gemini

Use the bundled `demo-call.wav` or a staged stereo WAV with the manager on the left channel and the lead on the right. On Windows, an installed English speech voice can generate a separate example:

```powershell
node lead-qualification/new-demo-audio.mjs demo-call-generated.wav
```

Set `DEEPGRAM_API_KEY`, `LEADOPS_SUMMARY_PROVIDER=gemini`, and `GEMINI_API_KEY` in your local `.env`. Get the Gemini key from [Google AI Studio](https://aistudio.google.com/apikey). The default Gemini model is `gemini-3.1-flash-lite`. Set `LEADOPS_GEMINI_MODEL` to select a different model that supports structured output.

Run the command below. Replace `123456` with the test contact ID or omit the last argument.

```powershell
node --env-file=.env lead-qualification/qualify.mjs lead-qualification/demo-call.wav 123456
```

The command prints a JSON draft with `pending_manager_review` status. Play the cited excerpts and check that each finding is supported by the lead's words. The CLI generates the draft for review. The manager confirms the survey and saves approved results from the review page.

[Deepgram prerecorded audio](https://developers.deepgram.com/docs/pre-recorded-audio) · [Deepgram multichannel audio](https://developers.deepgram.com/docs/multichannel) · [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

For OpenAI, set `LEADOPS_SUMMARY_PROVIDER=openai` and `OPENAI_API_KEY`. Use `LEADOPS_OPENAI_MODEL` to override the default `gpt-4.1-mini`.

## Review a draft locally

Save the JSON produced by `qualify.mjs` to a local file. To generate a simulated draft on Windows:

```powershell
node lead-qualification/qualify.mjs --demo | Set-Content -Encoding utf8 "$env:TEMP\leadops-draft.json"
```

Open [review.html](review.html) in a browser and select the JSON and its matching call recording. Use the bundled WAV for `--demo`. For a provider run, use the JSON and WAV from the same run.

Listen to the cited excerpt before confirming a date. Enter the agreed date and time in Europe/Kyiv, confirm it with the lead, and download `confirmed-survey.json`. The export contains the draft, evidence, confirmation time, and a handoff note.

## Sync a test confirmation to HubSpot

### Optional staged Twilio call

The two-participant test uses `<Dial><Number>` and requires a Twilio setup that permits that operation. To test an individual call with a trial account, use **Try out Voice** with a verified number. See [Twilio trial Voice](https://www.twilio.com/docs/usage/trials/try-out-voice) and [Voice pricing by country](https://www.twilio.com/en-us/voice/pricing/ua).

For the two-participant scenario, set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `LEADOPS_TEST_CALL_FROM` in your local `.env`. Set `LEADOPS_TEST_CALL_MANAGER` and `LEADOPS_TEST_CALL_LEAD` to two consenting testers' numbers in international format.

Restart LeadOps and open **Manager review** for a new demo enquiry. Confirm that both participants are ready and select **Start test call**. Twilio calls the manager first and dials the second participant after the manager answers. A second request for the same enquiry does not place another call. Check the Twilio call log before retrying an uncertain request. This test places a call without recording it. Use the staged WAV to test qualification.

### Confirm a survey from Manager review

Import [hubspot-survey-sync.n8n.json](hubspot-survey-sync.n8n.json) into local n8n. Select your **HubSpot Service Key** in **Read demo contact**, **Read demo task**, and **Update demo task body**. On **Receive manager confirmation**, configure **Header Auth** with header name `X-LeadOps-Survey-Token` and a random secret value. Publish the workflow.

Set the same value as `LEADOPS_SURVEY_TOKEN` in your local `.env`. The default webhook is `http://127.0.0.1:5678/webhook/leadops-confirm-survey`. Use `LEADOPS_SURVEY_WEBHOOK` to override it. Restart the server from the repository root:

```powershell
node --env-file=.env leadops-intake/server.mjs
```

1. Submit a synthetic enquiry from the [local intake page](http://127.0.0.1:8787/demo) and choose **Open manager review**. The review initially loads sample findings when there is no saved draft.
2. To test qualification, choose **Use demo recording** or upload a staged stereo WAV of up to 20 MiB, then select **Qualify recording**. Deepgram receives the WAV. The configured AI provider receives time-aligned transcript segments. Review the findings and save the approved summary separately.
3. Enter the agreed date and time in Europe/Kyiv, confirm it with the lead, and choose **Confirm & sync**. LeadOps uses the enquiry ID to locate the contact and task. The first request saves the confirmation. An identical replay reports that it is already saved. A different time for an already synchronized task returns a conflict.
4. After confirmation, choose **Download calendar event** to export a 30-minute `.ics` event for manual import. The file uses the confirmed time and omits contact details.

### Upload a confirmation file

Import [hubspot-survey-upload.n8n.json](hubspot-survey-upload.n8n.json). Select your **HubSpot Service Key** in **Read demo contact**, **Read demo task**, and **Update demo task body**. Choose **Execute workflow** to open the local test form.

Upload `confirmed-survey.json` and enter the contact and task IDs from your synthetic enquiry. Open **Verify confirmation** after submitting. A new confirmation should return `updated`. Repeating the same confirmation should return `already_synced` with `should_update: false`.

The form reads the date, time, and time zone from the export. If the export includes a contact ID, it must match the ID entered in the form. The workflow sends HubSpot the fields needed to update the task.

### Save an approved call summary

After **Qualify recording**, edit a finding or clear **Include in summary** to omit it. Quotes and timestamps come from the draft. After editing, check **I reviewed these findings and quotes** again. For a first edit test, use a task without a saved summary.

Import [hubspot-approved-summary.n8n.json](hubspot-approved-summary.n8n.json). On **Receive manager confirmation**, select the **Header Auth** credential used for survey confirmation. Use your **HubSpot Service Key** in **Read demo contact**, **Read demo task**, and **Update demo task body**. Publish the workflow and restart LeadOps. The default webhook is `http://127.0.0.1:5678/webhook/leadops-approved-call-summary`. Override it with `LEADOPS_SUMMARY_WEBHOOK`. This workflow uses the same `LEADOPS_SURVEY_TOKEN`.

Review the findings and their sources, check **I reviewed these findings and quotes**, and choose **Save approved summary to HubSpot**. The existing task receives the findings, quotes, and timestamps. Repeating the same approval returns `already_synced`. An existing, different approved summary triggers a conflict for manual review. LeadOps stores drafts in local SQLite after qualification. **Save draft changes** saves edits and selections locally for later review.

#### Resume a review

1. Restart the server with the same database and reopen **Open manager review** for the same enquiry. The saved draft loads without calling the transcription or AI provider again. Check the approval box again before saving an approved summary.
2. Attach the original WAV, or choose **Use demo recording** if that was the original. LeadOps checks the file's hash before enabling excerpt playback. Use **Qualify replacement recording** to replace the draft with findings from another WAV.
3. Review the quotes and choose **Save approved summary to HubSpot** to save the approval and current edits. If the draft changed, reload the enquiry and review the latest version before approving it.

Existing v0 enquiries load from the same database. If a qualification was created only in v0, the reopened review shows sample findings. Select the original recording and qualify it to create a saved draft for the enquiry.

### Manual workflow test

Import [hubspot-survey-confirmation.n8n.json](hubspot-survey-confirmation.n8n.json) into local n8n. In **Confirmed demo review**, replace both ID placeholders with the IDs from your own synthetic enquiry. Adjust the example date and time if needed. Select your **HubSpot Service Key** in **Read demo contact**, **Read demo task**, and **Update demo task body**, then choose **Execute workflow**.

The workflow validates the test contact email, checks the task association and submission marker, and appends one confirmation to the existing task. Repeating the same date and time returns `already_synced`. A different time on an already synchronized task requires review.

### Sample WhatsApp history

Import [hubspot-demo-whatsapp.n8n.json](hubspot-demo-whatsapp.n8n.json). On **Receive sample history approval**, select the same **Header Auth** credential as the approved-summary workflow. In **Read demo contact**, **Read demo task**, and **Update demo task body**, select your **HubSpot Service Key**. Publish the workflow and restart LeadOps. Its default endpoint is `http://127.0.0.1:5678/webhook/leadops-demo-whatsapp`. Override it with `LEADOPS_WHATSAPP_WEBHOOK`. It uses the same `LEADOPS_SURVEY_TOKEN`.

Open a linked **Manager review**, check the three fictional messages under **WhatsApp history**, and choose **Save sample WhatsApp history to HubSpot**. The workflow appends the sample messages to the synthetic task. A replay returns `already_synced`. A different existing history block triggers a conflict. The approved summary and survey confirmation stay on the same task.

For an inbound test message saved as a contact note, see the [Twilio WhatsApp Sandbox setup](twilio-whatsapp.md). See also the [recording script](recording-script.md) and the [experimental Meta WhatsApp setup](whatsapp-live.md).
