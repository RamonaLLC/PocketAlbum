import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {checkProductionConfig} from '../scripts/check-production-config.mjs';
test('production preflight requires managed auth, persistent database and approved release policy/signing metadata',()=>{
  assert.ok(checkProductionConfig({}).length>0);
  const env={NODE_ENV:'production',FIREBASE_PROJECT_ID:'example-project',FIREBASE_WEB_API_KEY:'fake-web-key',FIREBASE_AUTH_DOMAIN:'example-project.firebaseapp.com',FIREBASE_WEB_APP_ID:'fake-app-id',POCKETALBUM_PUBLIC_ORIGIN:'https://staging.example.com',POCKETALBUM_DB_PATH:path.resolve('data/app.sqlite3'),POCKETALBUM_OWNER_FIREBASE_UID:'fake-uid',POCKETALBUM_BIND_HOST:'127.0.0.1'};
  assert.deepEqual(checkProductionConfig(env),[]);
  assert.ok(checkProductionConfig({...env,POCKETALBUM_AUTH_MODE:'local'}).some(e=>e.includes('AUTH_MODE')));
  assert.ok(checkProductionConfig({...env,GOOGLE_APPLICATION_CREDENTIALS:'key.json'}).some(e=>e.includes('managed')));
  assert.ok(checkProductionConfig(env,{release:true}).length>=3);
  assert.deepEqual(checkProductionConfig({...env,POCKETALBUM_PRIVACY_APPROVED:'true',POCKETALBUM_PUBLIC_PRIVACY_NOTICE:'Owner-approved policy text. '.repeat(20),POCKETALBUM_ANDROID_PACKAGE:'com.ramonallc.pocketalbum',POCKETALBUM_ANDROID_SHA256:Array(32).fill('AB').join(':')},{release:true}),[]);
  assert.ok(checkProductionConfig({...env,POCKETALBUM_PUBLIC_ORIGIN:'https://pocketalbum.invalid'}).length>0);
});
