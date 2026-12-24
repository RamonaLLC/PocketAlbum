// Static configuration preflight only. It never contacts the network, reads
// Firebase credentials, prints environment values or performs a deployment.
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export function checkProductionConfig(env,{release=false}={}){
  const errors=[];
  const required=['FIREBASE_PROJECT_ID','FIREBASE_WEB_API_KEY','FIREBASE_AUTH_DOMAIN','FIREBASE_WEB_APP_ID','POCKETALBUM_PUBLIC_ORIGIN','POCKETALBUM_DB_PATH','POCKETALBUM_OWNER_FIREBASE_UID'];
  for(const key of required)if(!env[key]||!String(env[key]).trim())errors.push(key+' is required.');
  if(env.NODE_ENV!=='production')errors.push('NODE_ENV must be production.');
  if(env.POCKETALBUM_AUTH_MODE)errors.push('POCKETALBUM_AUTH_MODE must be unset on the production host.');
  if(env.POCKETALBUM_DB_PATH&&!path.isAbsolute(env.POCKETALBUM_DB_PATH))errors.push('POCKETALBUM_DB_PATH must be absolute and on the persistent disk.');
  if(env.POCKETALBUM_OWNER_FIREBASE_UID&&(/\s/.test(env.POCKETALBUM_OWNER_FIREBASE_UID)||env.POCKETALBUM_OWNER_FIREBASE_UID.length>128))errors.push('POCKETALBUM_OWNER_FIREBASE_UID is invalid.');
  if(env.POCKETALBUM_PUBLIC_ORIGIN)try{
    const origin=new URL(env.POCKETALBUM_PUBLIC_ORIGIN);
    if(origin.protocol!=='https:'||origin.origin!==env.POCKETALBUM_PUBLIC_ORIGIN||/\.(invalid|example|test|localhost)$/i.test(origin.hostname)||origin.hostname==='localhost'||origin.port)errors.push('POCKETALBUM_PUBLIC_ORIGIN must be your exact permanent HTTPS origin, without a port, path or trailing slash.');
  }catch{errors.push('POCKETALBUM_PUBLIC_ORIGIN is not a valid URL.');}
  if(env.POCKETALBUM_BIND_HOST!=='127.0.0.1')errors.push('For the supplied reverse-proxy setup set POCKETALBUM_BIND_HOST=127.0.0.1.');
  if(env.GOOGLE_APPLICATION_CREDENTIALS)errors.push('For the Google Cloud VM use an attached managed service account, not GOOGLE_APPLICATION_CREDENTIALS.');
  if(env.POCKETALBUM_ENABLE_NEWS_INGESTION==='true'&&!env.POCKETALBUM_APPROVED_NEWS_HOSTS?.trim())errors.push('Enabled news ingestion requires explicitly approved source hosts.');
  if(release){
    const notice=String(env.POCKETALBUM_PUBLIC_PRIVACY_NOTICE||'');
    if(env.POCKETALBUM_PRIVACY_APPROVED!=='true'||notice.trim().length<300||/\[(?:CONFIRM|APPROVED|INSERT|YOUR)[^\]]*\]/i.test(notice))errors.push('Final public privacy notice must be reviewed, completed and approved.');
    if(!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(env.POCKETALBUM_ANDROID_PACKAGE||''))errors.push('Provide the approved Android package ID.');
    const fingerprints=(env.POCKETALBUM_ANDROID_SHA256||'').split(',').map(x=>x.trim());
    if(!fingerprints.length||fingerprints.length>5||!fingerprints.every(x=>/^(?:[0-9a-f]{2}:){31}[0-9a-f]{2}$/i.test(x)))errors.push('Provide the actual Play app-signing SHA-256 certificate fingerprint.');
  }
  return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const errors=checkProductionConfig(process.env,{release:process.argv.includes('--release')});
  if(errors.length){console.error('PocketAlbum configuration preflight failed:');for(const error of errors)console.error('- '+error);process.exitCode=1;}
  else console.log('PocketAlbum configuration preflight passed. Verify real deployment, IAM, HTTPS, disk, policy and device behavior separately.');
}
