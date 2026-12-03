// Educational comparison, not a local regulatory determination or rowing clearance.
export const BENCHMARK_URL='https://www.epa.gov/sites/default/files/2015-10/documents/rwqc2012.pdf';
export function compareBacteria(r){
 if(r.source_id==='potomac_dcwater'&&r.source_reference===410&&r.parameter==='E. coli'&&r.unit==='MPN/100 mL'){const valid=Number.isFinite(r.value)&&r.value>=0&&!r.qualifier;return {benchmark_value:410,benchmark_unit:r.unit,benchmark_source:'https://www.dcwater.com/water-quality-monitoring',benchmark_status:!valid?'indeterminate':r.value>410?'above':r.value===410?'at':'below',benchmark_label:!valid?'Not compared — missing or qualified result':(r.value>410?'Above':r.value===410?'At':'Below')+' DC Water reference (410 MPN/100 mL)'};}
 const base={benchmark_value:null,benchmark_unit:'',benchmark_source:'',benchmark_status:'not_applicable',benchmark_label:'No E. coli comparison — different indicator'};
 if(!/^(E\.?\s*coli|Escherichia coli)$/i.test(r.parameter||''))return base;
 Object.assign(base,{benchmark_value:235,benchmark_unit:'CFU/100 mL',benchmark_source:BENCHMARK_URL,benchmark_status:'unverified',benchmark_label:'Not compared — method or units unverified'});
 const method=(r.method||'').replace(/[\s.-]/g,'').toUpperCase();
 // Only the connected culture-method family verified for King County, or explicit EPA 1603.
 if(!/^(SM9213D|EPA1603)/.test(method)||!/^cfu\/100\s*ml$/i.test(r.unit||''))return base;
 if(r.value===null||r.value===undefined||!Number.isFinite(r.value)||r.value<0||String(r.qualifier||'').trim())return {...base,benchmark_status:'indeterminate',benchmark_label:'Not compared — missing or qualified result'};
 return {...base,benchmark_status:r.value>235?'above':r.value===235?'at':'below',benchmark_label:(r.value>235?'Above':r.value===235?'At':'Below')+' EPA reference (235 CFU/100 mL)'};
}
