import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createIntakeHandler, createIntakeServer } from './server.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));

test('first contact, concurrent replays, conflict, attribution and replay after restart', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'leadops-intake-'));
  const path = join(directory, 'test.sqlite');
  let handler = createIntakeHandler(path);

  context.after(async () => {
    handler?.close();
    await rm(path, { force: true });
    await rmdir(directory);
  });

  async function submit(payload) {
    const request = Readable.from([Buffer.from(JSON.stringify(payload))]);
    request.method = 'POST';
    request.url = '/leads';
    request.headers = { 'content-type': 'application/json' };
    const result = {};
    await handler.handle(request, {
      writeHead(status) { result.status = status; },
      end(body) { result.body = JSON.parse(body); },
    });
    return result;
  }

  assert.equal((await submit({ ...fixture, phone: 'wrong' })).status, 400);

  const responses = await Promise.all(Array.from({ length: 4 }, () => submit(fixture)));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 200, 200, 201]);
  const created = responses.find(({ status }) => status === 201).body;
  assert.equal(created.replayed, false);
  for (const { status, body } of responses) {
    assert.equal(body.contact_id, created.contact_id);
    assert.equal(body.task_id, created.task_id);
    assert.equal(body.replayed, status === 200);
  }

  assert.deepEqual(await submit({ ...fixture, city: 'Тернопіль' }), {
    status: 409,
    body: { error: 'submission_id_conflict' },
  });

  const followUp = await submit({
    ...fixture,
    phone: '+12025550148',
    submission_id: 'demo-solar-002',
    utm: { source: 'google', medium: 'cpc', campaign: 'solar_search_demo' },
  });
  assert.equal(followUp.status, 201);
  assert.equal(followUp.body.contact_id, created.contact_id);
  assert.equal(followUp.body.task_id, created.task_id);

  handler.close();
  handler = createIntakeHandler(path);
  assert.deepEqual(await submit(fixture), {
    status: 200,
    body: { ...created, replayed: true },
  });
  handler.close();
  handler = null;

  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const [contact] = db.prepare('SELECT * FROM contacts').all();
    assert.equal(db.prepare('SELECT count(*) AS total FROM contacts').get().total, 1);
    assert.equal(db.prepare('SELECT count(*) AS total FROM tasks').get().total, 1);
    assert.equal(db.prepare('SELECT count(*) AS total FROM submissions').get().total, 2);
    assert.equal(JSON.parse(contact.first_utm).campaign, 'solar_lviv_demo');
    assert.equal(JSON.parse(contact.latest_utm).campaign, 'solar_search_demo');
  } finally {
    db.close();
  }
});

test('demo form retries after an unconfirmed delivery and stores confirmed CRM IDs', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'leadops-crm-'));
  const path = join(directory, 'test.sqlite');
  const webhook = 'http://127.0.0.1:5678/webhook/leadops-solar-enquiry';
  let handler = createIntakeHandler(path, { webhook });
  context.after(async () => {
    handler.close();
    await rm(path, { force: true });
    await rmdir(directory);
  });

  const lead = { submission_id: 'form-abcdabcdabcdabcdabcdabcd', city: 'Lviv', source: 'meta' };
  const ids = { hubspot_contact_id: '101', hubspot_task_id: '201' };
  const forward = context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, webhook);
    assert.deepEqual(JSON.parse(options.body), lead);
    return forward.mock.callCount() === 0
      ? new Response(null, { status: 502 })
      : Response.json({ ...ids, task_action: 'reused' });
  });

  async function request(method, url, body) {
    const incoming = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    incoming.method = method;
    incoming.url = url;
    incoming.headers = { 'content-type': 'application/json' };
    const reply = {};
    await handler.handle(incoming, {
      writeHead(status) { reply.status = status; },
      end(content) { reply.content = String(content); },
    });
    return reply;
  }

  const page = await request('GET', '/demo');
  assert.equal(page.status, 200);
  assert.match(page.content, /Solar enquiry demo/);
  assert.equal((await request('GET', '/demo.js')).status, 200);
  assert.equal((await request('POST', '/demo/lead', { ...lead, source: 'invalid' })).status, 400);
  assert.equal((await request('POST', '/demo/lead', lead)).status, 502);
  assert.equal((await request('POST', '/demo/lead', { ...lead, city: 'Bucha' })).status, 409);

  const deliveries = await Promise.all(Array.from({ length: 3 }, () => request('POST', '/demo/lead', lead)));
  for (const delivery of deliveries) {
    assert.equal(delivery.status, 200);
    assert.deepEqual(JSON.parse(delivery.content), { ...ids, task_action: 'reused' });
  }
  assert.equal(forward.mock.callCount(), 2);

  handler.close();
  handler = createIntakeHandler(path, { webhook });
  const replay = await request('POST', '/demo/lead', lead);
  assert.equal(replay.status, 200);
  assert.deepEqual(JSON.parse(replay.content), { ...ids, task_action: 'reused' });
  assert.equal(forward.mock.callCount(), 2);
});

