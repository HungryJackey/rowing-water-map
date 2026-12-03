// Explicit named-location matches; proximity alone never establishes applicability.
export const advisoryMatches={
 'usrowing-92786':{station:'Union Boat Club',lat:42.357816,lng:-71.073319,locationSource:'https://www.unionboatclub.org/directions/'},
 'usrowing-92166':{station:"Northeastern's Henderson Boathouse",lat:42.364135,lng:-71.141571,locationSource:'https://nuhuskies.com/facilities/henderson-boathouse/9'},
 'usrowing-91920':{station:'Boston University DeWolfe Boathouse',lat:42.354018,lng:-71.108961,locationSource:'https://goterriers.com/facilities/dewolfe-boathouse/15'},
 'usrowing-91850':{station:'Boston University DeWolfe Boathouse',lat:42.354018,lng:-71.108961,locationSource:'https://goterriers.com/facilities/dewolfe-boathouse/15'},
 riverside:{station:'Riverside Boat Club',lat:42.358272,lng:-71.115763},
 'usrowing-92346':{station:'Community Rowing, Inc.',lat:42.358633,lng:-71.165467},
 'usrowing-92098':{station:'Cambridge Boat Club',lat:42.372277,lng:-71.133824}
};
export function matchDistance(a,b){if(![a.lat,a.lng,b.lat,b.lng].every(Number.isFinite))return Infinity;const rad=x=>x*Math.PI/180,s=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lng-a.lng)/2)**2;return 6371*2*Math.atan2(Math.sqrt(s),Math.sqrt(1-s));}
export function matchedAdvisory(club,snapshot,now=Date.now()){
 const match=advisoryMatches[club.id];if(!match||matchDistance(club,match)>2)return null;
 const row=snapshot?.stations?.find(s=>s.site_id==='charles'&&s.station_id===match.station),source=snapshot?.sources?.charles;
 const age=now-Date.parse(row?.observed_at),checked=now-Date.parse(source?.success_at);
 if(!row||source?.state!=='ok'||!Number.isFinite(age)||age<0||age>28*3600000||!Number.isFinite(checked)||checked<0||checked>3*3600000)return null;
 const tone=row.original_rating==='Red'?'red':row.original_rating==='Blue'&&row.color==='green'?'green':null;
 return tone?{tone,station:match.station,source:'https://crwa-flagging.herokuapp.com/flags',date:row.observed_at,reason:`Current CRWA ${row.original_rating.toLowerCase()} flag · ${match.station} · ${row.observed_at}`,trigger:'official-advisory'}:null;
}
export function nearbyPublicStations(club,sources=[]){
 const stations=new Map();for(const s of sources)for(const r of s.records||[]){const distance=matchDistance(club,r);if(distance>16.1)continue;const key=s.id+':'+r.station;const old=stations.get(key);if(!old||r.date>old.date)stations.set(key,{key,name:r.name,date:r.date,raw:r.raw,unit:r.unit,parameter:r.parameter,source:r.source,distanceKm:distance,state:s.state,lat:r.lat,lng:r.lng});}
 return [...stations.values()].sort((a,b)=>a.distanceKm-b.distanceKm).slice(0,10);
}
export function publicClubStatus(base,advisory){
 if(!advisory)return base;
 const rank={unknown:0,green:1,amber:2,red:3};
 if(rank[advisory.tone]>rank[base.tone])return {tone:advisory.tone,title:advisory.title||({red:'Red',amber:'Amber',green:'Green'})[advisory.tone],reason:advisory.reason,trigger:advisory.trigger||'official-advisory'};
 return base;
}
// Deliberate upstream river connection, never an arbitrary nearest station.
// This expresses the PUBLIC STATION condition, not a tested dock condition.
export const bacteriaRiverMatches=['usrowing-92742','usrowing-92626','usrowing-92566','usrowing-91910','usrowing-93514'];
export function matchedPublicBacteria(club,snapshot,selection,now=Date.now()){
 if(!bacteriaRiverMatches.includes(club.id)||snapshot?.sampleState!=='ok')return null;
 const checked=now-Date.parse(snapshot.checkedAt);
 if(!Number.isFinite(checked)||checked<0||checked>3*3600000)return null;
 const station=snapshot.stations?.find(s=>s.id==='02335000'),t=station?.tested;
 const age=now-Date.parse(t?.date);
 if(!t||!/^\d+(?:\.\d+)?$/.test(String(t.raw))||t.unit!=='colonies/100 mL (source wording)'||!Number.isFinite(age)||age<0||age>8*86400000)return null;
 const value=Number(t.raw),tone=value>1260?'red':value>=236?'amber':'green';
 // A concern/replacement pauses reassuring regional colors, never warnings.
 if(tone==='green'&&['flag','replace'].includes(selection?.action))return null;
 return {tone,title:({red:'Red',amber:'Amber',green:'Green'})[tone]+' · public station',trigger:'public-bacteria',reason:`Upstream public station: Medlock Bridge · E. coli ${value} colonies/100 mL · tested ${t.date}. Regional evidence, not a dock test.`,source:'https://ga.water.usgs.gov/bacteria/'};
}

