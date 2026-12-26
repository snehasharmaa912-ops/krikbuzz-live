export const BAT=['Arjun','Kabir','Vihaan','Rehan','Ishaan','Dev','Aditya','Nikhil','Sameer','Yash','Om'];
export const BOWL=['Zaid','Harsh','Manav','Pranav','Tarun'];
export const start=(innings=1)=>({innings,over:1,legal:0,runs:0,wickets:0,striker:0,other:1,next:2,overRuns:0,rr:0});
export const done=s=>s.wickets>=10||(s.target>0&&s.runs>=s.target)||(s.over===20&&s.legal===6);
export function play(prev,r=Math.random){
  let s=!prev?start():done(prev)?{...start(prev.innings+1),target:prev.innings%2?prev.runs+1:0}:{...prev};
  if(s.legal===6){s.over++;s.legal=0;s.overRuns=0;[s.striker,s.other]=[s.other,s.striker];}
  const x=r();
  const extra=x<.03?'wide':x<.05?'noball':null;
  const wicket=!extra&&x>.95;
  const runs=extra||wicket?0:[0,0,0,1,1,1,1,2,2,3,4,4,6][Math.floor(r()*13)];
  const total=runs+(extra?1:0);
  const b={innings:s.innings,over:s.over,batter:BAT[s.striker],bowler:BOWL[(s.over-1)%5],runs,extra,wicket,total};
  if(!extra)s.legal++;
  b.ball=s.legal;s.runs+=total;s.overRuns+=total;
  if(wicket){s.wickets++;s.striker=s.next++;}
  else if(runs%2)[s.striker,s.other]=[s.other,s.striker];
  const balls=(s.over-1)*6+s.legal;
  s.rr=balls?+(s.runs*6/balls).toFixed(2):0;
  b.overDone=s.legal===6||done(s);b.state=s;
  return b;
}
export function nextOver(s){
  if(!s)return{innings:1,over:1};
  return done(s)||s.over===20?{innings:s.innings+1,over:1}:{innings:s.innings,over:s.over+1};
}
export const BUCKETS=['0-5','6-10','11+'];
export function points(pick,runs){
  const d=Math.abs(BUCKETS.indexOf(pick)-(runs<=5?0:runs<=10?1:2));
  return d===0?10:d===1?3:0;
}