test('a delivered v0 enquiry opens for recovery without a recording draft', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'leadops-v0-'));
  const path = join(directory, 'legacy.sqlite');
  context.after(() => rm(directory, { recursive: true, force: true }));
  const id = 'form-' + '9'.repeat(24);
  const legacy = new DatabaseSync(path);
  legacy.exec('CREATE TABLE crm_deliveries (id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, contact_id TEXT, task_id TEXT)');
  legacy.prepare('INSERT INTO crm_deliveries VALUES (?, ?, ?, ?)').run(id, 'old-hash', '801', '802');
  legacy.close();
  const handler = createIntakeHandler(path, { testCall: null });
  try {
    const request = Readable.from([]);
    request.method = 'GET';
    request.url = '/demo/review/draft?submission_id=' + id;
    await handler.handle(request, {
      writeHead(status) { assert.equal(status, 200); },
      end(content) {
        const review = JSON.parse(content);
        assert.equal(review.hubspot_contact_id, '801');
        assert.equal(review.mode, 'simulated');
        assert.equal(review.draft_id, undefined);
        assert.equal(review.whatsapp_history.length, 3);
      },
    });
  } finally {
    handler.close();
  }
});

test('linked review saves only approved findings and syncs idempotently to the linked task', async (context) => {
  async function workflowScripts(file) {
    const workflow = JSON.parse(await readFile(new URL('../lead-qualification/' + file, import.meta.url), 'utf8'));
    const nodeCode = name => workflow.nodes.find(node => node.name === name).parameters.jsCode;
    return {
      parse: new Function('$input', nodeCode('Confirmed demo review')),
      prepare: new Function('$', '$json', nodeCode('Check task and prepare update')),
      verify: new Function('$', '$json', nodeCode('Verify confirmation')),
    };
  }
  const survey = await workflowScripts('hubspot-survey-sync.n8n.json');
  const summary = await workflowScripts('hubspot-approved-summary.n8n.json');
  const whatsapp = await workflowScripts('hubspot-demo-whatsapp.n8n.json');
  const submissionId = 'form-abcdabcdabcdabcdabcdabcd';
  const contact = { id: '101', properties: { email: `leadops-${submissionId}@example.com` } };
  const baseBody = 'Synthetic enquiry.\nSubmission: ' + submissionId + '\nUTM source: meta';
  const task = {
    id: '201',
    properties: { hs_task_subject: `[LeadOps ${submissionId}] First contact`, hs_task_body: baseBody },
    associations: { contacts: { results: [{ id: contact.id }] } },
  };
  const localFetch = globalThis.fetch;
  const testCall = {
    accountSid: 'AC' + '1'.repeat(32),
    authToken: 'test-twilio-token',
    from: '+12025550130',
    manager: '+12025550131',
    lead: '+12025550132',
  };
  const callSid = 'CA' + '2'.repeat(32);
  let callRequests = 0;
  let callResponse = 201;
  const recording = Buffer.alloc(48);
  recording.write('RIFF', 0);
  recording.writeUInt32LE(40, 4);
  recording.write('WAVEfmt ', 8);
  recording.writeUInt32LE(16, 16);
  recording.writeUInt16LE(1, 20);
  recording.writeUInt16LE(2, 22);
  recording.writeUInt32LE(16000, 24);
  recording.writeUInt32LE(64000, 28);
  recording.writeUInt16LE(4, 32);
  recording.writeUInt16LE(16, 34);
  recording.write('data', 36);
  recording.writeUInt32LE(4, 40);
  const dialogue = JSON.parse(await readFile(new URL('../lead-qualification/demo-call.json', import.meta.url), 'utf8'));
  let qualificationRequests = 0;
  let updates = 0;
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/leadops-solar-enquiry')) {
      return Response.json({ hubspot_contact_id: contact.id, hubspot_task_id: task.id, task_action: 'created' });
    }
    if (url.startsWith('https://api.deepgram.com/')) {
      qualificationRequests += 1;
      assert.deepEqual(options.body, recording);
      return Response.json({ results: { utterances: dialogue.utterances } });
    }
    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      qualificationRequests += 1;
      return Response.json({ candidates: [{
        finishReason: 'STOP',
        content: { parts: [{ text: JSON.stringify(dialogue.model_output) }] },
      }] });
    }
    if (url.startsWith('https://api.twilio.com/')) {
      callRequests += 1;
      assert.equal(options.body.get('To'), testCall.manager);
      assert.equal(options.body.get('From'), testCall.from);
      assert.equal(options.body.get('Record'), 'false');
      assert.ok(options.body.get('Twiml').includes('<Number>' + testCall.lead + '</Number>'));
      assert.ok(options.body.get('Twiml').includes('record="do-not-record"'));
      return Response.json(callResponse === 201 ? { sid: callSid } : {}, { status: callResponse });
    }
    const savingSummary = url.endsWith('/leadops-approved-call-summary');
    const savingWhatsApp = url.endsWith('/leadops-demo-whatsapp');
    assert.ok(savingSummary || savingWhatsApp || url.endsWith('/leadops-confirm-survey'));
    assert.equal(options.headers['X-LeadOps-Survey-Token'], 'test-survey-token');
    const body = JSON.parse(options.body);
    assert.equal(body.contact_id, contact.id);
    assert.equal(body.task_id, task.id);
    if (savingSummary) {
      assert.match(body.summary, /Interest:/);
      assert.match(body.summary, /Lead \[\d+\.\d+s/);
      assert.ok(!body.summary.includes('client-supplied text'));
    }
    if (savingWhatsApp) assert.equal(body.summary, demoHistory.join('\n'));
    const workflow = savingWhatsApp ? whatsapp : savingSummary ? summary : survey;
    const { parse, prepare, verify } = workflow;
    const [{ json: review }] = parse({ first: () => ({ json: { body } }) });
    const outputs = { 'Confirmed demo review': review, 'Read demo contact': contact };
    const previous = name => ({ first: () => ({ json: outputs[name] }) });
    const [{ json: change }] = prepare(previous, task);
    outputs['Check task and prepare update'] = change;
    if (change.should_update) {
      task.properties.hs_task_body = change.body;
      updates += 1;
    }
    return Response.json(verify(previous, task)[0].json);
  });
  const directory = await mkdtemp(join(tmpdir(), 'leadops-review-'));
  const database = join(directory, 'test.sqlite');
  const options = {
    surveyToken: 'test-survey-token',
    testCall,
    getQualificationOptions: () => ({ provider: 'gemini', deepgramKey: 'fake-deepgram', geminiKey: 'fake-gemini' }),
  };
  let server;
  let url;
  async function startServer() {
    server = createIntakeServer(database, options);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    url = 'http://127.0.0.1:' + server.address().port;
  }
  const stopServer = () => new Promise(resolve => server.close(resolve));
  await startServer();
  context.after(async () => {
    await stopServer();
    await rm(directory, { recursive: true, force: true });
  });
  const post = (path, body, headers = {}) => localFetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const lead = await post('/demo/lead', { submission_id: submissionId, city: 'Lviv', source: 'meta' });
  assert.equal(lead.status, 200);
  await lead.json();
  const page = await localFetch(url + '/demo/review?submission_id=' + submissionId);
  assert.match(await page.text(), /Confirm & sync/);
  const draft = await localFetch(url + '/demo/review/draft?submission_id=' + submissionId);
  const demoHistory = (await draft.clone().json()).whatsapp_history;
  assert.equal(demoHistory.length, 3);
  assert.equal((await draft.json()).hubspot_contact_id, '101');
  const testCallPath = '/demo/review/test-call';
  assert.equal((await post(testCallPath, { submission_id: submissionId })).status, 400);
  const callBody = { submission_id: submissionId, confirmed: true, to: '+12025550199' };
  assert.equal((await post(testCallPath, callBody, { Origin: 'https://example.com' })).status, 403);
  assert.equal(callRequests, 0);
  const started = await post(testCallPath, callBody);
  assert.deepEqual(await started.json(), { status: 'requested', call_sid: callSid });
  const replayedCall = await post(testCallPath, callBody);
  assert.deepEqual(await replayedCall.json(), { status: 'already_requested', call_sid: callSid });
  assert.equal(callRequests, 1);
  const retryLead = { submission_id: 'form-111111111111111111111111', city: 'Lviv', source: 'meta' };
  const uncertainLead = { ...retryLead, submission_id: 'form-222222222222222222222222' };
  assert.equal((await post('/demo/lead', retryLead)).status, 200);
  callResponse = 403;
  assert.deepEqual(await (await post(testCallPath, { ...retryLead, confirmed: true })).json(),
    { error: 'test_call_rejected' });
  callResponse = 201;
  assert.equal((await post(testCallPath, { ...retryLead, confirmed: true })).status, 200);
  assert.equal((await post('/demo/lead', uncertainLead)).status, 200);
  callResponse = 500;
  assert.equal((await post(testCallPath, { ...uncertainLead, confirmed: true })).status, 502);
  assert.equal((await post(testCallPath, { ...uncertainLead, confirmed: true })).status, 409);
  assert.equal(callRequests, 4);
  const qualify = (body, id = submissionId) => localFetch(url + '/demo/review/qualify?submission_id=' + id, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body,
  });
  const invalidRecording = await qualify(Buffer.from('not a WAV'));
  assert.equal(invalidRecording.status, 400);
  assert.equal(qualificationRequests, 0);
  const qualified = await qualify(recording);
  assert.equal(qualified.status, 200);
  const recordingDraft = await qualified.json();
  assert.equal(recordingDraft.mode, 'live');
  assert.equal(recordingDraft.hubspot_contact_id, contact.id);
  assert.equal(recordingDraft.qualification.interest.evidence.speaker, 'lead');
  assert.equal(qualificationRequests, 2);
  assert.equal(updates, 0);
  const summaryPath = '/demo/review/summary';
  const draftPath = '/demo/review/draft';
  const readReview = async id => (await localFetch(url + draftPath + '?submission_id=' + id)).json();
  const edits = { interest: 'Interested in a rooftop solar quote.', concern: null };
  const checkpoint = { submission_id: submissionId, draft_id: recordingDraft.draft_id, revision: 0, edits };

  await context.test('reopens saved edits and original evidence after restart without provider calls', async () => {
    assert.deepEqual(await (await post(draftPath, checkpoint)).json(), { revision: 1 });
    assert.equal((await post(draftPath, checkpoint)).status, 409);
    assert.equal(updates, 0);
    await stopServer();
    await startServer();
    const restored = await readReview(submissionId);
    assert.equal(restored.mode, 'live');
    assert.equal(restored.draft_id, recordingDraft.draft_id);
    assert.deepEqual(restored.qualification, recordingDraft.qualification);
    assert.equal(restored.recording_sha256, createHash('sha256').update(recording).digest('hex'));
    assert.deepEqual(restored.edits, edits);
    assert.equal(restored.revision, 1);
    assert.deepEqual(restored.whatsapp_history, demoHistory);
    assert.equal(restored.test_call_requested, true);
    assert.equal(qualificationRequests, 2);
    assert.equal(updates, 0);
  });

  await context.test('isolates enquiries and rejects replaced drafts for approval and editing', async () => {
    const otherId = retryLead.submission_id;
    assert.equal((await readReview(otherId)).mode, 'simulated');
    const otherFirst = await (await qualify(recording, otherId)).json();
    assert.equal((await qualify(Buffer.from('invalid'), otherId)).status, 400);
    assert.equal((await readReview(otherId)).draft_id, otherFirst.draft_id);
    const otherCurrent = await (await qualify(recording, otherId)).json();
    assert.notEqual(otherFirst.draft_id, otherCurrent.draft_id);
    for (const id of [otherFirst.draft_id, recordingDraft.draft_id]) {
      const stale = { ...checkpoint, submission_id: otherId, draft_id: id };
      assert.equal((await post(draftPath, stale)).status, 409);
      assert.equal((await post(summaryPath, { ...stale, approved: true })).status, 409);
    }
    assert.equal((await readReview(submissionId)).draft_id, recordingDraft.draft_id);
    assert.equal((await readReview(otherId)).draft_id, otherCurrent.draft_id);
    assert.equal(updates, 0);
  });
  const payload = { submission_id: submissionId, confirmed: true, survey: { date: '2026-12-03', time: '17:30' } };
  const path = '/demo/review/confirm';
  assert.equal((await post(path, { ...payload, confirmed: false })).status, 400);
  assert.equal((await post(path, { ...payload, submission_id: 'form-000000000000000000000000' })).status, 404);
  const first = await post(path, { ...payload, contact_id: '999', task_id: '999' });
  const saved = await first.json();
  assert.equal(saved.status, 'updated');
  assert.match(saved.calendar, /DTSTART:20261203T153000Z\r\nDTEND:20261203T160000Z\r\n/);
  assert.ok(saved.calendar.includes('UID:' + submissionId + '@leadops-demo\r\n'));
  const replay = await (await post(path, payload)).json();
  assert.equal(replay.status, 'already_synced');
  assert.ok(replay.calendar.includes('UID:' + submissionId + '@leadops-demo\r\n'));
  for (const date of ['2026-03-29', '2026-10-25']) {
    const clockChange = await post(path, { ...payload, survey: { date, time: '03:30' } });
    assert.equal(clockChange.status, 400);
    assert.deepEqual(await clockChange.json(), { error: 'ambiguous_survey_time' });
  }
  const conflict = await post(path, { ...payload, survey: { ...payload.survey, time: '18:00' } });
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: 'survey_confirmation_conflict' });
  assert.equal(updates, 1);
  assert.ok(task.properties.hs_task_body.startsWith(baseBody));
  const approval = {
    submission_id: submissionId, draft_id: recordingDraft.draft_id, approved: true,
    revision: 1,
  };
  assert.equal((await post(summaryPath, { ...approval, approved: false })).status, 400);
  assert.equal((await post(summaryPath, { ...approval, revision: 0 })).status, 409);
  assert.equal((await post(summaryPath, { ...approval, draft_id: 'old-draft' })).status, 409);
  assert.equal((await post(summaryPath, { ...approval, edits: { interest: { quote: 'fake' } } })).status, 400);
  assert.equal((await post(summaryPath, { ...approval, edits: { nonexistent: 'fake' } })).status, 400);
  assert.equal(updates, 1);
  const summarySaved = await post(summaryPath, { ...approval, summary: 'client-supplied text' });
  assert.deepEqual(await summarySaved.json(), { status: 'updated' });
  assert.deepEqual(await (await post(summaryPath, approval)).json(), { status: 'already_synced' });
  assert.equal(updates, 2);
  assert.ok(task.properties.hs_task_body.startsWith(baseBody));
  assert.match(task.properties.hs_task_body, /LeadOps AI survey confirmation \(demo\): 2026-12-03 17:30 Europe\/Kyiv/);
  assert.match(task.properties.hs_task_body, /LeadOps AI approved call summary \(demo\)/);
  assert.ok(task.properties.hs_task_body.includes('Interest: Interested in a rooftop solar quote.'));
  assert.ok(task.properties.hs_task_body.includes(recordingDraft.qualification.interest.evidence.quote));
  assert.doesNotMatch(task.properties.hs_task_body, /^Concern:/m);
  task.properties.hs_task_body = task.properties.hs_task_body.replace('Interest:', 'Edited interest:');
  const summaryConflict = await post(summaryPath, approval);
  assert.equal(summaryConflict.status, 409);
  assert.deepEqual(await summaryConflict.json(), { error: 'summary_conflict' });
  assert.equal(updates, 2);
  const whatsappPath = '/demo/review/whatsapp';
  assert.equal((await post(whatsappPath, { submission_id: submissionId })).status, 400);
  const whatsappApproval = { submission_id: submissionId, approved: true };
  const beforeWhatsApp = task.properties.hs_task_body;
  assert.deepEqual(await (await post(whatsappPath, {
    ...whatsappApproval, summary: 'client-supplied text', task_id: '999',
  })).json(), { status: 'updated' });
  assert.deepEqual(await (await post(whatsappPath, whatsappApproval)).json(), { status: 'already_synced' });
  assert.equal(updates, 3);
  assert.ok(task.properties.hs_task_body.startsWith(beforeWhatsApp));
  assert.ok(task.properties.hs_task_body.includes(demoHistory.join('\n')));
  task.properties.hs_task_body = task.properties.hs_task_body.replace(demoHistory[0], 'Changed message');
  const whatsappConflict = await post(whatsappPath, whatsappApproval);
  assert.equal(whatsappConflict.status, 409);
  assert.deepEqual(await whatsappConflict.json(), { error: 'whatsapp_conflict' });
  assert.equal(updates, 3);
});
