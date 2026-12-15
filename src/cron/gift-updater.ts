import giftData from "../data/gift-prices.json";

const CACHE_KEY = "gift-prices-v2";
const REFRESH_INTERVAL_MS = 21 * 24 * 60 * 60 * 1000;
const EXCHANGE_URL = "https://open.er-api.com/v6/latest/EGP";
const LANG_FIELDS: Record<string, string> = { ar:"nameAr", en:"nameEn", es:"nameEs", fr:"nameFr", de:"nameDe", it:"nameIt", zh:"nameZh", ja:"nameJa", ko:"nameKo", ru:"nameRu" };

type GiftRecord = (typeof giftData.records)[number] & {
  priceUSD_min?: number; priceUSD_max?: number; priceEUR_min?: number; priceEUR_max?: number;
  priceGBP_min?: number; priceGBP_max?: number;
};
type GiftCache = { records: GiftRecord[]; rates: { USD:number; EUR:number; GBP:number }; updatedAt:string; nextUpdateAt:string; source:string; pricesAreIndicative:true };
type KV = { get(key:string,type:"json"):Promise<any>; put(key:string,value:string,options?:{expirationTtl:number}):Promise<void> };
type Env = { SCANNER_CACHE?:KV };

export async function refreshGiftPrices(env:Env, force=false) {
  if (!env.SCANNER_CACHE) throw new Error("SCANNER_CACHE KV binding is unavailable");
  const previous = await env.SCANNER_CACHE.get(CACHE_KEY,"json") as GiftCache|null;
  const now = Date.now();
  if (!force && previous?.updatedAt && now-Date.parse(previous.updatedAt)<REFRESH_INTERVAL_MS) return {updated:false,updatedAt:previous.updatedAt};
  const response = await fetch(EXCHANGE_URL,{signal:AbortSignal.timeout(10_000),headers:{accept:"application/json"}});
  if (!response.ok) throw new Error("Exchange-rate API returned HTTP "+response.status);
  const payload:any = await response.json();
  const rates = {USD:Number(payload?.rates?.USD),EUR:Number(payload?.rates?.EUR),GBP:Number(payload?.rates?.GBP)};
  if (![rates.USD,rates.EUR,rates.GBP].every(value=>Number.isFinite(value)&&value>0)) throw new Error("Exchange-rate response is incomplete");
  const records:GiftRecord[] = giftData.records.map((gift)=>({
    ...gift,
    priceUSD_min:Number((gift.priceEGP_min*rates.USD).toFixed(2)),
    priceUSD_max:Number((gift.priceEGP_max*rates.USD).toFixed(2)),
    priceEUR_min:Number((gift.priceEGP_min*rates.EUR).toFixed(2)),
    priceEUR_max:Number((gift.priceEGP_max*rates.EUR).toFixed(2)),
    priceGBP_min:Number((gift.priceEGP_min*rates.GBP).toFixed(2)),
    priceGBP_max:Number((gift.priceEGP_max*rates.GBP).toFixed(2)),
    lastUpdated:new Date(now).toISOString().slice(0,10),
  }));
  const result:GiftCache={records,rates,updatedAt:new Date(now).toISOString(),nextUpdateAt:new Date(now+REFRESH_INTERVAL_MS).toISOString(),source:"open.er-api.com/v6/latest/EGP",pricesAreIndicative:true};
  await env.SCANNER_CACHE.put(CACHE_KEY,JSON.stringify(result),{expirationTtl:60*60*24*120});
  console.log("Gift prices updated: "+result.updatedAt);
  return {updated:true,updatedAt:result.updatedAt,count:records.length};
}

export async function getGiftPrices(env:Env,lang="en") {
  let data:GiftCache|null=null;
  try { data=await env.SCANNER_CACHE?.get(CACHE_KEY,"json") ?? null; } catch { data=null; }
  if (!data?.records?.length) {
    const rates={USD:0,EUR:0,GBP:0};
    data={records:giftData.records as unknown as GiftRecord[],rates,updatedAt:"2026-12-15T00:00:00.000Z",nextUpdateAt:"",source:"bundled curated indicative guide",pricesAreIndicative:true};
  }
  const language=LANG_FIELDS[lang] ? lang : "en";
  return {
    updatedAt:data.updatedAt,nextUpdateAt:data.nextUpdateAt,source:data.source,pricesAreIndicative:true,
    exchangeRates:data.rates,
    gifts:data.records.map((gift)=>({
      id:gift.id,name:(gift as any)[LANG_FIELDS[language]],nameAr:gift.nameAr,category:gift.category,image:gift.image,
      priceEGP:{min:gift.priceEGP_min,max:gift.priceEGP_max},
      priceUSD:{min:gift.priceUSD_min??null,max:gift.priceUSD_max??null},
      priceEUR:{min:gift.priceEUR_min??null,max:gift.priceEUR_max??null},
      priceGBP:{min:gift.priceGBP_min??null,max:gift.priceGBP_max??null},
      tip:gift.qualityTip,qualityTip:gift.qualityTip,negotiationTip:gift.negotiationTip,
      lastUpdated:gift.lastUpdated,priceBasis:gift.priceBasis,priceSource:gift.priceSource,priceSourceUrl:gift.priceSourceUrl
    }))
  };
}
