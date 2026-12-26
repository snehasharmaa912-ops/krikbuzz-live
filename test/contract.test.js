import test from 'node:test';import assert from 'node:assert';
const base=process.env.BASE_URL,opt={skip:!base&&'set BASE_URL to run'};
const req=async(path,body,token)=>{
  const r=await fetch(base+path,body?{method:'POST',headers:{'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token})},body:JSON.stringify(body)}:{});
  return{status:r.status,body:await r.json()};
};
test('API contract',opt,async()=>{
  assert.deepEqual((await req('/api/health')).body,{status:'ok'});
  assert.ok(Array.isArray((await req('/api/matches/demo/card')).body.batting));
  assert.equal((await req('/api/matches/nope/balls')).status,404);
  const email=`t${Date.now()}@test.dev`,password='secret123',m='/api/matches/demo';
  await req('/api/auth/signup',{email,password,name:'Tester'});
  const {token,user}=(await req('/api/auth/login',{email,password})).body;
  assert.equal(user.role,'fan');
  assert.equal((await req(m+'/simulate',{},token)).status,403);
  assert.equal((await req(m+'/chat',{text:'hi'})).status,401);
  const {balls}=(await req(m+'/balls?since=0')).body;
  balls.slice(1).forEach((b,i)=>assert.equal(b.seq,balls[i].seq+1));
  const {nextOver}=(await req('/api/matches')).body.matches[0];
  const pick={...nextOver,bucket:'6-10'};
  assert.equal((await req(m+'/predictions',pick,token)).status,201);
  assert.equal((await req(m+'/predictions',pick,token)).status,409);
  assert.equal((await req(m+'/chat',{text:'you bastard'},token)).status,422);
  assert.ok((await req(m+'/ask',{question:'Who is the top scorer?'},token)).body.answer);
});
