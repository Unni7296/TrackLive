// TrackLive backend - holds the RailCore key server-side, never in the app.
// Run: RAILCORE_KEY=your_key node server.js   (key stays on your server)
const http = require('http');
const fs = require('fs');
const path = require('path');

const KEY = process.env.RAILCORE_KEY;
const PORT = process.env.PORT || 3000;

// Ernakulam Town -> Kollam section, station order with km from Ernakulam Town
const SECTION = [
  ['ERN','Ernakulam Town',0],['TRTR','Tripunithura',9],['PVRD','Piravom Road',29],
  ['ETM','Ettumanoor',51],['KTYM','Kottayam',61],['CGY','Changanassery',79],
  ['TRVL','Thiruvalla',89],['CNGR','Chengannur',99],['MVLK','Mavelikara',108],
  ['KYJ','Kayamkulam Jn',118],['KPY','Karunagappally',136],['PRND','Perinad',148],
  ['QLN','Kollam Jn',156],
];
const ORDER = Object.fromEntries(SECTION.map((s,i)=>[s[0],i]));
const KM = Object.fromEntries(SECTION.map(s=>[s[0],s[2]]));
// Stations south of Kollam / north of Ernakulam, for direction detection
const SOUTH = new Set(['QLN','TVC','TVCN','CAPE','TN','RMM','KIK']);
const cache = new Map();
const ICON512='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';
const ICON192='iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAIAAADdvvtQAAAED0lEQVR4nO3dsY5MURzH8VnR6bwAoRGVgi1EopHtRafwBCJaHoBW4QkUOtFvp0WhEg2JxCMIjYRiNpttRm7u75yd85/7+XSyu9dJ7jf/M2POXnvnzl9cwVxntr0AahMQEQERERARAREREBEBEREQEQERERARAREREBEBEREQkbPbXkBjV67fPvnHLx/fbWslxwZcUkMmEBEBEREQEQERERARAREREBEBEREQkb0qv1h44cqNbS/hVH3/8mHbS5jEBCIiICJltrCJBvzkcsAlNWQCEREQEQERERARAREpeaT12uPPU7/z1sYvfXpxtc1qlq1YQNPTmXgpGYUqbWEN6+l6zUUpE1C/O62hRJmAGFONgHoPCUNothoBMSwBESn2Nv7Ym4d7yY/fe/m31UoWzgQiIiAiVbew5vqduf7989eMv8iZaBZBQERsYUf6bRnORMNGAiIiICICIiIgIlXfhfkwaxAmEBEBEREQEQERERCRqu/CBvR9/8mk79u/uekrF94/b7aa0yKgBqamM+06tTKyhaVa1dPvgl0JKNLpZhdqSEBEBDRf1zlRZQh5EX1kaQ8yb8UEImICtfTn9YPZP3v2/quGKzk1Ajoy51D9/p0OCynGFkZEQEQERERARGoE1PthvB72O1uNgBhWmYD6DQnjJ1EmoFWfO62eULF/SFzf7yZP5ZVOE8UCWvvPvd/tZ6kMqGRAwyr6eVai0msgBiQgIgIiIiAiAiIiICJl3sZPPPQ+77HwzGYCEREQkTJb2MlD75cP7+YX/HrwNr2EQ/WFAlprks7JSzXIaNkqbWEN6+l6zUUpE1C/O62hRJmAGFONgHoPCUNothoBMSwBESn2Nv7Y4aVnyY8ffHvaaiULZwIREdB8XZ/HW+VhvwIiIqBIpzlRZfysBJRrfrML1bOq+y5sKOtbnj+Yt1Y6awJqZtPt3+1flrWFETGBjvQ7PT3vmPacp8ZugwlEREBEqm5hzT/M6rdleBENGwmIiICICIiIgIgIiIiAiAiIiICICIiIgIgIiIiAiAiIiICICIiIgIhUPZHYnEP185hARGoE1PthvH8e/eh6/R1mC1utOu8XDtUPod8Q8qzxRJmAVn3utHpCxbaw9f0e5f/KoFxAa/+597v9gmNAlbYwBiQgIgIiIiAiAiIiICICIiIgIgIiIiAiAiIiICICIrJ37vzFba9hkn6H3sfkUD2LICAiZbawiQY8UDbgkhoygYgIiIiAiAiIiICICIiIgIgIiIiAiAiIiICICIiIgIgIiIiAiAiISJkDZc5Ej8kEIiIgImW2sIkGPIA84JIaMoGICIiIgIgIiIiAiOzauzBOmQlEREBEBEREQEQERERARAREREBEBEREQEQERERARARE5B+t3skza9tl6QAAAABJRU5ErkJggg==';


