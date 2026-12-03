import {clubStatus} from './status.js';
import {publicClubStatus,matchedAdvisory,matchedPublicBacteria,matchedCityBacteria,matchedCoastalStatus} from './public-matches.js';
// One evaluator for the website and read-only mobile API. No separate app thresholds.
export function resolveSharedStatus(club,{platform={},conditions=null,bacteria=null,sources=[],rain}={},now=Date.now()){
 const selection=platform.publicSelections?.find(s=>s.clubId===club.id);
 let advisory=matchedAdvisory(club,conditions,now);
 if(selection?.action==='flag'&&advisory?.tone==='green')advisory=null;
 let status=clubStatus(club,{results:(platform.results||[]).filter(r=>r.clubId===club.id),hazards:(platform.hazards||[]).filter(r=>r.clubId===club.id),rain:rain||platform.weatherRain?.[club.id]},now);
 for(const candidate of [platform.privateStatuses?.[club.id],matchedCoastalStatus(club,sources,selection,now),matchedCityBacteria(club,sources,selection,now),matchedPublicBacteria(club,bacteria,selection,now),advisory])status=publicClubStatus(status,candidate);
 return status;
}
