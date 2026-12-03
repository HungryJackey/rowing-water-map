export const DCWATER_URL='https://www.dcwater.com/water-quality-monitoring';
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim();
const expected=['Sample Date','Old Anglers Inn (upstream of collapse)','Near Drainage Channel @ Overflow (Swainson Island)',"Between Minnie's Island and north shore of Potomac River","South Side of Minnie's Island",'Sycamore Island','Lock 6'];
export function parseDCWater(html){
 const table=html.match(/<table\b[^>]*class="[^"]*\bEColiTable\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i)?.[1];
 if(!table||!clean(table).includes('E. Coli (MPN/100 ml)'))throw new Error('DC Water table or units changed');
 const heads=[...table.matchAll(/<th\b[^>]*class="SubHeader"[^>]*>([\s\S]*?)<\/th>/gi)].map(m=>clean(m[1]));
 if(JSON.stringify(heads)!==JSON.stringify(expected))throw new Error('DC Water station columns changed');
 const referenceVerified=clean(html).includes('swimming is not recommended when E. coli levels exceed 410 MPN/100 mL');
 const body=table.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1];if(!body)throw new Error('DC Water results missing');
 const rows=[];for(const match of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)){
 const cells=[...match[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>clean(m[1]));
 if(cells.length!==8||cells[7])throw new Error('DC Water row shape changed');const d=cells[0].match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!d)throw new Error('DC Water date missing');
 const sampled_on=`${d[3]}-${d[1].padStart(2,'0')}-${d[2].padStart(2,'0')}`;
 for(let i=1;i<=6;i++){const cell=cells[i],m=cell.match(/^(<?|>?)\s*(\d+(?:\.\d+)?)$/);if(!m&&!/^(Not sampled|N\/A|)$/i.test(cell))throw new Error('DC Water value changed');
 rows.push({site_id:'potomac',source_id:'potomac_dcwater',station_id:'DCWATER-'+i,station:heads[i],latitude:null,longitude:null,location_basis:'Regional Maryland sampling location; exact coordinates not supplied by this table. Not a measurement at National Harbor or Thompson Boat Center.',kind:'bacteria',parameter:'E. coli',value:m?Number(m[2]):null,unit:'MPN/100 mL',qualifier:m?m[1]:cell||'Not sampled',method:'Not included in this source’s published data',sampled_on,depth_m:null,record_id:'DCWATER-'+i+':'+sampled_on,source_reference:referenceVerified?410:null});}
 }if(!rows.length)throw new Error('DC Water table empty');return rows;
}
