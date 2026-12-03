// Project-proposed decision rules. Not a national rowing safety standard.
export function clubStatus(club, evidence={}, now=Date.now()) {
 const answer=(tone,reason,trigger)=>({tone,title:{red:'Red',amber:'Amber',unknown:'Grey',green:'Green'}[tone],reason,trigger});
 const parameter=club.waterType==='fresh'?'E. coli':['brackish','salt'].includes(club.waterType)?'Enterococci':null;
 const latest=(evidence.results||[]).filter(r=>r.parameter===parameter&&r.unit==='CFU/100 mL'&&Number.isFinite(r.value)&&r.value>=0&&Date.parse(r.date)<=now).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0];
 const upper=parameter==='E. coli'?1260:650, lower=parameter==='E. coli'?236:131;
 const live=(evidence.hazards||[]).filter(h=>h.verified===true&&Date.parse(h.start)<=now&&(!h.end||Date.parse(h.end)>now));
 const upstream=(evidence.hazards||[]).find(h=>h.type==='upstream-overflow'&&h.verified===true&&Date.parse(h.start)<=now&&(!h.end||now<Date.parse(h.end)+48*3600000));
 if(latest?.value>upper)return answer('red',`${parameter} ${latest.value.toLocaleString()} CFU/100 mL exceeds ${upper.toLocaleString()} · ${latest.date}`,'bacteria');
 if(evidence.rain?.redUntil&&now<Date.parse(evidence.rain.redUntil))return answer('red',`Rain ≥ 1.0 in / 24 h · hold until ${evidence.rain.redUntil}`,'rain');
 if(upstream)return answer('red',`Sewer overflow upstream · ${upstream.end?'48 h hold after '+upstream.end:'ongoing; end time not reported'}`,'overflow');
 const toxic=live.find(h=>h.type==='state-bloom-advisory'||h.type==='microcystin'&&h.value>=8||h.type==='cylindrospermopsin'&&h.value>=15);
 if(toxic)return answer('red',toxic.type==='state-bloom-advisory'?'State bloom advisory in force':`${toxic.type} ${toxic.value} µg/L`,'bloom');
 if(latest?.value>=lower)return answer('amber',`${parameter} ${latest.value.toLocaleString()} CFU/100 mL · project caution range`,'bacteria');
 if(evidence.rain?.rain24>=.5)return answer('amber','Rain ≥ 0.5 in in the last 24 h','rain');
 if(live.some(h=>h.type==='visible-bloom'))return answer('amber','Visible bloom reported; not yet tested','bloom');
 if(live.some(h=>h.type==='watershed-overflow'))return answer('amber','Overflow reported elsewhere in the watershed','overflow');
 if(!latest)return answer('unknown',parameter?'No usable club bacteria result':'Water type not verified; no applicable bacteria result','missing');
 if(now-Date.parse(latest.date)>8*86400000)return answer('unknown','Latest bacteria result is more than 8 days old','stale');
 if(club.testing==='none')return answer('unknown','Club has no lab testing program','missing');
 return answer('green','Latest bacteria result meets project criteria; no reported higher-priority trigger','bacteria');
}
