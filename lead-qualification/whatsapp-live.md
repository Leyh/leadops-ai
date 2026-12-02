# Experimental Meta WhatsApp messages in HubSpot

This optional workflow requires a Meta WhatsApp Business Cloud setup. The verified sandbox route for this demo is [Twilio WhatsApp](twilio-whatsapp.md).

Import [hubspot-live-whatsapp.n8n.json](hubspot-live-whatsapp.n8n.json) into n8n. The workflow receives new inbound text messages through the WhatsApp Trigger and saves each matched message as a note on the HubSpot contact timeline. The sample-history workflow in Manager review is a separate workflow for synthetic messages.

## Configure the workflow

1. Use a Meta app with WhatsApp Business Cloud configured and a public HTTPS callback for n8n. Set the n8n WhatsApp Trigger credential with the Meta App ID and App Secret. Use a separate Meta app for testing if a production app already has a callback. [n8n WhatsApp credentials](https://docs.n8n.io/integrations/builtin/credentials/whatsapp/) · [WhatsApp Trigger](https://docs.n8n.io/integrations/builtin/trigger-nodes/n8n-nodes-base.whatsapptrigger/)
2. In HubSpot, create a single-line **contact** property with internal name `leadops_whatsapp_number`. On a designated test contact, enter the sender's complete international WhatsApp number, including the leading `+`, after confirming that the number belongs to that contact. Leave the property empty on contacts whose messages should stay out of the CRM. Avoid assigning the same number to multiple contacts.
3. Select your HubSpot Service Key credential in every HubSpot HTTP Request node. The key needs access to search contacts, read associated notes, and create contact notes. [HubSpot Notes API](https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/notes/guide)
4. For this pilot, run a single n8n worker with production concurrency set to one on the instance handling these messages. This serializes the separate read and create requests used for duplicate checking. Then publish the workflow and send a short text from the test number. Verify that the matched HubSpot contact has exactly one note with the original text and timestamp.

The workflow skips unmatched or ambiguous sender numbers, non-text messages, and messages whose exact ID is already present on the contact. It checks up to 100 associated notes and stops if HubSpot returns another page or an incomplete response. For higher-volume production use, replace that bounded check with a durable message-ID ledger and monitor failed executions. This workflow processes new inbound events. Historical imports, media, and outgoing replies require separate workflows.
