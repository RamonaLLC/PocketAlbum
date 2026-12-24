import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initUsernameUniqueness, usernameKey, availableUsername, nameUsername, usernameFromDisplayName, validUsername} from '../server/usernames.ts';

test('username allocation, normalized uniqueness, and migration preserve existing account IDs', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,created_at TEXT NOT NULL)");
    const legacy = db.prepare("INSERT INTO users(id,username,created_at) VALUES(?,?,?)");
    legacy.run('old','Devin_Jenkins','2020');
    legacy.run('new','devin_jenkins','2021');
    legacy.run('suffix','Devin_Jenkins1','2022');
    legacy.run('unicode','Émile_Dupont','2023');
    initUsernameUniqueness(db);
    const name = id => db.prepare('SELECT username FROM users WHERE id=?').get(id).username;
    assert.equal(name('old'),'Devin_Jenkins');
    assert.equal(name('suffix'),'Devin_Jenkins1');
    assert.equal(name('new'),'devin_jenkins2');
    assert.equal(availableUsername(db,'Devin_Jenkins'),'Devin_Jenkins3');
    assert.equal(availableUsername(db,'e\u0301mile_dupont'),'e\u0301mile_dupont1');
    assert.equal(usernameKey(' Straße '),usernameKey('STRASSE'));
    assert.equal(nameUsername('Devin','Jenkins'),'Devin_Jenkins');
    assert.equal(usernameFromDisplayName('Devin Jenkins'),'Devin_Jenkins');
    assert.equal(usernameFromDisplayName('Devin'),null);
    assert.equal(nameUsername('Dev',''),null);
    assert.ok(validUsername(nameUsername('A'.repeat(100),'B'.repeat(100))));
    assert.throws(()=>db.prepare("INSERT INTO users(id,username,username_key,created_at) VALUES(?,?,?,'2024')").run('collision','DEVIN_JENKINS',usernameKey('DEVIN_JENKINS')), /UNIQUE/);
    assert.throws(()=>legacy.run('no-key','no_key','2025'), /Username key required/);
    assert.throws(()=>db.prepare("UPDATE users SET username=?,username_key=? WHERE id='unicode'").run('DEVIN_JENKINS',usernameKey('DEVIN_JENKINS')), /UNIQUE/);
    initUsernameUniqueness(db);
    assert.equal(name('new'),'devin_jenkins2');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,4);
    assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  } finally {db.close();}
});
