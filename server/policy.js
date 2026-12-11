export const PLANS=Object.freeze({free:{pages:100,audits:1,preview:3},audit:{pages:500,audits:1,price:3900},solo:{pages:1000,audits:3,price:2900},agency:{pages:5000,audits:15,price:7900}});
export function planFromPrice(price,env=process.env){return Object.entries({solo:env.STRIPE_PRICE_SOLO,agency:env.STRIPE_PRICE_AGENCY}).find(([,id])=>id&&id===price)?.[0]??null;}
export function requireUuid(value){if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))throw Object.assign(Error('Invalid identifier'),{status:400});return value;}
export function validateAuditInput(body){
 let url;try{url=new URL(body.url);}catch{throw Object.assign(Error('Enter an HTTPS website URL'),{status:400});}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hostname==='localhost'||!url.hostname.includes('.')||/^[\d.:\[\]]+$/.test(url.hostname))throw Object.assign(Error('Only public HTTPS hostnames are accepted'),{status:400});
 // This is input hygiene, NOT a crawler SSRF defense. The worker must pin DNS,
 // block private/link-local/metadata addresses and recheck every redirect.
 const limit=Number(body.pageLimit);if(!Number.isInteger(limit)||limit<1||limit>5000)throw Object.assign(Error('Invalid page limit'),{status:400});
 url.hash='';return {url:url.href,pageLimit:limit};
}