async function board(code){
  const hit = cache.get(code);
  if (hit && Date.now()-hit.at < 60000) return hit.data;
  const r = await fetch(`https://ir.railcore.tech/v1/stations/${code}/live`, {
    headers:{'X-RailCore-Key':KEY,'Accept':'application/json','User-Agent':'TrackLive/0.1'}
  });
  if(!r.ok) throw new Error(`RailCore ${r.status} for ${code}`);
  const data = (await r.json()).data.trains;
  cache.set(code,{at:Date.now(),data});
  return data;
}

function direction(t){
  // southbound = heading toward Kollam/Trivandrum side
  if (SOUTH.has(t.destination_station_code)) return 'south';
  if (SOUTH.has(t.source_station_code)) return 'north';
  const a=ORDER[t.source_station_code], b=ORDER[t.destination_station_code];
  if(a!==undefined && b!==undefined) return b>a?'south':'north';
  return 'south';
}

async function section(myTrain){
  if(!KEY) throw new Error('RAILCORE_KEY not set on server');
  const boards = await Promise.all(['ERN','KTYM','QLN'].map(board));
  const seen = new Map();
  boards.flat().forEach(t=>seen.set(t.train_number,t));
  const trains = [...seen.values()]
    .filter(t=>ORDER[t.current_station_code]!==undefined && t.status!=='NOT_STARTED')
    .map(t=>({
      number:t.train_number, name:t.extended_train_name||t.train_name,
      from:t.source_station_code, to:t.destination_station_code,
      at:t.current_station_code, km:KM[t.current_station_code],
      status:t.status, delay:t.arrival_delay_minutes??0,
      platform:t.platform_number||null, direction:direction(t),
      eta:t.estimated_arrival||null, reported:t.last_reported_at||null,
    }))
    .sort((a,b)=>a.km-b.km);
  const mine = trains.find(t=>t.number===myTrain) || null;
  if(mine){
    trains.forEach(t=>{
      if(t===mine) t.relation='my';
      else if(t.direction!==mine.direction) t.relation='crossing';
      else {
        const ahead = mine.direction==='south' ? t.km>mine.km : t.km<mine.km;
        t.relation = ahead?'ahead':'behind';
      }
      t.gap_km = Math.abs(t.km-mine.km);
    });
  }
  return { section:'Ernakulam Town - Kollam', stations:SECTION.map(([code,name,km])=>({code,name,km})),
           my_train:mine, trains, updated_at:new Date().toISOString() };
}


async function trainLive(num){
  const key='train:'+num, hit=cache.get(key);
  if(hit && Date.now()-hit.at<60000) return hit.data;
  const ist=new Date(Date.now()+5.5*3600*1000);
  for(let back=0;back<2;back++){
    const d=new Date(ist-back*86400000).toISOString().slice(0,10);
    const r=await fetch(`https://ir.railcore.tech/v1/trains/${num}/live?date=${d}`,{headers:{'X-RailCore-Key':KEY,'Accept':'application/json','User-Agent':'TrackLive/0.1'}});
    if(r.ok){ const data=(await r.json()).data;
      if(data && data.stations && data.stations.length && data.status!=='NOT_STARTED'){ cache.set(key,{at:Date.now(),data}); return data; }
      if(back===1 && data){ cache.set(key,{at:Date.now(),data}); return data; }
    }
  }
  throw new Error('Train not found or not running today');
}

