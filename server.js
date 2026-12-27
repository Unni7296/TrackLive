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

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url,'http://x');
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
