// Renders the animated README images.
//   node render.mjs banners [outDir]   header.webp + footer.webp
//   node render.mjs graph [outDir]     contributions-3d.webp
// "graph" needs GITHUB_TOKEN and GITHUB_USER, or CONTRIB_JSON (a saved GraphQL response).
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';

const root=import.meta.dirname;
const [mode='banners', outDir=path.join(root,'..','assets')]=process.argv.slice(2);
const FPS=30;

async function calendar(){
  let json;
  if(process.env.CONTRIB_JSON) json=JSON.parse(await readFile(process.env.CONTRIB_JSON));
  else{
    const res=await fetch('https://api.github.com/graphql',{method:'POST',
      headers:{authorization:`bearer ${process.env.GITHUB_TOKEN}`,'user-agent':'readme-renderer'},
      body:JSON.stringify({query:'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionLevel}}}}}}',
        variables:{login:process.env.GITHUB_USER}})});
    json=await res.json();
  }
  const cal=json.data?.user?.contributionsCollection?.contributionCalendar;
  if(!cal) throw new Error('No contribution data: '+JSON.stringify(json));
  return cal;
}

const server=http.createServer(async(req,res)=>{
  try{
    const f=path.join(root,new URL(req.url,'http://x').pathname);
    const body=await readFile(f);
    res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html'); res.end(body);
  }catch{ res.statusCode=404; res.end(); }
}).listen(0,'127.0.0.1');

const mac=process.platform==='darwin';
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME||(mac?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/google-chrome'),
  args:mac?['--use-angle=metal','--enable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  protocolTimeout:600000,
});

const jobs=mode==='graph'
  ? [{name:'contributions-3d',page:'graph.html',seconds:12,q:72,data:await calendar()}]
  : [{name:'header',page:'scene.html',seconds:8,q:62},{name:'footer',page:'scene.html?footer',seconds:6,q:62}];

await mkdir(outDir,{recursive:true});
try{
  for(const job of jobs){
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/${job.page}`);
    await page.waitForFunction('window.ready');
    if(job.data) await page.evaluate(d=>window.init(d),job.data);
    const tmp=await mkdtemp(path.join(tmpdir(),'frames-'));
    const frames=job.seconds*FPS, args=['-loop','0'];
    for(let i=0;i<frames;i++){
      const url=await page.evaluate(t=>window.frame(t),i/frames);
      const f=path.join(tmp,String(i).padStart(4,'0')+'.png');
      await writeFile(f,Buffer.from(url.split(',')[1],'base64'));
      // alternate 33/33/34 ms so the average is exactly 30 fps
      args.push('-d',i%3===2?'34':'33','-lossy','-q',String(job.q),'-m','4',f);
      if(process.env.PREVIEW && i===Math.floor(frames*.4)) await writeFile(path.join(process.env.PREVIEW,job.name+'.png'),await readFile(f));
    }
    execFileSync('img2webp',[...args,'-o',path.join(outDir,job.name+'.webp')],{stdio:'inherit'});
    await rm(tmp,{recursive:true});
    await page.close();
  }
}finally{ await browser.close(); server.close(); }
