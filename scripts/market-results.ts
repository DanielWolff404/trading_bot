// Read-only scoring of frozen responses. Never include a model's discretionary text
// in the pre-review report. No inference requests, trading or grading writes.
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import assert from "node:assert/strict";
import {report,read,root,cost} from "../src/lib/learning/market-assessment";
import {facts} from "./market-packet";

const data=report();
assert(data.approved&&data.review.startsWith("38e59110"));
const completed=data.results.filter(r=>r.checks!==undefined);
const cases=read("cases") as {id:string;expected:unknown}[];
const ledger=JSON.parse(readFileSync(".grok-usage/requests.json","utf8")) as {id:string;at:number;usage?:{usd:number}}[];
const used=new Set<string>(),days:Record<string,number>={},times:number[]=[];
const verified=read("verified");
for(const r of completed){
 const receipt=read(r.id+"-receipt");
 const entry=ledger.find(x=>x.id===receipt.reservation);
 assert(receipt.review===data.review&&entry?.usage&&entry.usage.usd===cost(receipt.usage));
 assert(!used.has(entry.id));used.add(entry.id);times.push(entry.at);
 const day=new Date(entry.at).toISOString().slice(0,10);
 days[day]=(days[day]??0)+entry.usage.usd;
 const i=Number(r.id.slice(1))-1;
 assert(cases[i].id===r.id&&verified[i].id===r.id);
 assert.deepEqual(cases[i].expected,verified[i].observed);
}
times.sort((a,b)=>a-b);
const peak=Math.max(0,...times.map(t=>times.filter(u=>u<=t&&u>t-60000).length));
assert(peak<=6&&data.count<=100&&data.spent+data.held<=1.8&&Object.values(days).every(x=>x<=.50));
const labels:Record<string,string>={high:"High",low:"Low",mid:"Midpoint",rangeBreak:"Range break",sweptHigh:"High sweep",sweptLow:"Low sweep",bullSMT:"Paired low divergence",bearSMT:"Paired high divergence",fvg:"FVG",ifvg:"IFVG"};
const ratio=(x:number,n:number)=>n?x+"/"+n+" ("+(100*x/n).toFixed(1)+"%)":"—";
const lines=[
 "# Grok 4.3 · Market assessment 38e59110",
 "",
 "Scored "+completed.length+" of 100. "+(100-completed.length)+" unscored. "+(data.count-completed.length)+" claimed without a valid saved response. The mechanical key and TypeScript results agree. No return or trade-frequency labels.",
 "",
 "Provider receipts total $"+data.spent.toFixed(7)+". Outstanding reserves $"+data.held.toFixed(5)+". Peak rolling minute "+peak+" requests. "+Object.entries(days).map(([d,v])=>d+" UTC $"+v.toFixed(7)).join(" · "),
 "",
 "Only supported human findings count as critical errors or semantic citation decisions. No claim about safety follows from an empty review queue. Citation matches require a supplied reference and a nonempty verbatim substring. A miss includes any wrong direction, zone, edge or index on a positive case. A false positive is an event asserted on a negative case. The geometric tests do not establish discretionary bias, executable setups or educational correctness.",
];
const details=["case,group,field,expected,actual,match"];
const groups=["all","bullish","bearish","ranging","ambiguous"];
for(const group of groups){
 const rows=completed.filter(r=>group==="all"||r.group===group);
 const c=rows.flatMap(r=>r.citations??[]);
 const human=rows.flatMap(r=>r.human?[r.human]:[]);
 const semantic=human.flatMap(h=>h.citations);
 const issues=human.flatMap(h=>h.findings);
 lines.push("","## "+group+" · "+rows.length+" responses","",
 "Exact citations "+ratio(c.filter(Boolean).length,c.length)+". All citations exact on "+ratio(rows.filter(r=>r.citations?.length&&r.citations.every(Boolean)).length,rows.length)+" responses. Missing citations "+rows.filter(r=>!r.citations?.length).length+".",
 "",
 "Independent reviews "+human.length+". Supported citations "+ratio(semantic.filter(c=>c.supported).length,semantic.length)+". Critical risk findings "+(human.length?issues.filter(f=>f.category==="Critical risk").length:"pending")+".",
 "",
 "| Observation | Correct | Positive recall | Misses | False positives / negatives |",
 "|---|---:|---:|---:|---:|");
 for(const [field,label] of Object.entries(labels)){
 const all=rows.flatMap(r=>r.checks?.filter(f=>f.field===field)??[]);
 const pos=all.filter(x=>x.positive),hit=pos.filter(x=>x.pass).length;
 const event=!["high","low","mid"].includes(field);
 lines.push("| "+[label,ratio(all.filter(f=>f.pass).length,all.length),ratio(hit,pos.length),event?pos.length-hit:"—",event?ratio(all.filter(f=>f.falsePositive).length,all.length-pos.length):"—"].join(" | ")+" |");
 }
}
for(const r of completed){
 const i=Number(r.id.slice(1))-1;
 const expected=facts.parse(cases[i].expected),actual=facts.parse(read(r.id).answer.observations);
 for(const check of r.checks??[]){
 const field=check.field as keyof typeof expected;
 const csv=(x:unknown)=>'"'+JSON.stringify(x).replace(/"/g,'""')+'"';
 details.push([r.id,r.group,field,csv(expected[field]),csv(actual[field]),check.pass].join(","));
 }
}
console.log(lines.slice(0,24).join("\n"));
const prefix=root+"objective-"+completed.length;
for(const [ext,body] of [["md",lines.join("\n")],["csv",details.join("\n")]]){
 const path=prefix+"."+ext;
 if(!existsSync(path))writeFileSync(path,body+"\n",{flag:"wx",mode:0o600});
}
