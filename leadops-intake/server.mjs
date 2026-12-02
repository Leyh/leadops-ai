import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { placeTestCall, testCallConfig } from './test-call.mjs';
import {
  demoQualification, isStereoWav, maxRecordingBytes, qualificationOptions, qualifyAudio,
} from '../lead-qualification/qualify.mjs';

const utmFields = ['source', 'medium', 'campaign', 'term', 'content'];
const maxBodySize = 8192;

class RequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function validateLead(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestError(400, 'invalid_body');
  }

  function field(value, name, maxLength, optional = false) {
    if (optional && value === undefined) return null;
    const clean = typeof value === 'string' ? value.trim() : '';
    if (!clean || clean.length > maxLength) {
      throw new RequestError(400, 'invalid_' + name);
    }
    return clean;
  }

  const submissionId = field(body.submission_id, 'submission_id', 80);
  if (!/^[a-zA-Z0-9_-]+$/.test(submissionId)) {
    throw new RequestError(400, 'invalid_submission_id');
  }

  let phone = field(body.phone, 'phone', 40).replace(/[\s().-]/g, '');
  if (/^0\d{9}$/.test(phone)) phone = '+38' + phone;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new RequestError(400, 'invalid_phone');
  }

  const utmInput = body.utm === undefined ? {} : body.utm;
  if (utmInput === null || typeof utmInput !== 'object' || Array.isArray(utmInput)) {
    throw new RequestError(400, 'invalid_utm');
  }
  const utm = {};
  for (const key of utmFields) {
    utm[key] = field(utmInput[key], 'utm_' + key, 150, true);
  }
  return {
    submissionId,
    name: field(body.name, 'name', 120),
    phone,
    city: field(body.city, 'city', 120),
    utm,
  };
}

