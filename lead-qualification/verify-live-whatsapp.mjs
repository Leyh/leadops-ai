import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const workflow = JSON.parse(await readFile(new URL('./hubspot-live-whatsapp.n8n.json', import.meta.url), 'utf8'));
function run(name, items, previous = {}) {
  const source = workflow.nodes.find(node => node.name === name).parameters.jsCode;
  return new Function('$input', '$', source)(
    { first: () => ({ json: items[0] }), all: () => items.map(json => ({ json })) },
    node => ({ item: { json: previous[node] } }),
  );
}

test('live WhatsApp verifies inbound text, contact identity, and prior note IDs', () => {
  const incoming = { type: 'text', id: 'wamid.example1', from: '12025550149', timestamp: '1796083200', text: { body: '<sample>\nSecond line' } };
  const [normalized] = run('Validate text messages', [
    { field: 'messages', messaging_product: 'whatsapp', messages: [incoming, incoming, { ...incoming, type: 'image' }] },
    { field: 'messages', messaging_product: 'whatsapp', statuses: [{ status: 'read' }] },
  ]);
  const message = normalized.json;
  assert.equal(message.sender, '+12025550149');
  assert.equal(message.message_id, incoming.id);
  const contact = { id: '12', properties: { leadops_whatsapp_number: message.sender } };
  const check = lookup => run('Check contact match', [lookup], { 'Process one message': message })[0].json;
  assert.equal(check({ total: 0, results: [] }).matched, false);
  assert.equal(check({ total: 2, results: [contact, { ...contact, id: '30' }] }).matched, false);
  assert.equal(check({ total: 1, results: [{ ...contact, properties: { leadops_whatsapp_number: '+12025550150' } }] }).matched, false);
  const matched = check({ total: 1, results: [contact] });
  assert.equal(matched.contact_id, '12');
  assert.throws(() => run('Check associated note IDs', [{ results: [], paging: { next: { after: '100' } } }]), /verify all/);

  const prepare = (response, ids) => run('Prepare note', [response], {
    'Check contact match': matched, 'Check associated note IDs': { note_ids: ids },
  })[0].json;
  const first = prepare({}, []);
  assert.equal(first.should_create, true);
  assert.equal(first.payload.associations[0].to.id, '12');
  assert.match(first.payload.properties.hs_note_body, /&lt;sample&gt;<br>Second line/);
  assert.equal(prepare({ results: [{ id: '42', properties: first.payload.properties }] }, ['42']).should_create, false);
  assert.throws(() => prepare({ results: [] }, ['42']), /verify existing/);
});
