// Haftalık Program — çevrimdışı çalışma
// Yeni sürüm yüklediğinde SURUM'u bir artır ki telefonlar güncellensin.
const SURUM="v29";
const UYG="haftalik-program";
/* Önbellek adı kapsam yolunu da içerir; aynı alan adındaki başka uygulamaların önbelleklerine dokunulmaz. */
const KAPSAM=new URL(self.registration.scope).pathname;
const ONEK=UYG+"|"+KAPSAM+"|";
const CACHE=ONEK+SURUM;
const YAZI_CACHE=UYG+"|"+KAPSAM+"|yazi";
/* zorunlu dosyalar: biri eksikse kurulum durur, çalışan eski sürüm korunur */
const ZORUNLU=[["./","html"],["./index.html","html"],["./rota-ai.js","js"],["./manifest.webmanifest","json"]];
/* isteğe bağlı görseller: eksik olsa da kurulum sürer */
const ISTEGE=[["./favicon.svg","img"],["./icon-192.png","img"],["./icon-512.png","img"],["./icon-maskable-512.png","img"],["./apple-touch-icon.png","img"]];
const TUR={html:/text\/html/i,js:/javascript|ecmascript/i,json:/json|manifest/i,img:/^image\//i};
const tanimli=new Map([...ZORUNLU,...ISTEGE].map(([u,t])=>[new URL(u,self.registration.scope).href,t]));
const saglam=(r,t)=>r&&r.ok&&r.status===200&&r.type!=="opaque"&&(!t||TUR[t].test(r.headers.get("content-type")||""));
self.addEventListener("install",e=>{e.waitUntil((async()=>{
  /* dosyalar önce geçici bir önbelleğe indirilir; hepsi sağlamsa asıl önbelleğe geçer. Hata olursa geçici önbellek silinir,
     çalışan sürümün önbelleğine hiç dokunulmaz. */
  const TMP=CACHE+"|kurulum";await caches.delete(TMP);const c=await caches.open(TMP);
  try{for(const [u,t] of ZORUNLU){const r=await fetch(new Request(u,{cache:"reload"}));if(!saglam(r,t))throw new Error("Zorunlu dosya alınamadı: "+u+" ("+r.status+")");await c.put(u,r);}}
  catch(err){await caches.delete(TMP);throw err;}
  await Promise.all(ISTEGE.map(async([u,t])=>{try{const r=await fetch(new Request(u,{cache:"reload"}));if(saglam(r,t))await c.put(u,r);}catch(e){}}));
  const hedef=await caches.open(CACHE);for(const k of await c.keys()){const r=await c.match(k);if(r)await hedef.put(k,r);}
  await caches.delete(TMP);
  /* hemen etkinleşir (eski sürümde takılı kalınmaz); açık sayfa kendiliğinden yenilenmez, kullanıcıya "Yenile" sunulur */
  await self.skipWaiting();
})());});
self.addEventListener("message",e=>{if(e.data&&e.data.t==="YENILE")self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil((async()=>{
  const ks=await caches.keys();
  /* yalnızca bu uygulamanın bu kapsamdaki eski sürümleri + önceki adlandırmadaki eski sürümleri ("haftalik-program-vN") silinir */
  await Promise.all(ks.filter(k=>(k.startsWith(ONEK)&&k!==CACHE&&k!==YAZI_CACHE)||/^haftalik-program-v\d+$/.test(k)).map(k=>caches.delete(k)));
  await self.clients.claim();})());});
async function kendi(req){const c=await caches.open(CACHE);return c.match(req,{ignoreSearch:true});}
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.hostname.endsWith("fonts.googleapis.com")||url.hostname.endsWith("fonts.gstatic.com")){
    e.respondWith((async()=>{const c=await caches.open(YAZI_CACHE),hit=await c.match(req);if(hit)return hit;
      try{const r=await fetch(req);if(r.ok||r.type==="opaque")e.waitUntil(c.put(req,r.clone()));return r;}catch(err){return Response.error();}})());return;}
  if(url.origin!==location.origin||!url.pathname.startsWith(KAPSAM))return;
  const nav=req.mode==="navigate",tur=tanimli.get(url.origin+url.pathname)||(nav?"html":null);
  if(!nav&&!tur)return; /* tanımlı olmayan (kullanıcıya özel ya da başka) istekler önbelleğe girmez */
  /* ana sayfa kopyası yalnızca uygulama kökü ve index.html'den yenilenir; kapsamdaki başka bir HTML sayfası onu ezmez */
  const ana=url.pathname===KAPSAM||url.pathname===KAPSAM+"index.html";
  e.respondWith((async()=>{
    try{const r=await fetch(req);
      if(saglam(r,tur)&&(!nav||ana)){
        const kopya=r.clone(); /* yanıt sayfaya verilmeden önce kopyalanır (sonradan kopyalamak "body already used" hatası verir) */
        const anahtar=nav?new URL("./index.html",self.registration.scope).href:req;
        e.waitUntil(caches.open(CACHE).then(c=>c.put(anahtar,kopya)).catch(err=>{try{console.warn("Çevrimdışı kopya güncellenemedi:",err&&err.name);}catch(x){}}));
        return r;}
      /* sunucu hatası: çalışan kopya varsa o kullanılır; yoksa hata olduğu gibi döner */
      if(r.status>=500||r.status===0){const h=nav?await kendi(new URL("./index.html",self.registration.scope).href):await kendi(req);if(h)return h;}
      return r;
    }catch(err){ /* ağ yok */
      const h=nav?await kendi(new URL("./index.html",self.registration.scope).href):await kendi(req);
      return h||(nav?new Response("Çevrimdışısın ve uygulama henüz bu cihaza kaydedilmemiş.",{status:503,headers:{"content-type":"text/plain; charset=utf-8"}}):Response.error());
    }})());
});