// Explicit river matches supported by clubs' published locations. City sample
// interpretation stays separate from the project's CFU thresholds.
export const cityBacteriaMatches={
 'usrowing-92254':{sourceId:'portland-7131',station:'Portland Boathouse Dock',waterbody:'Willamette River',locationSource:'https://stationlrowingclub.com/contact-us/'},
 'usrowing-93988':{sourceId:'portland-7131',station:'Portland Boathouse Dock',waterbody:'Willamette River',locationSource:'https://www.rosecityrowing.org/where-are-we'}
};
export function cityBacteriaEvidence(club,sources=[],now=Date.now()){
 const match=cityBacteriaMatches[club.id];if(!match)return null;
 const source=sources.find(s=>s.id===match.sourceId),record=(source?.records||[]).filter(r=>r.station===match.sourceId&&r.parameter==='E. coli').sort((a,b)=>b.date.localeCompare(a.date))[0];
 const age=now-Date.parse(record?.date),checked=now-Date.parse(source?.lastSuccessAt);
 const usable=source?.state==='ok'&&Number.isFinite(age)&&age>=0&&age<=8*86400000&&Number.isFinite(checked)&&checked>=0&&checked<=12*3600000&&record?.unit==='organisms/100 mL (source wording)'&&/^\d+(?:\.\d+)?$/.test(String(record?.raw));
 return {match,record,source,usable};
}
export function matchedCityBacteria(club,sources,selection,now=Date.now()){
 const evidence=cityBacteriaEvidence(club,sources,now);if(!evidence?.usable)return null;
 const {record,match}=evidence,value=Number(record.raw),tone=value<406?'green':'red';
 if(tone==='green'&&['flag','replace'].includes(selection?.action))return null;
 return {tone,title:(tone==='green'?'Green':'Red')+' · public station',trigger:'public-bacteria',reason:`${match.station} · E. coli ${record.raw} organisms/100 mL · sampled ${record.date}. ${tone==='green'?'Below':'At or above'} the city’s published 406 threshold. Regional station, not a dock test.`,source:record.source};
}

// Named waterbody connections researched against club and publisher locations.
// No claim/account is required. These are station conditions, not dock certification.
export const coastalClubMatches={
 'usrowing-92780':{sourceId:'orange-county',station:'351',name:'Newport Bay · North Star Beach',waterbody:'Newport Back Bay',locationSource:'https://newportaquaticcenter.com/contact/',basis:'Newport Aquatic Center launches at North Star Beach. The county monitors that named beach.'},
 'usrowing-92898':{sourceId:'orange-county',station:'334',name:'Newport Bay · 33rd Street Channel',waterbody:'Newport Harbor',locationSource:'https://www.newportseabase.org/contact',basis:'Newport Sea Base is at 1931 W Coast Highway, beside the monitored 33rd Street channel. This is a channel connection, not a dock test.'},
 'usrowing-92066':{sourceId:'miami-waterkeeper',station:'Miami Marine Stadium',name:'Miami Marine Stadium',waterbody:'Marine Stadium basin · Virginia Key',locationSource:'https://miamirowing.org/history/',basis:'The club describes its boathouse beside Miami Marine Stadium on Virginia Key. The named basin sample provides regional evidence.'},
 'usrowing-19714':{sourceId:'miami-waterkeeper',station:'Shake-A-Leg',name:'Shake-A-Leg',waterbody:'Coconut Grove · Biscayne Bay',locationSource:'https://www.shakealegmiami.org/',basis:'The publisher names Shake-A-Leg as its sampling location, matching this watersports center.'}
};
export function coastalEvidence(club,sources=[],now=Date.now()){
 const match=coastalClubMatches[club.id];if(!match)return null;
 const source=sources.find(s=>s.id===match.sourceId),checked=now-Date.parse(source?.lastSuccessAt);
 const connected=source?.state==='ok'&&Number.isFinite(checked)&&checked>=0&&checked<=12*3600000;
 const advisory=match.sourceId==='orange-county';
 const record=advisory?source?.advisories?.find(r=>r.station===match.station):(source?.records||[]).filter(r=>r.station===match.station&&r.parameter==='Enterococci').sort((a,b)=>b.date.localeCompare(a.date))[0];
 let tone=null;
 if(connected&&record){
  if(advisory&&['green','amber','red'].includes(record.tone))tone=record.tone;
  else if(!advisory){const age=now-Date.parse(record.date);if(Number.isFinite(age)&&age>=0&&age<=8*86400000&&record.unit==='MPN/100 mL'&&/^\d+(?:\.\d+)?$/.test(String(record.raw))){const value=Number(record.raw);tone=value<70?'green':value>70?'red':null;}}
 }
 return {match,source,record,advisory,tone,connected};
}
export function matchedCoastalStatus(club,sources,selection,now=Date.now()){
 const x=coastalEvidence(club,sources,now);if(!x?.tone||x.tone==='green'&&['flag','replace'].includes(selection?.action))return null;
 const {tone,record,match,advisory,source}=x;
 return {tone,title:({green:'Green',amber:'Amber',red:'Red'})[tone]+' · public station',trigger:advisory?'official-advisory':'public-bacteria',source:source.url,reason:advisory?`${match.name}: ${record.label}. County status checked ${source.lastSuccessAt}. Sample date not supplied; applies to this station, not the whole bay.`:`${match.name}: enterococci ${record.raw} MPN/100 mL, sampled ${record.date}. ${tone==='green'?'Below':'Above'} Miami Waterkeeper’s 70 comparison. Public station evidence, not a dock test.`};
}
