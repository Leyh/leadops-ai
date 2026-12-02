import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { qualifyAudio } from './qualify.mjs';

const fixture = JSON.parse(await readFile(new URL('./demo-call.json', import.meta.url), 'utf8'));
const audio = Buffer.from('mock audio');
const keys = { deepgramKey: 'test-deepgram-token', openaiKey: 'test-openai-token' };

function providers(draft, { utterances = fixture.utterances, status = 'completed' } = {}) {
  let requests = 0;
  return async (url, request) => {
    requests += 1;
    if (requests === 1) {
      assert.equal(new URL(url).searchParams.get('multichannel'), 'true');
      assert.equal(new URL(url).searchParams.get('utterances'), 'true');
      assert.equal(request.body, audio);
      return Response.json({ results: { utterances } });
    }
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(request.body);
    const segments = JSON.parse(body.input);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    assert.equal(segments[1].speaker, 'lead');
    assert.equal(segments[1].quote, fixture.utterances[1].transcript);
    return Response.json({
      status,
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(draft) }] }],
    });
  };
}

test('qualification keeps exact transcript evidence and allows unavailable fields', async () => {
  const draft = { ...fixture.model_output, concern: null };
  const fetcher = providers(draft, { utterances: [...fixture.utterances].reverse() });
  const result = await qualifyAudio(audio, { ...keys, fetcher });
  assert.deepEqual(result.survey_availability.evidence, {
    id: 4,
    speaker: 'lead',
    start_seconds: fixture.utterances[3].start,
    end_seconds: fixture.utterances[3].end,
    quote: fixture.utterances[3].transcript,
  });
  assert.equal(result.concern, null);
});

test('qualification rejects manager speech and invented segment IDs', async () => {
  for (const evidence_id of [1, 999]) {
    const fetcher = providers({ ...fixture.model_output, interest: { value: 'Interested', evidence_id } });
    await assert.rejects(qualifyAudio(audio, { ...keys, fetcher }), /no valid lead evidence/);
  }
});

test('qualification reports provider failures and incomplete responses', async () => {
  const unavailable = async () => new Response(null, { status: 429 });
  await assert.rejects(qualifyAudio(audio, { ...keys, fetcher: unavailable }), /Deepgram returned HTTP 429/);
  const incomplete = providers(fixture.model_output, { status: 'incomplete' });
  await assert.rejects(qualifyAudio(audio, { ...keys, fetcher: incomplete }), /did not return a completed qualification/);
});

test('Gemini uses structured output and the same lead evidence validation', async () => {
  let draft = { ...fixture.model_output, concern: null };
  let finishReason = 'STOP';
  const fetcher = async (url, request) => {
    if (new URL(url).hostname === 'api.deepgram.com') {
      return Response.json({ results: { utterances: fixture.utterances } });
    }
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');
    assert.equal(request.headers['x-goog-api-key'], 'test-gemini-token');
    const body = JSON.parse(request.body);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.ok(body.generationConfig.responseJsonSchema.required.includes('next_action'));
    assert.equal(JSON.parse(body.contents[0].parts[0].text)[1].speaker, 'lead');
    return Response.json({
      candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(draft) }] } }],
    });
  };
  const options = { deepgramKey: keys.deepgramKey, geminiKey: 'test-gemini-token', provider: 'gemini', fetcher };
  const result = await qualifyAudio(audio, options);
  assert.equal(result.survey_availability.evidence.quote, fixture.utterances[3].transcript);
  assert.equal(result.survey_availability.evidence.start_seconds, fixture.utterances[3].start);
  assert.equal(result.concern, null);

  draft = { ...draft, interest: { value: 'Interested', evidence_id: 1 } };
  await assert.rejects(qualifyAudio(audio, options), /no valid lead evidence/);
  finishReason = 'MAX_TOKENS';
  await assert.rejects(qualifyAudio(audio, options), /Gemini did not return a completed qualification/);
});

test('staged recording contains the matching speaker in each fixture interval', async () => {
  const wav = await readFile(new URL('./demo-call.wav', import.meta.url));
  const sampleRate = wav.readUInt32LE(24);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  for (const { channel, start, end } of fixture.utterances) {
    const first = Math.round(start * sampleRate);
    const last = Math.round(end * sampleRate);
    assert.ok(44 + last * 4 <= wav.length);
    let voicedSamples = 0;
    let otherSamples = 0;
    for (let offset = 44 + first * 4; offset < 44 + last * 4; offset += 4) {
      if (Math.abs(wav.readInt16LE(offset + channel * 2)) > 160) voicedSamples++;
      if (Math.abs(wav.readInt16LE(offset + (1 - channel) * 2)) > 160) otherSamples++;
    }
    assert.ok(voicedSamples > sampleRate / 4, `Expected speech in the clip at ${start}s`);
    assert.equal(otherSamples, 0, `Unexpected second speaker in the clip at ${start}s`);
  }
});
