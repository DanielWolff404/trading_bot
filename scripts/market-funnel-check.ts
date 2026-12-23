import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {aggregate,symbols} from "../src/lib/research/v2-data";
import {bullish,sweep} from "../src/lib/research/ghost-v1";
import type {Candle,HistoricalSession} from "../src/lib/ibkr/market-types";
const read=(key:string)=>JSON.parse(readFileSync(".local/ghost-v2/"+key+".json","utf8")).data;
const expected=JSON.parse(readFileSync(".local/market-audit/funnel.json","utf8"));
let possible=0;
for(const symbol of symbols){
 const five:Candle[]=[],higher:Candle[]=[];
 let bias=0,pass=0;
 for(const d of (read(symbol+"-schedule").sessions as HistoricalSession[]).filter(s=>s.refDate<="20261218").slice(-180)){
 assert(d.refDate>="20260406");
 const data=read(symbol+"-"+d.refDate);
 for(let m=5;m<=data.length;m+=5){
 if(m%15===0)higher.push(aggregate(data.slice(m-15,m),15)[0]);
 const bar=aggregate(data.slice(m-5,m),5)[0];
 if(m<60){
 if(!bullish(higher.slice(-52)))bias++;
 else if(sweep(five.slice(-78),bar)){
 pass++;if(m%15===0&&m<45)possible++;
 }
 }
 five.push(bar);
 }
 }
 assert.equal(bias,expected[symbol].biasFail);assert.equal(pass,expected[symbol].jointPass);
}
console.log("15m confirmation within 15 minutes feasible",possible);
