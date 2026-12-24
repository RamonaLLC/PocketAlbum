import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {androidAssetLinks} from '../server/androidLinks.ts';
import {releaseReferenceHolds} from '../src/referenceImageRelease.ts';
import {canDisplaySeriesPhoto,seriesPhotos} from '../src/seriesPhotos.ts';

test('Android links only advertise an explicitly valid package and public signing fingerprint',()=>{
  const fp=Array.from({length:32},(_,i)=>i.toString(16).padStart(2,'0')).join(':');
  assert.equal(androidAssetLinks(undefined,fp),null);
  assert.equal(androidAssetLinks('invalid',fp),null);
  assert.equal(androidAssetLinks('com.ramonallc.pocketalbum','bad'),null);
  const dal=androidAssetLinks('com.ramonallc.pocketalbum',fp+','+fp);
  assert.deepEqual(dal,[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'com.ramonallc.pocketalbum',sha256_cert_fingerprints:[fp.toUpperCase()]}}]);
});

test('Android manifest assets exist with declared PNG dimensions and preview-only images are blocked in release',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
  for(const icon of manifest.icons.filter(i=>i.type==='image/png')){
    const file=new URL('../public'+icon.src,import.meta.url);
    assert.ok(existsSync(file),icon.src);
    const data=readFileSync(file);
    assert.equal(data.readUInt32BE(16),Number(icon.sizes.split('x')[0]));
    assert.equal(data.readUInt32BE(20),Number(icon.sizes.split('x')[1]));
  }
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
  const references=Object.values(seriesPhotos);
  assert.ok(references.some(p=>p.src.startsWith('https://')));
  assert.ok(references.every(p=>(p.src.startsWith('/specimens/series/')&&!releaseReferenceHolds.includes(p.src))===canDisplaySeriesPhoto(p,true)));
  assert.ok(references.every(p=>canDisplaySeriesPhoto(p,false)));
});

test('Privacy page never advertises unapproved or missing policy content',async()=>{
  const {publicPrivacyNotice}=await import('../server/privacyNotice.ts');
  const draft='A verified public policy statement for PocketAlbum. '.repeat(10);
  assert.equal(publicPrivacyNotice(draft,'false'),null);
  assert.equal(publicPrivacyNotice('unfinished','true'),null);
  assert.deepEqual(publicPrivacyNotice(draft,'true'),{text:draft.trim()});
});

test('adult eligibility date boundaries are validated without retaining dates',async()=>{
  const {eligibleBirthDate}=await import('../server/ageEligibility.ts');
  const now=new Date('2026-12-24T12:00:00Z');
  assert.equal(eligibleBirthDate('2008-12-24',now),true);
  assert.equal(eligibleBirthDate('2008-12-25',now),false);
  assert.equal(eligibleBirthDate('2007-02-29',now),null);
  assert.equal(eligibleBirthDate('2027-01-01',now),null);
  assert.equal(eligibleBirthDate('bad',now),null);
});
