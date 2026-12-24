// Explicitly public, owner-reviewed text only. Do not derive a public privacy
// notice from arbitrary server files, credentials, or private account records.
export function publicPrivacyNotice(value:unknown,approved:unknown){
  if(approved!=='true'||typeof value!=='string')return null;
  const text=value.trim().replace(/\\n/g,'\n');
  if(text.length<300||text.length>40000)return null;
  return {text};
}
