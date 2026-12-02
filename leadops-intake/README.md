# LeadOps AI · Enquiry intake

The local service accepts a synthetic residential solar enquiry and stores a contact, a first-contact task, and UTM attribution in SQLite. The SQLite-only API identifies its responses with `mode: local_demo`. It requires Node.js 24 and runs without extra packages or API keys.

## Run the SQLite-only demo

From this directory, start the service:

```powershell
node server.mjs
```

In a second terminal in this directory, run this Windows example twice:

```powershell
curl.exe -i http://127.0.0.1:8787/leads -H "Content-Type: application/json" --data-binary "@fixture.json"
```

With a fresh database, the first request returns `201` and `replayed: false`. The second returns `200` and `replayed: true` with the same `contact_id` and `task_id`. Changing the payload while reusing the same `submission_id` returns `409`. The default database is `leadops-demo.sqlite` in the current directory. Set `LEADOPS_PORT` or `LEADOPS_DB` to use a different port or database file.

## Verify local behavior

```powershell
node --test verify.mjs
```

The tests use a separate temporary database and check invalid phone numbers, concurrent replays, submission ID conflicts, and replays after reopening the database. A new enquiry with the same normalized phone number retains the original UTM attribution, updates the latest UTM attribution, and reuses the existing contact and task.

Generate one `submission_id` per new enquiry and reuse it when retrying a request. The service writes the contact, task, and submission in one transaction so a retry after a lost response can return the same IDs.

## Connect the local n8n test workflow

1. Run the service and n8n on the same computer outside containers. Use **Import from File** to import [lead-intake.n8n.json](lead-intake.n8n.json).
2. Select **Listen for test event** on **Receive demo lead**, copy the **Test URL**, and send `fixture.json` to that URL. Start listening again before the second request.
3. Check the response status and local IDs. Choose a fresh database or set a new `submission_id` in a copy of the fixture to reproduce both response statuses.

[n8n test webhook documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/workflow-development/)

## Solar enquiry form with HubSpot

Use the browser form at `/demo` for HubSpot. It posts to `/demo/lead`, and the intake server forwards its synthetic payload to n8n. The fixture, `POST /leads`, and the preceding test workflow exercise SQLite on its own.

1. Import [hubspot-solar-enquiry.n8n.json](hubspot-solar-enquiry.n8n.json) into local n8n. Select your **HubSpot Service Key** credential on **Upsert contact**, **List contact tasks**, **Read linked tasks**, and **Create follow-up task**.
2. Publish the workflow. The default webhook is `http://127.0.0.1:5678/webhook/leadops-solar-enquiry`. Set `LEADOPS_N8N_WEBHOOK` before starting the intake server if you use another URL.
3. Start the server, open [the solar enquiry form](http://127.0.0.1:8787/demo), and select a city and campaign source. Choose **Send demo enquiry**, then **Resend same enquiry**. Compare the contact and task IDs and check the task body for the campaign's UTM values.

The form uses generated `example.com` addresses and a fictional test number. Set `N8N_LISTEN_ADDRESS=127.0.0.1` when starting n8n for local testing.

The intake service records the submission ID and confirmed CRM IDs in SQLite. It returns the stored IDs on replay. If delivery failed before confirmation, the workflow retries the contact upsert and checks existing tasks for the submission ID before creating a follow-up. The task body contains the campaign attribution.
