// Android's public Digital Asset Links file contains only the application ID
// and public signing certificate fingerprints (never the keystore or key).
export function androidAssetLinks(packageName:unknown, fingerprints:unknown){
  if(typeof packageName!=='string'||! /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName)) return null;
  if(typeof fingerprints!=='string') return null;
  const values=[...new Set(fingerprints.split(',').map(v=>v.trim().toUpperCase()))];
  if(!values.length||values.length>5||!values.every(value=>/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(value))) return null;
  return [{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:packageName,sha256_cert_fingerprints:values}}];
}
