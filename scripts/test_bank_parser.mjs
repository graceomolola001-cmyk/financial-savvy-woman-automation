import assert from 'node:assert/strict';
import fs from 'node:fs';
const j=JSON.parse(fs.readFileSync(new URL('../workflows/bank-alerts.template.json',import.meta.url)));
const node=name=>j.nodes.find(n=>n.name===name);
const source=node('Parse Redact and Categorize').parameters.jsCode;
const custom=source.replace('const BANK_SOURCES=[','const BANK_SOURCES=[\n {name:"Example Bank",domains:["bank.example"]},\n {name:"Other Bank",addresses:["alerts@other.example"],amountPattern:"Movement: NGN ([0-9,]+)",creditPattern:"Money in",debitPattern:"Money out"},');
const parse=(c,items)=>new Function('$input','$',c)({all:()=>items.map(json=>({json}))},()=>null).map(x=>x.json);
const alert=(from,text,subject='Transaction Alert',id='synthetic')=>({from,text,subject,id,date:'2026-12-01T10:00:00Z'});
const tx=(from,body,dir,name,amount)=>{const [v]=parse(custom,[alert(from,body)]);assert.equal(v.is_valid,true,JSON.stringify(v));assert.equal(v.Bank,name);assert.equal(v.Direction,dir);assert.equal(v.Amount_NGN,amount);return v};
tx('alerts@ubagroup.com','Type: DEBIT Alert Transaction Amount: NGN 1,250.00 Available Balance: NGN 9000.00','Debit','UBA',1250);
tx('alerts@opay.ng','Your transfer of ₦500.00 was successful','Debit','OPay',500);
tx('alerts@wemabank.com','Account was credited with NGN 1500','Credit','Wema',1500);
tx('alerts@bank.example','Debit alert Amount: ₦1,250.00 Account balance: ₦8,200','Debit','Example Bank',1250);
tx('alerts@other.example','Money in Movement: NGN 200','Credit','Other Bank',200);
tx('alerts@other.example','Money out Movement: NGN 450','Debit','Other Bank',450);
for(const [from,body] of [
 ['alerts@unconfigured.example','Debit alert Amount: NGN 500'],
 ['alerts@bank.example.evil.example','Debit alert Amount: NGN 500'],
 ['different@other.example','Credit alert Amount: NGN 500'],
 ['alerts@bank.example','Debit alert Available Balance: NGN 4500'],
 ['alerts@bank.example','Debit alert Amount: NGN 100 Transaction amount: NGN 200'],
 ['alerts@bank.example','Debit alert Amount: USD 200'],
 ['alerts@bank.example','Debit alert Amount: 100 EUR'],
 ['alerts@bank.example','Debit alert credited Amount: NGN 200'],
 ['alerts@bank.example','Debit alert Amount: NGN 12,34'],
]){const [v]=parse(custom,[alert(from,body)]);assert.equal(v?.is_valid,false,JSON.stringify(v));assert.equal(v.Status,'Needs Review');assert.equal(v.Subject,'Bank alert requires review');}
assert.equal(parse(custom,[alert('alerts@bank.example','Your OTP 123456','OTP')]).length,0);
const [v]=parse(custom,[{body:{bank:'Example Bank',text:'Credit alert Amount: ₦300',eventId:'mobile-demo',receivedAt:'2026-12-01T10:00:00Z'}}]);assert.equal(v.Bank,'Example Bank');assert.equal(v.Amount_NGN,300);
const [w]=parse(custom,[{body:{bank:'Unregistered Bank',text:'Debit alert Amount: NGN 300'}}]);assert.equal(w.is_valid,false);
const processed=tx('alerts@bank.example','Debit alert Amount: ₦500','Debit','Example Bank',500);
const dupe=tx('alerts@bank.example','Debit alert Amount: ₦500','Debit','Example Bank',500);
assert.equal(processed.Event_ID,dupe.Event_ID);
const transfer=new Function('$input','$',node('Match Own Account Transfers').parameters.jsCode);
const a={...processed,Date:'2026-12-01',Time:'10:00',Counterparty_Bank:'Other Bank'};
const b={...processed,Event_ID:'new-credit',Bank:'Other Bank',Direction:'Credit',Counterparty_Bank:'Example Bank',Date:'2026-12-01',Time:'10:01'};
const paired=transfer({all:()=>[]},()=>({all:()=>[a,b].map(json=>({json}))}));assert.equal(paired.length,2);assert.ok(paired.every(x=>x.json.Type==='Possible Transfer'));
const dedup=transfer({all:()=>[{json:a}]},()=>({all:()=>[{json:a}]}));assert.equal(dedup.length,0);
for (const n of j.nodes.filter(n=>n.type.endsWith('code'))) new Function('$input','$',n.parameters.jsCode);
assert.equal(j.active,false);assert.equal(node('Configured Bank Gmail Alerts').parameters.filters.q,'label:Finance-Alerts');
const names=new Set(j.nodes.map(n=>n.name));for(const [from,conn] of Object.entries(j.connections)){assert.ok(names.has(from));for(const group of conn.main)for(const link of group)assert.ok(names.has(link.node));}
console.log('PASS: 21 synthetic parser, configurable-bank, privacy, transfer and workflow checks');
