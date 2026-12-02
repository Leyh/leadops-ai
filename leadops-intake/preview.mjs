import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createIntakeServer } from './server.mjs';

// Local visual preview. The application handles every browser request normally.
// Its outgoing integrations are replaced only in this process.
const dbPath = fileURLToPath(new URL('./solar-design-preview.sqlite', import.meta.url));
const crm = new DatabaseSync(dbPath);
crm.exec('CREATE TABLE IF NOT EXISTS preview_crm (task TEXT, section TEXT, value TEXT, PRIMARY KEY (task, section))');
const get = crm.prepare('SELECT value FROM preview_crm WHERE task = ? AND section = ?');
const insert = crm.prepare('INSERT INTO preview_crm VALUES (?, ?, ?)');
const fixtures = new URL('../lead-qualification/', import.meta.url);
const dialog = JSON.parse(await readFile(new URL('demo-call.json', fixtures), 'utf8'));
const sample = await readFile(new URL('demo-call.wav', fixtures)).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return makeCueTrack(dialog.utterances);
});

// Each utterance is marked by a short tone in its original stereo channel.
function makeCueTrack(utterances) {
  const rate = 8000;
  const frames = Math.ceil((Math.max(...utterances.map(line => line.end)) + 1) * rate);
  const wave = Buffer.alloc(44 + frames * 4);
  wave.write('RIFF');
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(2, 22);
  wave.writeUInt32LE(rate, 24);
  wave.writeUInt32LE(rate * 4, 28);
  wave.writeUInt16LE(4, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(frames * 4, 40);
  for (const line of utterances) {
    const start = Math.round(line.start * rate);
    const duration = Math.round(rate / 5);
    const frequency = line.channel === 0 ? 440 : 660;
    for (let frame = 0; frame < duration; frame++) {
      const tone = Math.sin(2 * Math.PI * frequency * frame / rate);
      const fade = Math.sin(Math.PI * frame / duration);
      wave.writeInt16LE(Math.round(tone * fade * 4500), 44 + (start + frame) * 4 + line.channel * 2);
    }
  }
  return wave;
}
function append(task, section, value) {
  const previous = get.get(task, section);
  if (previous) return previous.value === value ? 'already_synced' : 'conflict';
  insert.run(task, section, value);
  return 'updated';
}
globalThis.fetch = async (url, init) => {
  const endpoint = new URL(url);
  if (endpoint.hostname === 'api.deepgram.com') {
    if (!Buffer.from(init.body).equals(sample)) return new Response(null, { status: 422 });
    return Response.json({ results: { utterances: dialog.utterances } });
  }
  if (endpoint.hostname === 'generativelanguage.googleapis.com') {
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(dialog.model_output) }] } }] });
  }
  if (endpoint.hostname !== '127.0.0.1') throw new Error('External requests are disabled in the local preview.');
  const body = JSON.parse(init.body);
  switch (endpoint.pathname) {
    case '/webhook/leadops-solar-enquiry': {
      const suffix = BigInt('0x' + body.submission_id.slice(-12)).toString();
      return Response.json({ hubspot_contact_id: '1' + suffix, hubspot_task_id: '2' + suffix, task_action: 'created' });
    }
    case '/webhook/leadops-approved-call-summary':
    case '/webhook/leadops-demo-whatsapp':
      return Response.json({ task_id: body.task_id, summary_id: body.summary_id,
        status: append(body.task_id, endpoint.pathname, body.summary_id) });
    case '/webhook/leadops-confirm-survey': {
      const confirmation = 'LeadOps AI survey confirmation (demo): ' + [body.date, body.time, body.time_zone].join(' ');
      return Response.json({ task_id: body.task_id, confirmation, status: append(body.task_id, endpoint.pathname, confirmation) });
    }
    default: throw new Error('Unknown preview endpoint');
  }
};
const app = createIntakeServer(dbPath, {
  preview: true,
  testCall: null, surveyToken: 'preview',
  loadSampleRecording: async () => sample,
  getQualificationOptions: () => ({ provider: 'gemini', geminiKey: 'preview', deepgramKey: 'preview' }),
});
app.on('close', () => crm.close());
const port = Number(process.env.LEADOPS_PREVIEW_PORT || 8791);
app.listen(port, '127.0.0.1', () => {
  console.log('Design preview with simulated integrations: http://127.0.0.1:' + app.address().port + '/demo');
});