function createStore(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY,
      phone TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      first_utm TEXT NOT NULL,
      latest_utm TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY,
      contact_id INTEGER NOT NULL UNIQUE REFERENCES contacts(id),
      kind TEXT NOT NULL CHECK (kind = 'first_contact')
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      payload_hash TEXT NOT NULL,
      contact_id INTEGER NOT NULL REFERENCES contacts(id),
      task_id INTEGER NOT NULL REFERENCES tasks(id)
    );
    CREATE TABLE IF NOT EXISTS crm_deliveries (
      id TEXT PRIMARY KEY,
      payload_hash TEXT NOT NULL,
      contact_id TEXT,
      task_id TEXT
    );
    CREATE TABLE IF NOT EXISTS demo_calls (
      submission_id TEXT PRIMARY KEY REFERENCES crm_deliveries(id),
      call_sid TEXT
    );
    CREATE TABLE IF NOT EXISTS recording_drafts (
      submission_id TEXT PRIMARY KEY REFERENCES crm_deliveries(id),
      draft_id TEXT NOT NULL,
      recording_sha256 TEXT NOT NULL,
      qualification TEXT NOT NULL,
      edits TEXT NOT NULL DEFAULT '{}',
      revision INTEGER NOT NULL DEFAULT 0
    );
  `);

  const getSubmission = db.prepare('SELECT * FROM submissions WHERE id = ?');
  const upsertContact = db.prepare(`
    INSERT INTO contacts (phone, name, city, first_utm, latest_utm)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(phone) DO UPDATE SET
      name = excluded.name, city = excluded.city, latest_utm = excluded.latest_utm
    RETURNING id
  `);
  const addTask = db.prepare(`
    INSERT INTO tasks (contact_id, kind) VALUES (?, 'first_contact')
    ON CONFLICT(contact_id) DO NOTHING
  `);
  const getTask = db.prepare('SELECT id FROM tasks WHERE contact_id = ?');
  const addSubmission = db.prepare('INSERT INTO submissions VALUES (?, ?, ?, ?)');
  const reserveDelivery = db.prepare('INSERT OR IGNORE INTO crm_deliveries (id, payload_hash) VALUES (?, ?)');
  const getDelivery = db.prepare('SELECT * FROM crm_deliveries WHERE id = ?');
  const completeDelivery = db.prepare('UPDATE crm_deliveries SET contact_id = ?, task_id = ? WHERE id = ?');
  const reserveCall = db.prepare('INSERT OR IGNORE INTO demo_calls (submission_id) VALUES (?)');
  const getCall = db.prepare('SELECT call_sid FROM demo_calls WHERE submission_id = ?');
  const confirmCall = db.prepare('UPDATE demo_calls SET call_sid = ? WHERE submission_id = ?');
  const releaseCall = db.prepare('DELETE FROM demo_calls WHERE submission_id = ? AND call_sid IS NULL');
  const getDraft = db.prepare('SELECT * FROM recording_drafts WHERE submission_id = ?');
  const replaceDraft = db.prepare(`
    INSERT INTO recording_drafts (submission_id, draft_id, recording_sha256, qualification)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(submission_id) DO UPDATE SET
      draft_id = excluded.draft_id, recording_sha256 = excluded.recording_sha256,
      qualification = excluded.qualification, edits = '{}', revision = 0
  `);
  const updateEdits = db.prepare(`
    UPDATE recording_drafts SET edits = ?, revision = revision + 1
    WHERE submission_id = ? AND draft_id = ? AND revision = ?
  `);

  function accept(lead) {
    const hash = createHash('sha256').update(JSON.stringify(lead)).digest('hex');
    db.exec('BEGIN IMMEDIATE');
    try {
      let submission = getSubmission.get(lead.submissionId);
      const replayed = Boolean(submission);
      if (submission && submission.payload_hash !== hash) {
        throw new RequestError(409, 'submission_id_conflict');
      }
      if (!submission) {
        const utm = JSON.stringify(lead.utm);
        const contact = upsertContact.get(lead.phone, lead.name, lead.city, utm, utm);
        addTask.run(contact.id);
        const task = getTask.get(contact.id);
        addSubmission.run(lead.submissionId, hash, contact.id, task.id);
        submission = { contact_id: contact.id, task_id: task.id };
      }
      db.exec('COMMIT');
      return {
        mode: 'local_demo',
        submission_id: lead.submissionId,
        contact_id: submission.contact_id,
        task_id: submission.task_id,
        replayed,
      };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return {
    accept, reserveDelivery, getDelivery, completeDelivery, reserveCall, getCall, confirmCall, releaseCall,
    getDraft, replaceDraft, updateEdits,
    close: () => db.close(),
  };
}

async function readBody(request, limit) {
  if (Number(request.headers['content-length']) > limit) {
    throw new RequestError(413, 'request_too_large');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      throw new RequestError(413, 'request_too_large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function readJSON(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'expected_json');
  }
  const data = await readBody(request, maxBodySize);
  try {
    return JSON.parse(data.toString('utf8'));
  } catch {
    throw new RequestError(400, 'invalid_json');
  }
}

const demoAssets = new Map([
  ['/demo', ['demo.html', 'text/html']],
  ['/demo.js', ['demo.js', 'text/javascript']],
  ['/ui/workspace.css', ['../ui/workspace.css', 'text/css']],
  ['/ui/theme.js', ['../ui/theme.js', 'text/javascript']],
  ['/ui/locale.js', ['../ui/locale.js', 'text/javascript']],
  ['/ui/solar-roof.webp', ['../ui/solar-roof.webp', 'image/webp']],
  ['/ui/n8n.svg', ['../ui/n8n.svg', 'image/svg+xml']],
  ['/ui/hubspot.svg', ['../ui/hubspot.svg', 'image/svg+xml']],
  ['/demo/workflows/solar-enquiry.json', ['hubspot-solar-enquiry.n8n.json', 'application/json']],
  ['/demo/workflows/twilio-whatsapp.json', ['../lead-qualification/hubspot-twilio-whatsapp.n8n.json', 'application/json']],
  ['/demo/workflows/live-whatsapp.json', ['../lead-qualification/hubspot-live-whatsapp.n8n.json', 'application/json']],
  ['/demo/review', ['../lead-qualification/review.html', 'text/html']],
]);
const demoSources = new Set([
  'meta', 'google', 'tiktok', 'youtube', 'organic_search', 'organic_social', 'referral', 'email', 'direct',
]);
const demoCities = [
  'Lviv', 'Kyiv', 'Bucha', 'Bila Tserkva', 'Cherkasy', 'Chernihiv', 'Chernivtsi',
  'Dnipro', 'Ivano-Frankivsk', 'Kharkiv', 'Khmelnytskyi', 'Kropyvnytskyi', 'Lutsk', 'Mykolaiv',
  'Odesa', 'Poltava', 'Rivne', 'Sumy', 'Ternopil', 'Uzhhorod', 'Vinnytsia',
  'Zaporizhzhia', 'Zhytomyr',
];
const surveyTimeZone = 'Europe/Kyiv';
const surveyClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: surveyTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function buildSurveyCalendar(date, time, submissionId) {
  const requestedTime = date + 'T' + time;
  const asUtc = Date.parse(requestedTime + ':00Z');
  const day = 86_400_000;
  function kyivTime(instant) {
    const parts = Object.fromEntries(surveyClock.formatToParts(instant).map(({ type, value }) => [type, value]));
    return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  }
  // Sample both sides of a potential clock change, then match the requested wall time exactly.
  const candidates = new Set([asUtc - day, asUtc + day].map(instant => {
    const offset = Date.parse(kyivTime(instant) + ':00Z') - instant;
    return asUtc - offset;
  }).filter(instant => Number.isFinite(instant) && kyivTime(instant) === requestedTime));
  if (candidates.size !== 1) throw new RequestError(400, 'ambiguous_survey_time');
  const [start] = candidates;
  const stamp = instant => new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LeadOps AI//Survey Demo//EN',
    'BEGIN:VEVENT', 'UID:' + submissionId + '@leadops-demo',
    'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(start),
    'DTEND:' + stamp(start + 30 * 60_000), 'SUMMARY:Roof survey (LeadOps demo)',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
const qualificationLabels = {
  interest: 'Interest',
  property: 'Property',
  survey_availability: 'Survey availability',
  concern: 'Concern',
  next_action: 'Suggested next action',
};

function formatApprovedSummary(qualification) {
  const plainLine = text => text.replace(/\s+/g, ' ').replace(/[&<>]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
  })[char]);
  return Object.entries(qualificationLabels).flatMap(([field, label]) => {
    const finding = qualification[field];
    if (!finding) return [];
    const { evidence } = finding;
    return [`${label}: ${plainLine(finding.value)}`,
      `Lead [${evidence.start_seconds.toFixed(1)}s–${evidence.end_seconds.toFixed(1)}s]: “${plainLine(evidence.quote)}”`];
  }).join('\n');
}

const demoWhatsAppHistory = [
  '09:10 Lead: Hi, could you send me more information about solar panels for a house?',
  '09:13 Manager: Of course. Would you be interested in a roof survey?',
  '09:15 Lead: Yes. Please explain whether there is a survey fee before we choose a time.',
];

export function createIntakeHandler(filename, {
  webhook = 'http://127.0.0.1:5678/webhook/leadops-solar-enquiry',
  surveyWebhook = 'http://127.0.0.1:5678/webhook/leadops-confirm-survey',
  summaryWebhook = 'http://127.0.0.1:5678/webhook/leadops-approved-call-summary',
  whatsappWebhook = 'http://127.0.0.1:5678/webhook/leadops-demo-whatsapp',
  surveyToken,
  getQualificationOptions = qualificationOptions,
  preview = false,
  loadSampleRecording = () => readFile(new URL('../lead-qualification/demo-call.wav', import.meta.url)),
  testCall = testCallConfig(),
} = {}) {
  const store = createStore(filename);
  const pendingDeliveries = new Map();
  const pendingTaskUpdates = new Set();
  let qualifyingSubmissionId = null;

  function deliveredLead(id) {
    if (typeof id !== 'string' || !/^form-[a-f0-9]{24}$/.test(id)) {
      throw new RequestError(400, 'invalid_submission_id');
    }
    const delivery = store.getDelivery.get(id);
    if (!delivery?.contact_id || !delivery.task_id) {
      throw new RequestError(404, 'demo_lead_not_delivered');
    }
    return delivery;
  }

  async function startTestCall(request, body) {
    const { host, origin } = request.headers;
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(host ?? '') ||
        (origin && origin !== 'http://' + host)) throw new RequestError(403, 'test_call_local_only');
    const delivery = deliveredLead(body?.submission_id);
    if (body.confirmed !== true) throw new RequestError(400, 'test_call_confirmation_required');
    if (!testCall) throw new RequestError(503, 'test_call_not_configured');

    if (!store.reserveCall.run(delivery.id).changes) {
      const existing = store.getCall.get(delivery.id);
      if (!existing?.call_sid) throw new RequestError(409, 'test_call_unconfirmed');
      return { status: 'already_requested', call_sid: existing.call_sid };
    }
    let result;
    try {
      result = await placeTestCall(testCall);
    } catch {
      throw new RequestError(502, 'test_call_unconfirmed');
    }
    if (result.rejected) {
      store.releaseCall.run(delivery.id);
      throw new RequestError(502, 'test_call_rejected');
    }
    store.confirmCall.run(result.sid, delivery.id);
    return { status: 'requested', call_sid: result.sid };
  }

  async function qualifyRecording(request, delivery) {
    if (request.headers['content-type'] !== 'audio/wav') throw new RequestError(415, 'expected_wav');
    if (qualifyingSubmissionId) throw new RequestError(409, 'qualification_in_progress');
    if (pendingTaskUpdates.has(delivery.id)) throw new RequestError(409, 'survey_sync_in_progress');
    let options;
    try {
      options = getQualificationOptions();
    } catch {
      throw new RequestError(503, 'qualification_not_configured');
    }

    qualifyingSubmissionId = delivery.id;
    try {
      const recording = await readBody(request, maxRecordingBytes);
      if (!isStereoWav(recording)) throw new RequestError(400, 'invalid_stereo_wav');
      let qualification;
      try {
        qualification = await qualifyAudio(recording, options);
      } catch (error) {
        // Provider errors contain service names and HTTP status, but no request data.
        console.error('Call qualification failed:', error.message);
        throw new RequestError(502, 'qualification_failed');
      }
      const fingerprint = createHash('sha256').update(recording).digest('hex');
      store.replaceDraft.run(delivery.id, randomUUID(), fingerprint, JSON.stringify(qualification));
      return recordingDraft(delivery);
    } finally {
      qualifyingSubmissionId = null;
    }
  }

  function recordingDraft(delivery) {
    const row = store.getDraft.get(delivery.id);
    if (!row) return null;
    return {
      mode: 'live',
      draft_id: row.draft_id,
      hubspot_contact_id: delivery.contact_id,
      review_status: 'pending_manager_review',
      recording_sha256: row.recording_sha256,
      qualification: JSON.parse(row.qualification),
      edits: JSON.parse(row.edits),
      revision: row.revision,
    };
  }

  function currentDraft(delivery, body) {
    const draft = recordingDraft(delivery);
    if (!draft || draft.draft_id !== body.draft_id) throw new RequestError(409, 'recording_draft_unavailable');
    return draft;
  }

  function applyEdits(draft, edits) {
    if (!edits || typeof edits !== 'object' || Array.isArray(edits)) throw new RequestError(400, 'invalid_summary_edit');
    const qualification = { ...draft.qualification };
    for (const [field, value] of Object.entries(edits)) {
      if (!Object.hasOwn(qualificationLabels, field) || !qualification[field] ||
          (value !== null && (typeof value !== 'string' || !value.trim() || value.length > 500))) {
        throw new RequestError(400, 'invalid_summary_edit');
      }
      qualification[field] = value === null ? null : { ...qualification[field], value: value.trim() };
    }
    return qualification;
  }

  function saveDraftEdits(body) {
    const delivery = deliveredLead(body?.submission_id);
    const draft = currentDraft(delivery, body);
    if (body.revision !== draft.revision) throw new RequestError(409, 'draft_edits_changed');
    applyEdits(draft, body.edits);
    const result = store.updateEdits.run(JSON.stringify(body.edits), delivery.id, draft.draft_id, draft.revision);
    if (!result.changes) throw new RequestError(409, 'draft_edits_changed');
    return { revision: draft.revision + 1 };
  }

  async function saveCallSummary(body) {
    const delivery = deliveredLead(body?.submission_id);
    if (body.approved !== true) throw new RequestError(400, 'summary_approval_required');
    const draft = currentDraft(delivery, body);
    if (body.revision !== undefined && body.revision !== draft.revision) {
      throw new RequestError(409, 'draft_edits_changed');
    }
    if (qualifyingSubmissionId === delivery.id) throw new RequestError(409, 'qualification_in_progress');
    const edits = body.edits === undefined ? draft.edits : body.edits;
    const summary = formatApprovedSummary(applyEdits(draft, edits));
    if (!summary || summary.length > 6000) throw new RequestError(422, 'summary_not_publishable');
    return appendDemoTaskBlock(delivery, summaryWebhook, summary, 'summary');
  }

  async function saveWhatsAppHistory(body) {
    const delivery = deliveredLead(body?.submission_id);
    if (body.approved !== true) throw new RequestError(400, 'whatsapp_approval_required');
    return appendDemoTaskBlock(delivery, whatsappWebhook, demoWhatsAppHistory.join('\n'), 'whatsapp');
  }

  async function appendDemoTaskBlock(delivery, targetWebhook, summary, kind) {
    if (!surveyToken) throw new RequestError(503, kind + '_sync_not_configured');
    if (pendingTaskUpdates.has(delivery.id)) throw new RequestError(409, 'survey_sync_in_progress');

    pendingTaskUpdates.add(delivery.id);
    try {
      const summaryId = createHash('sha256').update(summary).digest('hex');
      const upstream = await fetch(targetWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-LeadOps-Survey-Token': surveyToken },
        body: JSON.stringify({
          submission_id: delivery.id,
          contact_id: delivery.contact_id,
          task_id: delivery.task_id,
          summary_id: summaryId,
          summary,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(65000),
      });
      if (upstream.status === 404) throw new RequestError(503, kind + '_sync_not_configured');
      if (!upstream.ok) throw new Error('n8n did not confirm the task update');
      const result = await upstream.json();
      if (result.task_id !== delivery.task_id || result.summary_id !== summaryId) {
        throw new Error('Unexpected summary sync result');
      }
      if (result.status === 'conflict') throw new RequestError(409, kind + '_conflict');
      if (!['updated', 'already_synced'].includes(result.status)) throw new Error('Unexpected summary status');
      return { status: result.status };
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(502, kind + '_sync_unconfirmed');
    } finally {
      pendingTaskUpdates.delete(delivery.id);
    }
  }

  async function confirmSurvey(body) {
    const delivery = deliveredLead(body?.submission_id);
    const { date, time } = body.survey ?? {};
    if (body.confirmed !== true || typeof date !== 'string' || typeof time !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new RequestError(400, 'invalid_survey_confirmation');
    }
    const day = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
      throw new RequestError(400, 'invalid_survey_confirmation');
    }
    const calendar = buildSurveyCalendar(date, time, delivery.id);
    if (!surveyToken) throw new RequestError(503, 'survey_sync_not_configured');
    if (pendingTaskUpdates.has(delivery.id)) throw new RequestError(409, 'survey_sync_in_progress');
    pendingTaskUpdates.add(delivery.id);
    try {
      const upstream = await fetch(surveyWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-LeadOps-Survey-Token': surveyToken },
        body: JSON.stringify({
          submission_id: delivery.id,
          contact_id: delivery.contact_id,
          task_id: delivery.task_id,
          date,
          time,
          time_zone: surveyTimeZone,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(65000),
      });
      if (!upstream.ok) throw new Error('n8n did not confirm the update');
      const result = await upstream.json();
      const expected = 'LeadOps AI survey confirmation (demo): ' + date + ' ' + time + ' ' + surveyTimeZone;
      if (result.status === 'conflict' && result.task_id === delivery.task_id) {
        throw new RequestError(409, 'survey_confirmation_conflict');
      }
      if (!['updated', 'already_synced'].includes(result.status) ||
          result.task_id !== delivery.task_id || result.confirmation !== expected) {
        throw new Error('Unexpected survey sync result');
      }
      return { status: result.status, confirmation: result.confirmation, calendar };
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(502, 'survey_sync_unconfirmed');
    } finally {
      pendingTaskUpdates.delete(delivery.id);
    }
  }

  async function deliverDemoLead(body) {
    const id = body?.submission_id;
    const city = body?.city;
    const source = body?.source;
    if (typeof id !== 'string' || !/^form-[a-f0-9]{24}$/.test(id) ||
        !demoCities.includes(city) || !demoSources.has(source)) {
      throw new RequestError(400, 'invalid_demo_enquiry');
    }
    const lead = { submission_id: id, city, source };
    const hash = createHash('sha256').update(JSON.stringify(lead)).digest('hex');
    store.reserveDelivery.run(id, hash);
    const delivery = store.getDelivery.get(id);
    if (delivery.payload_hash !== hash) throw new RequestError(409, 'submission_id_conflict');

    if (delivery.task_id) {
      return { hubspot_contact_id: delivery.contact_id, hubspot_task_id: delivery.task_id, task_action: 'reused' };
    }
    const pending = pendingDeliveries.get(id);
    if (pending) return { ...await pending, task_action: 'reused' };

    const request = (async () => {
      let result;
      try {
        const response = await fetch(webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(lead),
          redirect: 'error',
          signal: AbortSignal.timeout(65000),
        });
        if (!response.ok) throw new Error('Webhook request failed');
        result = await response.json();
        if (typeof result.hubspot_contact_id !== 'string' || !/^\d+$/.test(result.hubspot_contact_id) ||
            typeof result.hubspot_task_id !== 'string' || !/^\d+$/.test(result.hubspot_task_id) ||
            !['created', 'reused'].includes(result.task_action)) {
          throw new Error('Webhook did not confirm HubSpot IDs');
        }
      } catch {
        throw new RequestError(502, 'crm_delivery_unconfirmed');
      }
      const { hubspot_contact_id, hubspot_task_id, task_action } = result;
      store.completeDelivery.run(hubspot_contact_id, hubspot_task_id, id);
      return { hubspot_contact_id, hubspot_task_id, task_action };
    })();
    pendingDeliveries.set(id, request);
    try {
      return await request;
    } finally {
      pendingDeliveries.delete(id);
    }
  }

  async function handle(request, response) {
    function reply(status, body) {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify(body));
    }

    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      if (request.method === 'GET' && url.pathname === '/demo/review/sample.wav') {
        const sample = await loadSampleRecording().catch(error => {
          if (error.code === 'ENOENT') throw new RequestError(404, 'demo_recording_missing');
          throw error;
        });
        if (!isStereoWav(sample)) throw new RequestError(422, 'invalid_demo_recording');
        response.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
        return response.end(sample);
      }
      const demoAsset = request.method === 'GET' && demoAssets.get(url.pathname);
      if (demoAsset) {
        const [filename, mime] = demoAsset;
        const content = await readFile(new URL(filename, import.meta.url));
        const contentType = mime.startsWith('text/') ? mime + '; charset=utf-8' : mime;
        response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
        return response.end(content);
      }
      if (request.url === '/demo/lead') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        return reply(200, await deliverDemoLead(await readJSON(request)));
      }
      if (request.method === 'GET' && url.pathname === '/demo/review/draft') {
        const delivery = deliveredLead(url.searchParams.get('submission_id'));
        let qualificationAvailable = false;
        try {
          qualificationAvailable = Boolean(getQualificationOptions());
        } catch {
          // A saved review remains readable without provider credentials.
        }
        const sample = qualificationAvailable ? await loadSampleRecording().catch(() => null) : null;
        return reply(200, {
          ...(recordingDraft(delivery) ?? {
            mode: 'simulated', hubspot_contact_id: delivery.contact_id,
            review_status: 'pending_manager_review', qualification: await demoQualification(),
          }),
          qualification_available: qualificationAvailable,
          demo_recording_available: Boolean(sample && isStereoWav(sample)),
          crm_sync_available: Boolean(surveyToken),
          test_call_available: Boolean(testCall),
          test_call_requested: Boolean(store.getCall.get(delivery.id)),
          whatsapp_history: demoWhatsAppHistory,
        });
      }
      if (request.method === 'POST' && url.pathname === '/demo/review/draft') {
        return reply(200, saveDraftEdits(await readJSON(request)));
      }
      if (url.pathname === '/demo/review/test-call') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        return reply(200, await startTestCall(request, await readJSON(request)));
      }
      if (url.pathname === '/demo/review/qualify') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        const delivery = deliveredLead(url.searchParams.get('submission_id'));
        return reply(200, await qualifyRecording(request, delivery));
      }
      if (url.pathname === '/demo/review/confirm') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        return reply(200, await confirmSurvey(await readJSON(request)));
      }
      if (url.pathname === '/demo/review/summary') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        return reply(200, await saveCallSummary(await readJSON(request)));
      }
      if (url.pathname === '/demo/review/whatsapp') {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST');
          return reply(405, { error: 'method_not_allowed' });
        }
        return reply(200, await saveWhatsAppHistory(await readJSON(request)));
      }
      if (request.method === 'GET' && url.pathname === '/demo/mode') {
        return reply(200, { mode: preview ? 'preview' : 'integrated' });
      }
      if (request.method === 'GET' && request.url === '/health') {
        return reply(200, { status: 'ok', mode: 'local_demo' });
      }
      if (request.url !== '/leads') {
        return reply(404, { error: 'not_found' });
      }
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'POST');
        return reply(405, { error: 'method_not_allowed' });
      }
      const lead = validateLead(await readJSON(request));
      const result = store.accept(lead);
      return reply(result.replayed ? 200 : 201, result);
    } catch (error) {
      request.resume();
      if (error instanceof RequestError) {
        return reply(error.status, { error: error.message });
      }
      console.error('Local lead intake failed. Check database access.');
      return reply(500, { error: 'storage_error' });
    }
  }
  return { handle, close: store.close };
}

export function createIntakeServer(filename, options) {
  const handler = createIntakeHandler(filename, options);
  const server = createServer(handler.handle);
  server.once('close', handler.close);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.LEADOPS_PORT || 8787);
  const server = createIntakeServer(process.env.LEADOPS_DB || 'leadops-demo.sqlite', {
    webhook: process.env.LEADOPS_N8N_WEBHOOK || undefined,
    surveyWebhook: process.env.LEADOPS_SURVEY_WEBHOOK || undefined,
    summaryWebhook: process.env.LEADOPS_SUMMARY_WEBHOOK || undefined,
    whatsappWebhook: process.env.LEADOPS_WHATSAPP_WEBHOOK || undefined,
    surveyToken: process.env.LEADOPS_SURVEY_TOKEN,
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('LeadOps intake (local demo): http://127.0.0.1:' + server.address().port);
  });
}