async function track(num){
  if(!KEY) throw new Error('RAILCORE_KEY not set on server');
  const me=await trainLive(num);
  const route=me.stations.filter(s=>s.is_stopping!==false);
  const idx=Object.fromEntries(route.map((s,i)=>[s.station_code,i]));
  const kmOf=Object.fromEntries(route.map(s=>[s.station_code,s.distance_km]));
  const myKm=me.distance_covered_km??0;
  const nextI=route.findIndex(s=>!s.has_departed);
  const around=[nextI-1,nextI,nextI+1,nextI+2].filter(i=>i>=0&&i<route.length);
  const codes=[...new Set(around.map(i=>route[i].station_code))];
  const boards=await Promise.all(codes.map(c=>board(c).catch(()=>[])));
  const seen=new Map(); boards.flat().forEach(x=>{ if(x.train_number!==num) seen.set(x.train_number,x); });
  const trains=[];
  for(const x of seen.values()){
    if(x.status==='NOT_STARTED') continue;
    const cur=idx[x.current_station_code];
    if(cur===undefined) continue;
    const src=idx[x.source_station_code], dst=idx[x.destination_station_code];
    let same;
    if(src!==undefined&&dst!==undefined) same=dst>src;
    else if(dst!==undefined) same=dst>cur;
    else if(src!==undefined) same=cur>src;
    else continue;
    const km=kmOf[x.current_station_code];
    if(Math.abs(km-myKm)>250) continue;
    trains.push({number:x.train_number,name:x.extended_train_name||x.train_name,from:x.source_station_code,to:x.destination_station_code,
      at:x.current_station_code,km:Math.round(km),gap_km:Math.round(Math.abs(km-myKm)),delay:x.arrival_delay_minutes??0,
      platform:x.platform_number||null,status:x.status,eta:x.estimated_arrival||null,
      relation:!same?'crossing':(km>myKm?'ahead':'behind')});
  }
  trains.sort((a,b)=>a.gap_km-b.gap_km);
  return {my_train:{number:me.train_number,name:me.train_name,status:me.status,delay:me.delay_minutes,
      at:me.current_station_name,next:me.next_stop?me.next_stop.station_name:null,km:Math.round(myKm),
      total_km:me.total_distance_km,speed:me.speed_kmph,eta_destination:me.eta_destination_at},
    route:route.map(s=>({code:s.station_code,name:s.station_name,km:s.distance_km,departed:!!s.has_departed})),
    trains:trains.slice(0,40),updated_at:new Date().toISOString(),
    disclaimer:'Live times are estimates. Not affiliated with Indian Railways or IRCTC. Please confirm at the station.'};
}


async function between(from,to){
  if(!KEY) throw new Error('RAILCORE_KEY not set on server');
  const [a,b]=await Promise.all([board(from),board(to)]);
  const atB=new Map(b.map(x=>[x.train_number,x]));
  const trains=[];
  for(const x of a){
    const y=atB.get(x.train_number); if(!y) continue;
    if(x.status==='NOT_STARTED') continue;
    // Direction from -> to: train reaches 'to' after 'from' in its schedule
    const tFrom=x.estimated_arrival||x.estimated_departure, tTo=y.estimated_arrival||y.estimated_departure;
    if(!tFrom||!tTo||new Date(tTo)<=new Date(tFrom)) continue;
    trains.push({number:x.train_number,name:x.extended_train_name||x.train_name,
      from:x.source_station_code,to:x.destination_station_code,at:x.current_station_code,
      status:x.status,delay:x.arrival_delay_minutes??0,platform:y.platform_number||null,
      eta_from:tFrom,eta_to:tTo,reported:x.last_reported_at||null});
  }
  trains.sort((p,q)=>new Date(p.eta_to)-new Date(q.eta_to));
  return {from,to,trains,updated_at:new Date().toISOString(),
    disclaimer:'Live times are estimates. Not affiliated with Indian Railways or IRCTC. Please confirm at the station.'};
}

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url,'http://x');
  if(url.pathname==='/icon-512.png'||url.pathname==='/icon-192.png'){ res.writeHead(200,{'Content-Type':'image/png'}); res.end(Buffer.from(url.pathname.includes('512')?ICON512:ICON192,'base64')); return; }
  if(url.pathname==='/api/between'){
    try{ const data=await between((url.searchParams.get('from')||'').toUpperCase().replace(/[^A-Z]/g,''),(url.searchParams.get('to')||'').toUpperCase().replace(/[^A-Z]/g,''));
      res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify(data));
    }catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({error:e.message})); }
    return;
  }
  if(url.pathname==='/api/track'){
    try{ const data=await track((url.searchParams.get('train')||'').replace(/\D/g,''));
      res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify(data));
    }catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({error:e.message})); }
    return;
  }
  if(url.pathname==='/api/section'){
    try{
      const data = await section(url.searchParams.get('train')||'66321');
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    }catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({error:e.message})); }
    return;
  }
  const file = url.pathname==='/'?'index.html':url.pathname.slice(1);
  const full = path.join(__dirname,'public',file);
  if(fs.existsSync(full)){ const types={'.html':'text/html','.json':'application/json','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml'}; res.writeHead(200,{'Content-Type':types[path.extname(full)]||'application/octet-stream'}); res.end(fs.readFileSync(full)); }
  else { res.writeHead(404); res.end('Not found'); }
});
server.listen(PORT,()=>console.log(`TrackLive on http://localhost:${PORT}`));
