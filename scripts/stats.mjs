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

const card=(x,color,value,label,sub,delay)=>`
  <g transform="translate(${x} 24)">
    <g class="in" style="animation-delay:${delay}s">
      <rect width="296" height="172" rx="14" fill="#161b26" stroke="#263041"/>
      <rect class="bar" x="24" width="248" height="3" rx="1.5" fill="${color}" style="animation-delay:${delay+.3}s"/>
      <text x="148" y="84" class="num" fill="${color}">${value}</text>
      <text x="148" y="122" class="label">${label}</text>
      <text x="148" y="150" class="sub">${sub}</text>
    </g>
  </g>`;

const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="220" viewBox="0 0 960 220" role="img" aria-label="${total} total contributions, current streak ${run.n} days, longest streak ${best.n} days">
<style>
  text{font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;text-anchor:middle}
  .num{font-size:52px;font-weight:800}
  .label{font-size:17px;font-weight:600;fill:#e6edf3}
  .sub{font-family:ui-monospace,'SF Mono',Menlo,monospace;font-size:13px;fill:#8b98ad}
  .in{animation:in .7s ease-out both}
  .bar{transform-box:fill-box;transform-origin:center;animation:bar .8s ease-out both}
  .live{animation:pulse 2s ease-in-out infinite}
  @keyframes in{from{opacity:0;transform:translateY(14px)}}
  @keyframes bar{from{transform:scaleX(0)}}
  @keyframes pulse{50%{opacity:.25}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect width="960" height="220" rx="18" fill="#0d1117" stroke="#263041"/>
${card(24,'#5b8cff',total.toLocaleString('en-US'),'Total contributions',since?`since ${day(since,true)}`:'',0)}
${card(332,'#ff8a4c',run.n,'Current streak',range(run),.15)}
${card(640,'#7ee787',best.n,'Longest streak',range(best),.3)}
<circle class="live" cx="606" cy="46" r="5" fill="#ff8a4c"/>
</svg>
`;

const out=process.argv[2]||'dist';
await mkdir(out,{recursive:true});
await writeFile(`${out}/stats.svg`,svg);
console.log({total,current:run,longest:best});
