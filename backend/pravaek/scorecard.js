// Report tables 2–4. Draft practices; point weights and verification remain unresolved.
export const SCORECARD_VERSION='team-draft-2026-10';
export const SCORECARD_TIERS=['Prerequisite','Stewardship','Leadership'];
export const SCORECARD_AREAS=[
 {id:'waste',name:'Waste management',icon:'♻',tiers:[
 ['Use labeled bins for recycling, compost and trash.','Ban single-use plastics.','Require vendors to use reusable or compostable supplies.'],
 ['Set a waste-diversion goal and report progress each year.','Train waste ambassadors to help people sort waste.','Partner with a local hauler who can verify waste handling.'],
 ['Obtain independent zero-waste verification or certification.','Publish a waste audit showing yearly improvements.','Replace single-use event materials with reusable options.']]},
 {id:'energy',name:'Energy efficiency',icon:'☀',tiers:[
 ['Use LED lighting at facilities.','Make carpooling, biking and public transportation easier.'],
 ['Measure a starting carbon footprint.','Set a clear emissions-reduction target.','Carry out an annual facility energy audit.'],
 ['Achieve net-zero operations with independent verification.','Install on-site solar power.']]},
 {id:'quality',name:'Water quality',icon:'≈',tiers:[
 ['Plan and document bacteria testing before, during and after the event. Confirm suitable indicators, methods and timing with your lab and local authority.','Make water-testing results publicly available.','Ban greywater discharge from event boats.'],
 ['Monitor the WaterWise parameter set, including pH, dissolved oxygen, cyanobacteria and turbidity. Confirm the complete list and methods with the team.','Set a routine or seasonal measurement schedule.','Work with local agencies, share results publicly and improve water monitoring together.'],
 ['Fund or lead improvements across the watershed.','Write a water-quality strategy that future seasons can use.','Maintain long-term partnerships with community groups, NGOs and other partners.']]},
 {id:'security',name:'Water security',icon:'◇',tiers:[
 ['Check stormwater and sewage-overflow advisories before the event.','Prevent sewage, fuel and other pollutants from entering the water during and between events.'],
 ['Make a low-water backup plan, including an alternative waterway where feasible.','Coordinate with utilities, agencies or watershed groups on overflow and water-level risks.'],
 ['Write a water-security strategy for future seasons.','Install rainwater harvesting and greywater reuse systems at the regatta.']]},
 {id:'biodiversity',name:'Biodiversity',icon:'❧',tiers:[
 ['Inspect gear and facility surroundings before and after events to help prevent invasive species.','Identify sensitive habitats and avoid them when planning the course.','Post signs explaining which habitats and species to avoid or report.'],
 ['Complete a habitat evaluation using an existing framework and independent verification.','Work with conservation groups on before-and-after site checks and restoration.','Share species findings and relevant data with regional programs.'],
 ['Participate in or fund habitat restoration, such as native planting or shoreline recovery.','Establish a biodiversity monitoring system with independent verification.']]},
 {id:'education',name:'Environmental education',icon:'◎',tiers:[
 ['Share the event’s water-stewardship commitments through signs, flyers or emails.','Choose athletes or schools to represent the event.'],
 ['Track participation in outreach, school visits, ambassador work and cleanups.','Involve athletes and young people in cleanups, monitoring or learning activities.'],
 ['Use the R4HW Athlete Ambassador Framework or establish an athlete ambassador program.','Partner with schools and universities on water-stewardship projects.']]}
];
export function scorecardTasks(){return SCORECARD_AREAS.flatMap(a=>a.tiers.flatMap((items,i)=>items.map((text,j)=>({id:a.id+'-'+(i+1)+'-'+(j+1),area:a.id,tier:i+1,text}))));}
export function scorecardProgress(steps={}){return SCORECARD_AREAS.map(a=>{const tasks=scorecardTasks().filter(t=>t.area===a.id),foundation=tasks.filter(t=>t.tier===1),ready=foundation.every(t=>steps[t.id]?.done===true);return {id:a.id,ready,tiers:[1,2,3].map(tier=>({tier,total:tasks.filter(t=>t.tier===tier).length,done:tasks.filter(t=>t.tier===tier&&steps[t.id]?.done===true).length,eligible:tier===1||ready}))};});}
