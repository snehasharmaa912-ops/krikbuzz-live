import WebSocket from 'ws';
const url=(process.argv[2]||'http://localhost:3000').replace(/^http/,'ws'),seen=new Map();
const {matches}=await (await fetch(url.replace(/^ws/,'http')+'/api/matches')).json();
for(let i=0;i<50;i++)new WebSocket(`${url}/ws?matchId=demo&since=${matches[0].seq}`).on('message',d=>{const m=JSON.parse(d);if(m.type==='ball')(seen.get(m.seq)||seen.set(m.seq,[]).get(m.seq)).push(Date.now())});
setTimeout(()=>{for(const [s,t] of seen)console.log(s,`${t.length}/50`,`spread ${Math.max(...t)-Math.min(...t)}ms`);process.exit()},15000);
