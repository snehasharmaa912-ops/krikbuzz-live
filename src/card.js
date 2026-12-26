export function winProb(s){
  if(!s?.target)return null;
  const need=s.target-s.runs,left=120-((s.over-1)*6+s.legal);
  if(need<=0)return 100;
  if(left<=0||s.wickets>=10)return 0;
  return Math.round(100/(1+Math.exp(need*6/left-(9-s.wickets*.7))));
}
export function card(balls,state){
  const bat={},bowl={},overs={};
  for(const b of balls){
    const p=bat[b.batter]??={name:b.batter,runs:0,balls:0,fours:0,sixes:0,out:false};
    const w=bowl[b.bowler]??={name:b.bowler,balls:0,runs:0,wickets:0};
    p.runs+=b.runs;w.runs+=b.total;
    if(b.extra!=='wide')p.balls++;
    if(!b.extra)w.balls++;
    if(b.runs===4)p.fours++;if(b.runs===6)p.sixes++;
    if(b.wicket){p.out=true;w.wickets++;}
    overs[b.over]=(overs[b.over]||0)+b.total;
  }
  return{batting:Object.values(bat),bowling:Object.values(bowl),overs:Object.values(overs),target:state?.target||null,win:winProb(state)};
}
