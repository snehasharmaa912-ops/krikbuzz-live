import express from 'express';import http from 'http';import pg from 'pg';
import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import {WebSocketServer} from 'ws';
import Redis from 'ioredis';import webpush from 'web-push';
import {card} from './card.js';
import {done,play,nextOver,points,BUCKETS} from './game.js';
import {llm,template,abusive,answer} from './ai.js';
const {DATABASE_URL,JWT_SECRET,ADMIN_EMAIL,ADMIN_PASSWORD,PORT=3000}=process.env;
if(!DATABASE_URL||!JWT_SECRET)throw Error('Set DATABASE_URL and JWT_SECRET');
const pool=new pg.Pool({connectionString:DATABASE_URL});
const q=async(s,p)=>(await pool.query(s,p)).rows;
await q(`create table if not exists users(id serial primary key,email text unique not null,name text not null,hash text not null,role text not null default 'fan');
create table if not exists balls(match_id text,seq int,data jsonb not null,primary key(match_id,seq));
create table if not exists preds(user_id int references users,match_id text,innings int,over int,bucket text,points int,primary key(user_id,match_id,innings,over));
create table if not exists chat(id serial primary key,match_id text,user_id int references users,text text,at timestamptz default now())`);
if(ADMIN_EMAIL&&ADMIN_PASSWORD)await q(`insert into users(email,name,hash,role) values($1,'Admin',$2,'admin') on conflict(email) do update set role='admin',hash=$2`,[ADMIN_EMAIL.toLowerCase(),await bcrypt.hash(ADMIN_PASSWORD,10)]);
const M='demo';
let [last]=await q('select data from balls where match_id=$1 order by seq desc limit 1',[M]);
let seq=last?.data.seq||0,state=last?.data.state||null;
const since=(n)=>q('select data from balls where match_id=$1 and seq>$2 order by seq',[M,n]).then(r=>r.map(x=>x.data));
const clients=new Set();
const {REDIS_URL,SIMULATOR,VAPID_PUBLIC,VAPID_PRIVATE}=process.env;
const leader=SIMULATOR!=='off'; // exactly one instance bowls
const pub=REDIS_URL&&new Redis(REDIS_URL),sub=REDIS_URL&&new Redis(REDIS_URL);
if(sub){sub.subscribe('live');sub.on('message',(_,s)=>{const m=JSON.parse(s);if(!leader&&m.type==='ball'){seq=m.seq;state=m.state;}deliver(m);});}
const send=msg=>pub?pub.publish('live',JSON.stringify(msg)).catch(console.error):deliver(msg);
const push=VAPID_PUBLIC&&VAPID_PRIVATE;
if(push)webpush.setVapidDetails(`mailto:${ADMIN_EMAIL||'admin@example.com'}`,VAPID_PUBLIC,VAPID_PRIVATE);
await q('create table if not exists subs(endpoint text primary key,data jsonb not null)');
async function notify(b){
  for(const s of await q('select * from subs'))webpush.sendNotification(s.data,`Wicket! ${b.batter} out. ${b.state.runs}/${b.state.wickets}`)
    .catch(e=>[404,410].includes(e.statusCode)&&q('delete from subs where endpoint=$1',[s.endpoint]));
}
function deliver(msg){const s=JSON.stringify(msg);for(const c of clients){if(c.buffer)c.buffer.push(msg);else if(c.ws.readyState===1)c.ws.send(s);}}

// One queue, so the timer and /simulate can never create the same seq.
let queue=Promise.resolve();
const tick=()=>(queue=queue.catch(()=>{}).then(async()=>{
  const b=play(state);
  Object.assign(b,{type:'ball',seq:seq+1});b.commentary=template(b);
  await q('insert into balls values($1,$2,$3)',[M,b.seq,b]);
  seq=b.seq;state=b.state;send(b);
  if(b.overDone){
    const ps=await q('select user_id,bucket from preds where match_id=$1 and innings=$2 and over=$3',[M,b.innings,b.over]);
    for(const p of ps)await q('update preds set points=$1 where user_id=$2 and match_id=$3 and innings=$4 and over=$5',[points(p.bucket,state.overRuns),p.user_id,M,b.innings,b.over]);
    send({type:'leaderboard'});
  }
  commentate(b); // not awaited: never blocks the feed
  if(b.wicket&&push)notify(b).catch(console.error);
  if(done(state))summarise(b).catch(console.error);
  return b;
}));
async function commentate(b){
  const {state:_,commentary,type,...data}=b;
  const text=await llm('Write one short, lively cricket commentary line using ONLY facts in this JSON. Add no statistics, scores or history.',JSON.stringify(data));
  if(!text)return;
  await q(`update balls set data=jsonb_set(data,'{commentary}',to_jsonb($1::text)) where match_id=$2 and seq=$3`,[text,M,b.seq]).then(()=>send({type:'commentary',seq:b.seq,text})).catch(console.error);
}
async function facts(){
  if(!state)return{};
  const balls=await q(`select data from balls where match_id=$1 and (data->>'innings')::int=$2`,[M,state.innings]).then(r=>r.map(x=>x.data));
  const top=(who,val)=>{const t={};for(const b of balls)t[b[who]]=(t[b[who]]||0)+val(b);const max=Math.max(...Object.values(t));return{max,names:Object.keys(t).filter(n=>t[n]===max).join(', ')};};
  const bat=top('batter',b=>b.runs),bowl=top('bowler',b=>+b.wicket);
  return{score:`${state.runs}/${state.wickets} after ${state.legal===6?state.over:`${state.over-1}.${state.legal}`} overs.`,
    run_rate:`The run rate is ${state.rr}.`,
    top_scorer:`Top scorer this innings: ${bat.names} with ${bat.max}.`,
    top_bowler:bowl.max?`Most wickets this innings: ${bowl.names} with ${bowl.max}.`:'No wickets yet this innings.',
    sixes:`Sixes this innings: ${balls.filter(b=>b.runs===6).length}.`,
    fours:`Fours this innings: ${balls.filter(b=>b.runs===4).length}.`};
}

