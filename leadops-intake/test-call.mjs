const phone = /^\+[1-9]\d{7,14}$/;

export function testCallConfig(env = process.env) {
  const {
    TWILIO_ACCOUNT_SID: accountSid, TWILIO_AUTH_TOKEN: authToken,
    LEADOPS_TEST_CALL_FROM: from, LEADOPS_TEST_CALL_MANAGER: manager, LEADOPS_TEST_CALL_LEAD: lead,
  } = env;
  if (!/^AC[0-9a-f]{32}$/i.test(accountSid ?? '') || !authToken ||
      ![from, manager, lead].every(number => phone.test(number ?? '')) ||
      new Set([from, manager, lead]).size !== 3) return null;
  return { accountSid, authToken, from, manager, lead };
}

export async function placeTestCall(config) {
  const { accountSid, authToken, from, manager, lead } = config;
  const twiml = '<Response><Say>LeadOps test call. Connecting to the agreed test participant.</Say>' +
    `<Dial callerId="${from}" answerOnBridge="true" timeout="20" timeLimit="120" record="do-not-record">` +
    `<Number>${lead}</Number></Dial></Response>`;
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ From: from, To: manager, Twiml: twiml, Timeout: '20', Record: 'false' }),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if ([400, 401, 403, 404, 429].includes(response.status)) return { rejected: true };
  if (!response.ok) throw new Error('Unconfirmed Twilio response');
  const result = await response.json();
  if (!/^CA[0-9a-f]{32}$/i.test(result.sid ?? '')) throw new Error('No confirmed call ID');
  return { sid: result.sid };
}
