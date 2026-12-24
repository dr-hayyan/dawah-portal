import puppeteer from "puppeteer-core";
import fs from "node:fs";
const BASE="https://dawah-portal-73y.pages.dev";
const OUT="/downloads/shots/final";
fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:"/usr/bin/google-chrome",headless:"new",args:["--no-sandbox","--disable-dev-shm-usage","--hide-scrollbars","--force-color-profile=srgb"]});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const pages=[["home","/"],["search","/search/?q="+encodeURIComponent("الدعوة")],["video","/video/1vb3U3CivK0/"],["channel","/channel/UCJgccOk_1MIpKAgbFPqVbWw/"],["playlist","/playlist/PLJUUhMvK2Yxep9MMPrFScjbf-oZabLol1/"],["saved","/saved/"]];
for(const [n,u] of pages){
  await p.goto(BASE+u,{waitUntil:"networkidle2",timeout:60000});
  await new Promise(r=>setTimeout(r,1500));
  await p.screenshot({path:OUT+"/"+n+"-390.png"});
  console.log("shot",n);
}
await p.setViewport({width:1440,height:950,deviceScaleFactor:1.5});
await p.goto(BASE+"/",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,1800));
await p.screenshot({path:OUT+"/home-desktop.png"});
console.log("shot desktop");
await b.close();
