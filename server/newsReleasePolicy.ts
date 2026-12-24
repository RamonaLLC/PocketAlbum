// Network ingestion in a production service identity is opt-in. The operator
// must approve the source host and its publication rights before enabling it.
export function productionNewsEndpointAllowed(value:unknown,env:Pick<NodeJS.ProcessEnv,string>=process.env){
  if(env.NODE_ENV!=='production')return true;
  if(env.POCKETALBUM_ENABLE_NEWS_INGESTION!=='true'||typeof value!=='string')return false;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)return false;
    const approved=(env.POCKETALBUM_APPROVED_NEWS_HOSTS||'').split(',').map(host=>host.trim().toLowerCase()).filter(Boolean);
    const host=url.hostname.toLowerCase();
    if(host==='localhost'||/\.(local|internal|test|invalid|lan|localhost)$/.test(host)||host.endsWith('.home.arpa'))return false;
    return approved.includes(host) && /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(url.hostname);
  }catch{return false;}
}
export const demoArticleIds=[
  'art_saint_gaudens_set',
  'art_morgan_vam_discovery',
  'art_1955_doubled_die',
  'art_ans_ancient_athens',
  'art_carson_city_silver_market',
  'art_grading_standards_cac_pcgs',
  'art_peace_dollar_1921_high_relief',
  'art_national_bank_notes_auction',
] as const;
