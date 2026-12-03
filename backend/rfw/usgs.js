export const USGS_URL='https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&monitoring_location_id=USGS-01474500&limit=100';
export const USGS_SOURCE='https://waterdata.usgs.gov/monitoring-location/USGS-01474500/';
const PARAMETERS={'00060':['River flow','ft^3/s'],'00065':['Gage height','ft'],'00010':['Water temperature','degC'],'63680':['Turbidity','_FNU'],'00300':['Dissolved oxygen','mg/l'],'00400':['pH','pH Units'],'00095':['Specific conductance','uS/cm']};
export function parseUSGS(raw,at=Date.now()){
 if(raw.type!=='FeatureCollection'||!Array.isArray(raw.features)||!raw.features.length)throw new Error('USGS response missing');
 const latest=new Map();
 for(const f of raw.features){const p=f.properties;if(p?.monitoring_location_id!=='USGS-01474500')throw new Error('Unexpected USGS station');if(!PARAMETERS[p.parameter_code])continue;
 const spec=PARAMETERS[p.parameter_code],time=Date.parse(p.time);if(!Number.isFinite(time)||time>at+300000)throw new Error('Invalid USGS time');
 if(p.value===null||p.value===undefined||String(p.value).trim()===''||!Number.isFinite(Number(p.value)))continue;
 if(p.unit_of_measure!==spec[1])throw new Error('Unexpected USGS units');
 const row={site_id:'schuylkill',station:'Schuylkill River at Philadelphia — USGS 01474500',station_id:'USGS-01474500',latitude:39.96779083088484,longitude:-75.18850066725597,parameter:spec[0],parameter_code:p.parameter_code,value:Number(p.value),unit:p.unit_of_measure==='degC'?'°C':p.unit_of_measure==='_FNU'?'FNU':p.unit_of_measure,observed_utc:p.time,retrieved_utc:new Date(at).toISOString(),source:USGS_SOURCE,source_id:'schuylkill_sensors',qc_final:p.approval_status||'Not supplied',qualifier:Array.isArray(p.qualifier)?p.qualifier.join('; '):p.qualifier||'',dashboard_class:at-time>4*3600000?'unknown':'context',interpretation:'Environmental context; no recreation threshold applied'};
 if(!latest.has(p.parameter_code)||time>Date.parse(latest.get(p.parameter_code).observed_utc))latest.set(p.parameter_code,row);
 }
 if(!latest.size)throw new Error('No supported USGS measurements');
 const measurements=[...latest.values()];const current=measurements.some(m=>m.dashboard_class==='context');
 return {measurements,stations:[{site_id:'schuylkill',station_id:'USGS-01474500',name:'Schuylkill River at Philadelphia — USGS 01474500',latitude:39.96779083088484,longitude:-75.18850066725597,color:current?'blue':'grey',original_rating:'Environmental measurements; no health assessment',observed_at:measurements.map(m=>m.observed_utc).sort().at(-1),retrieved_utc:new Date(at).toISOString(),source:USGS_SOURCE}]};
}
