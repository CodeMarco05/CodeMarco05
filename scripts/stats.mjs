// Draws the streak card: node scripts/stats.mjs <outDir>
// Uses GITHUB_TOKEN if set, otherwise the logged-in `gh` CLI.
import {writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

const login=process.env.GITHUB_USER||'CodeMarco05';

async function gql(query){
  let json;
  if(process.env.GITHUB_TOKEN){
    const res=await fetch('https://api.github.com/graphql',{method:'POST',
      headers:{authorization:`bearer ${process.env.GITHUB_TOKEN}`,'user-agent':'readme-stats'},
      body:JSON.stringify({query})});
    json=await res.json();
  }else json=JSON.parse(execFileSync('gh',['api','graphql','-f',`query=${query}`],{encoding:'utf8'}));
  if(!json.data?.user) throw new Error(JSON.stringify(json));
  return json.data.user;
}

const now=new Date();
const first=new Date((await gql(`{user(login:"${login}"){createdAt}}`)).createdAt).getUTCFullYear();
let total=0; const days=[];
for(let y=first;y<=now.getUTCFullYear();y++){
  const to=y===now.getUTCFullYear()?now.toISOString():`${y}-12-31T23:59:59Z`;
  const cal=(await gql(`{user(login:"${login}"){contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${to}"){contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`))
    .contributionsCollection.contributionCalendar;
  total+=cal.totalContributions;
  days.push(...cal.weeks.flatMap(w=>w.contributionDays));
}

let run={n:0}, best={n:0};
days.forEach((d,i)=>{
  if(d.contributionCount){ run={n:run.n+1,from:run.n?run.from:d.date,to:d.date}; if(run.n>best.n) best=run; }
  else if(i<days.length-1) run={n:0}; // an empty today does not end the streak yet
});

const day=(s,year)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(year&&{year:'numeric'})});
const range=s=>s.n?`${day(s.from)} – ${day(s.to)}`:'starts with the next commit';
const since=days.find(d=>d.contributionCount)?.date;

const row=(y,name,value,note)=>`
<text x="76" y="${y}" class="dim">${name}</text><text x="340" y="${y}" class="num">${value}</text><text x="376" y="${y}" class="dim">${note}</text>`;

// same type, colours and left edge as the banner, on a 1600px grid
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="250" viewBox="0 0 1600 250" role="img" aria-label="${total} total contributions, current streak ${run.n} days, longest streak ${best.n} days">
<style>
  text{font:28px ui-monospace,'SF Mono',Menlo,Consolas,monospace}
  .cmd{fill:#7ee787}
  .dim{fill:#7d8aa0}
  .num{fill:#e6edf3;text-anchor:end;font-weight:700}
</style>
<rect width="1600" height="250" fill="#0d1117"/>
<text x="76" y="58" class="cmd">$ git streak</text>${row(118,'total',total.toLocaleString('en-US'),since?`since ${day(since,true)}`:'')}${row(164,'current',run.n,range(run))}${row(210,'longest',best.n,range(best))}
</svg>
`;

const out=process.argv[2]||'dist';
await mkdir(out,{recursive:true});
await writeFile(`${out}/stats.svg`,svg);
console.log({total,current:run,longest:best});
