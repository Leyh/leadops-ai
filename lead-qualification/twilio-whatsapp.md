# Inbound WhatsApp messages with Twilio

The demo receives a text message through Twilio Sandbox. ngrok verifies Twilio's request signature. n8n finds one HubSpot contact by the sender's number and saves the message as a note on that contact.

## Set up the integration

1. Open **Try out WhatsApp** in [Twilio Console](https://1console.twilio.com/) and join the sandbox from a test phone using the QR code or join code. Open **Receive a message → Custom** when you are ready to enter the webhook URL.
2. In [ngrok Vaults](https://dashboard.ngrok.com/vaults), create a vault named `leadops` and a secret named `twilio-auth-token`. Store your Twilio Auth Token as the secret value. The traffic policy references the secret by name.
3. In HubSpot, create a **Contact** property named **LeadOps WhatsApp Number**. Set its internal name to `leadops_whatsapp_number` and its type to **Single-line text**. On a single test contact, enter the test sender's number in E.164 format, including `+` and without spaces.
4. Import the [Twilio workflow](hubspot-twilio-whatsapp.n8n.json) into n8n. Select your **HubSpot Service Key** in **Find matching contact**, **List contact notes**, **Read linked notes**, and **Create HubSpot note**.
5. Run local n8n and start the ngrok tunnel from the repository root. The [traffic policy template](ngrok-twilio-whatsapp.yml) is for a tunnel dedicated to this demo. If an existing tunnel serves other webhooks, add the Twilio rules to its policy while preserving the existing routes.

   ```powershell
   ngrok http http://localhost:5678 --traffic-policy-file .\lead-qualification\ngrok-twilio-whatsapp.yml
   ```

6. Publish the workflow. In Twilio, select **HTTP POST** and save `https://<ngrok-host>/webhook/leadops-twilio-whatsapp`. Replace `<ngrok-host>` with the hostname from ngrok's **Forwarding** line.

## Verify delivery

Send a text message from the linked test phone. Check ngrok for a `200` POST response, then open the n8n execution and inspect **Verify note saved**. Confirm that the message appears in a note on the intended HubSpot contact's timeline.

The workflow checks message IDs in existing notes and skips repeats already recorded. Send test messages sequentially. For `ERR_NGROK_2238`, check the vault and secret names. If HubSpot finds zero contacts, check the saved sender number and the internal property name.

This route was verified with an actual sandbox text message. The three fictional messages in Manager review use a separate workflow that saves sample history on the HubSpot task.
