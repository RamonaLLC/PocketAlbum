// Run explicitly against the disconnected local preview only.
const base = 'http://127.0.0.1:3000/api';
async function request(path, options) {
  const response = await fetch(base + path, options);
  if (!response.ok) throw new Error(path + ' returned ' + response.status);
  return response.json();
}
const connection = await request('/facebook/connection');
if (connection.status !== 'disconnected') throw new Error('Disconnect Facebook before adding test coins.');
const issues = await request('/issues?series_id=lincoln-cent-wheat');
const issue = issues.find(item => item.issue_name === '1909 VDB');
if (!issue) throw new Error('1909 VDB slot not found.');
const existing = await request('/collection?owner_id=user_devin');
if (existing.some(coin => coin.notes?.startsWith('PocketAlbum test VDB '))) {
  throw new Error('VDB test entries already exist. No coins added.');
}
const sets = [['portrait', 'date', 'vdb'], ['liberty', 'wheat', 'motto']];
for (const [index, details] of sets.entries()) {
  const names = ['obverse', 'reverse', ...details];
  const photos = names.map(name => '/specimens/test-vdb/' + name + '.jpg');
  const coin = await request('/collection/item', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      owner_id: 'user_devin', issue_id: issue.id, condition_type: 'graded', tpg: 'PCGS', grade: 'MS-63',
      certification_number: '0000000' + (index + 1), main_photo: photos[0], photos,
      photo_kinds: ['obverse', 'reverse', 'additional', 'additional', 'additional'],
      notes: 'PocketAlbum test VDB ' + (index + 1) + '. Placeholder certification. Shared Smithsonian reference photos and detail crops, not actual certified specimens.',
    }),
  });
  console.log('Added test coin ' + (index + 1) + ' with ' + coin.photos.length + ' photos.');
}
