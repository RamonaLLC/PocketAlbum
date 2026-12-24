import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,utimes,stat,rm} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createDatabaseBackup} from '../scripts/backup-database.mjs';
test('online SQLite backup verifies data and prunes only old generated backups',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'pocketalbum-backup-test-'));
  const source=path.join(root,'primary.sqlite3'),dir=path.join(root,'backups');
  const db=new DatabaseSync(source);db.exec("CREATE TABLE example(id INTEGER PRIMARY KEY, value TEXT); INSERT INTO example VALUES(1,'preserve');"); 
  t.after(async()=>{db.close();await rm(root,{recursive:true,force:true});});
  await mkdir(dir,{mode:0o700});
  const expired=path.join(dir,'pocketalbum-backup-2026-01-01T00-00-00.000Z-deadbeef.sqlite3'),other=path.join(dir,'unrelated.sqlite3');
  for(const file of [expired,other]){await writeFile(file,'fixture');await utimes(file,new Date('2026-01-01'),new Date('2026-01-01'));}
  const result=await createDatabaseBackup({database:source,backupDirectory:dir,retentionDays:30,now:new Date('2026-12-24T00:00:00Z')});
  assert.equal(result.integrity,'ok');assert.equal(result.pruned,1);
  await assert.rejects(stat(expired),e=>e.code==='ENOENT');assert.ok((await stat(other)).isFile());assert.ok((await stat(source)).isFile());
  const restored=new DatabaseSync(result.backup,{readOnly:true});
  assert.equal(restored.prepare('SELECT value FROM example').get().value,'preserve');restored.close();
  await assert.rejects(createDatabaseBackup({database:source,backupDirectory:root}),/primary database/);
});
