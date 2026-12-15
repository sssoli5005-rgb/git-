const CACHE_KEY = "archaeology-news-v2";
const FEEDS = [
  "https://english.ahram.org.eg/Feeds/NewsRSS.aspx",
  "https://news.google.com/rss/search?q=Egypt+archaeological+discovery+OR+new+tomb+OR+mummy+OR+artifact&hl=en-US&gl=US&ceid=US:en",
];
const TERMS = ["discovery","archaeological","tomb","mummy","artifact","excavation","temple","pharaoh"];
const LANGUAGES = ["ar","en","es","fr","de","it","zh","ja","ko","ru"];
const decode = (value: string) => String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
type Env = { SCANNER_CACHE?: { get(key:string,type:"json"):Promise<any>; put(key:string,value:string,options?:{expirationTtl:number}):Promise<void> }; SCANNER_GEMINI_API_KEY?:string; ATHARA_NEWS_MODEL?:string };
async function fetchWithTimeout(url:string) {
  const response = await fetch(url,{headers:{accept:"application/rss+xml, application/xml, text/xml, text/html","user-agent":"ATHARA-News/1.0"},signal:AbortSignal.timeout(10_000),redirect:"follow"});
  if(!response.ok) throw new Error("HTTP "+response.status+" "+url);
  return {response,text:await response.text()};
}
async function imageFor(item:string,url:string) {
  let image = item.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i)?.[1] || "";
  if(image.startsWith("//")) image="https:"+image;
  if(!image) {
    try {
      const {response,text}=await fetchWithTimeout(url);
      const meta=text.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)?.[1] || text.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i)?.[1] || "";
      image=meta.startsWith("//")?"https:"+meta:meta.startsWith("/")?new URL(meta,response.url).href:meta;
    } catch { /* keep searching other stories; do not fabricate an image */ }
  }
  return /^https:\/\//i.test(image)?image:"";
}
async function enrichWithAI(env:Env,item:any) {
  const key=String(env.SCANNER_GEMINI_API_KEY||"").trim();
  if(!key) return item;
  const model=env.ATHARA_NEWS_MODEL||"gemini-2.5-flash-lite";
  const prompt="Summarize this verified archaeology news in 2-3 factual sentences and translate headline and summary into language codes "+LANGUAGES.join(", ")+". Return JSON {translations:{ar:{title,summary},en:{title,summary},...}}. Do not add facts. Headline: "+item.title+"\nDescription: "+item.description+"\nURL: "+item.url;
  try {
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.1,maxOutputTokens:3000}}),signal:AbortSignal.timeout(10_000)});
    if(!response.ok) throw new Error("Gemini HTTP "+response.status);
    const data:any=await response.json();
    const raw=data?.candidates?.[0]?.content?.parts?.map((part:any)=>part.text||"").join("")||"";
    const parsed=JSON.parse(raw.replace(/^\`\`\`json\s*/,"").replace(/\`\`\`$/,""));
    return {...item,translations:parsed.translations||{}};
  } catch(error) {
    console.warn("ATHARA news AI fallback: original headline retained",String((error as any)?.message||error).slice(0,120));
    return {...item,translations:{}};
  }
}
export async function refreshArchaeologyNews(env:Env) {
  if(!env.SCANNER_CACHE) throw new Error("SCANNER_CACHE KV binding unavailable");
  const previous=await env.SCANNER_CACHE.get(CACHE_KEY,"json").catch(()=>null);
  const collected:any[]=[];
  for(const feed of FEEDS) {
    try {
      const {text:xml}=await fetchWithTimeout(feed);
      for(const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
        const item=match[1];
        const field=(tag:string)=>item.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)<\/"+tag+">","i"))?.[1]||"";
        const title=decode(field("title")),url=decode(field("link")),description=decode(field("description")).slice(0,650),publishedAt=decode(field("pubDate"));
        if(!title||!/^https?:\/\//i.test(url)||!TERMS.some(term=>(title+" "+description).toLowerCase().includes(term))) continue;
        const image=await imageFor(item,url);
        if(!image) continue;
        collected.push({id:url,title,description,url,publishedAt,source:decode(field("source"))||new URL(url).hostname,image});
      }
    } catch(error) { console.warn("ATHARA RSS source unavailable",String((error as any)?.message||error).slice(0,120)); }
  }
  const unique=[...new Map(collected.map(item=>[item.url,item])).values()].sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,10);
  if(!unique.length) {
    if(previous?.items?.length) return {updated:false,retainedPrevious:true,count:previous.items.length,updatedAt:previous.updatedAt};
    throw new Error("No image-backed archaeology stories; no KV data overwritten");
  }
  const items=await Promise.all(unique.map(item=>enrichWithAI(env,item)));
  const payload={items,updatedAt:new Date().toISOString(),source:"Ahram Online and Google News RSS; publisher images"};
  await env.SCANNER_CACHE.put(CACHE_KEY,JSON.stringify(payload),{expirationTtl:60*60*24*90});
  console.log("Archaeology news updated: "+payload.updatedAt);
  return {updated:true,count:items.length,updatedAt:payload.updatedAt};
}
export async function getArchaeologyNews(env:Env,lang="en") {
  let data:any=null;
  try { data=await env.SCANNER_CACHE?.get(CACHE_KEY,"json")??null; } catch {}
  if(!data?.items?.length) return {items:[],updatedAt:null,message:"الأخبار قيد التحديث"};
  const language=LANGUAGES.includes(lang)?lang:"en";
  return {...data,items:data.items.map((item:any)=>{const translated=item.translations?.[language];return {...item,title:translated?.title||item.title,description:translated?.summary||item.description};})};
}