// Highlights are computed by code; the model adds one headline and may not use numbers.
async function summarise(b){
  const x=await facts(),highlights=[x.top_scorer,x.top_bowler,x.sixes];
  const t=await llm('Write one short headline for this cricket innings. Do not use any numbers, in digits or words.',highlights.join(' '));
  const summary={innings:b.innings,score:x.score,headline:t&&!/\d/.test(t)?t:'Innings complete',highlights};
  await q('update balls set data=jsonb_set(data,\'{summary}\',$1::jsonb) where match_id=$2 and seq=$3',[JSON.stringify(summary),M,b.seq]);
  send({type:'summary',...summary});
}

const app=express();let seen=Date.now();app.use('/api/matches',(a,b,n)=>{seen=Date.now();n();});let seen=Date.now();app.use('/api/matches',(a,b,n)=>{seen=Date.now();n();});let seen=Date.now();app.use('/api/matches',(a,b,n)=>{seen=Date.now();n();});app.use(express.json({limit:'10kb'}));app.use(express.static('public'));
const h=f=>(req,res,next)=>f(req,res).catch(next);
const fail=(res,code,error)=>res.status(code).json({error});
const auth=(req,res,next)=>{try{req.user=jwt.verify(req.headers.authorization?.split(' ')[1],JWT_SECRET);next();}catch{fail(res,401,'Please log in');}};
const session=u=>({token:jwt.sign({id:u.id,name:u.name,role:u.role},JWT_SECRET,{expiresIn:'7d'}),user:{id:u.id,email:u.email,name:u.name,role:u.role}});
app.get('/api/health',(req,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',h(async(req,res)=>{
  const {email,password,name}=req.body;
  if(![email,password,name].every(v=>typeof v==='string'&&v.trim())||password.length<6)return fail(res,400,'Name, email and a 6+ character password are required');
  const [u]=await q('insert into users(email,name,hash) values($1,$2,$3) on conflict do nothing returning *',[email.toLowerCase(),name.slice(0,30),await bcrypt.hash(password,10)]);
  u?res.status(201).json(session(u)):fail(res,409,'Email already registered');
}));
app.post('/api/auth/login',h(async(req,res)=>{
  const [u]=await q('select * from users where email=$1',[String(req.body.email).toLowerCase()]);
  u&&await bcrypt.compare(String(req.body.password),u.hash)?res.json(session(u)):fail(res,401,'Wrong email or password');
}));
app.get('/api/matches',(req,res)=>res.json({matches:[{id:M,title:'Mumbai Mavericks (demo)',status:'live',seq,state,nextOver:nextOver(state)}]}));
app.param('id',(req,res,next,id)=>id===M?next():fail(res,404,'Match not found'));
app.get('/api/matches/:id/balls',h(async(req,res)=>res.json({balls:await since(parseInt(req.query.since)||0)})));
app.post('/api/matches/:id/predictions',auth,h(async(req,res)=>{
  const {innings,over,bucket}=req.body,n=nextOver(state);
  if(!BUCKETS.includes(bucket))return fail(res,400,'Bucket must be 0-5, 6-10 or 11+');
  if(innings!==n.innings||over!==n.over)return fail(res,409,`Locked. You can predict innings ${n.innings}, over ${n.over}`);
  const [p]=await q('insert into preds(user_id,match_id,innings,over,bucket) values($1,$2,$3,$4,$5) on conflict do nothing returning *',[req.user.id,M,innings,over,bucket]);
  p?res.status(201).json(p):fail(res,409,'You already predicted this over');
}));
app.get('/api/matches/:id/leaderboard',h(async(req,res)=>res.json({leaderboard:await q('select u.name,coalesce(sum(p.points),0)::int points from preds p join users u on u.id=p.user_id where match_id=$1 group by u.id order by points desc,u.name limit 20',[M])})));
const limiter=(max,what)=>{const hits=new Map();return(req,res,next)=>{const now=Date.now(),a=(hits.get(req.user.id)||[]).filter(t=>now-t<10000);if(a.length>=max)return fail(res,429,`Slow down: ${max} ${what} per 10 seconds`);hits.set(req.user.id,[...a,now]);next();};};
const limit=limiter(5,'messages'),reactLimit=limiter(10,'reactions'),askLimit=limiter(5,'questions');
app.get('/api/matches/:id/chat',h(async(req,res)=>res.json({messages:(await q('select c.text,u.name from chat c join users u on u.id=c.user_id where match_id=$1 order by c.id desc limit 30',[M])).reverse()})));
app.post('/api/matches/:id/chat',auth,limit,h(async(req,res)=>{
  const text=String(req.body.text||'').trim();
  if(!text||text.length>300)return fail(res,400,'Write 1 to 300 characters');
  if(await abusive(text))return fail(res,422,'Message blocked as abusive');
  await q('insert into chat(match_id,user_id,text) values($1,$2,$3)',[M,req.user.id,text]);
  send({type:'chat',name:req.user.name,text});res.status(201).json({ok:true});
}));
app.post('/api/matches/:id/ask',auth,askLimit,h(async(req,res)=>res.json({answer:await answer(String(req.body.question||'').slice(0,300),await facts())})));
app.post('/api/matches/:id/simulate',auth,h(async(req,res)=>req.user.role!=='admin'?fail(res,403,'Admins only'):leader?res.json(await tick()):fail(res,409,'Use the simulator instance')));
const admin=(req,res,next)=>req.user.role==='admin'?next():fail(res,403,'Admins only');
app.get('/api/matches/:id/card',h(async(req,res)=>{
  const balls=state?await q(`select data from balls where match_id=$1 and (data->>'innings')::int=$2 order by seq`,[M,state.innings]):[];
  res.json(card(balls.map(x=>x.data),state));
}));
app.post('/api/matches/:id/react',auth,reactLimit,(req,res)=>{
  if(!['🔥','👏','😮','😢'].includes(req.body.emoji))return fail(res,400,'Unknown reaction');
  send({type:'react',emoji:req.body.emoji});res.json({ok:true});
});
app.get('/api/push/key',(req,res)=>res.json({key:push?VAPID_PUBLIC:null}));
app.post('/api/push/subscribe',auth,h(async(req,res)=>{
  let host='';try{const u=new URL(req.body.endpoint);if(u.protocol==='https:')host=u.hostname;}catch{}
  if(!/(\.googleapis\.com|\.mozilla\.com|\.apple\.com|\.windows\.com)$/.test(host))return fail(res,400,'Unsupported push service');
  await q('insert into subs values($1,$2) on conflict do nothing',[req.body.endpoint,req.body]);res.json({ok:true});
}));
app.get('/api/admin/stats',auth,admin,h(async(req,res)=>res.json((await q('select (select count(*) from users)::int users,(select count(*) from preds)::int predictions'))[0]&&{...(await q('select (select count(*) from users)::int users,(select count(*) from preds)::int predictions'))[0],connectedHere:clients.size})));
app.delete('/api/admin/chat/last',auth,admin,h(async(req,res)=>{await q('delete from chat where id=(select max(id) from chat)');send({type:'clear'});res.json({ok:true});}));
app.use((e,req,res,next)=>{console.error(e);fail(res,e.status||500,'Something went wrong');});

const server=http.createServer(app);
new WebSocketServer({server,path:'/ws'}).on('connection',async(ws,req)=>{
  const u=new URL(req.url,'http://x');
  if(u.searchParams.get('matchId')!==M)return ws.close(1008,'Unknown match');
  const c={ws,buffer:[]};clients.add(c);ws.on('close',()=>clients.delete(c));ws.on('error',()=>{});
  try{
    let top=parseInt(u.searchParams.get('since'))||0;
    for(const b of await since(top)){ws.send(JSON.stringify(b));top=b.seq;}
    // flush what arrived during the database read, without duplicates
    for(const m of c.buffer)if(m.type!=='ball'||m.seq>top)ws.send(JSON.stringify(m));
    c.buffer=null;
  }catch{ws.close(1011);}
});
server.listen(PORT,()=>console.log('listening',PORT));
if(leader)(async function loop(){if(clients.size||Date.now()-seen<60000)if(clients.size||Date.now()-seen<60000)if(clients.size||Date.now()-seen<60000)await tick().catch(console.error);setTimeout(loop,2500);})();
