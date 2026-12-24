import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import puppeteer from "puppeteer-core";
const DIST="/tmp/dp-dist"; const OUT="/downloads/shots/mobile390";
fs.mkdirSync(OUT,{recursive:true});
const MIME={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".svg":"image/svg+xml"};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p.endsWith("/"))p+="index.html";const f=path.join(DIST,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end("404");}r.writeHead(200,{"content-type":MIME[path.extname(f)]||"application/octet-stream"});r.end(fs.readFileSync(f));});
await new Promise(r=>server.listen(8085,r));
const b=await puppeteer.launch({executablePath:"/usr/bin/google-chrome",headless:"new",args:["--no-sandbox","--disable-dev-shm-usage","--hide-scrollbars","--force-color-profile=srgb"]});
const p=await b.newPage(); await p.setViewport({width:390,height:844,deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
await p.setRequestInterception(true);
p.on("request",(q)=>{const u=q.url();if(u.includes("ytimg.com"))return q.respond({status:200,contentType:"image/gif",body:Buffer.from("R0lGODlhAQABAAAAACw=","base64")}).catch(()=>{});if(u.includes("youtube.com")||u.includes("google"))return q.abort().catch(()=>{});q.continue().catch(()=>{});});
const pages=[["home","/"],["playlists","/playlists/"],["channels","/channels/"],["channel","/channel/UCcTrvX2GSJ0v6F-9CDsS7_w/"],["playlist","/playlist/PL24Q6k5uphGUYi5lC9aFGcUMkOZQ0k4Iy/"],["video","/video/WpLXtAmIpo4/"],["search","/search/?q="+encodeURIComponent("دعوة")],["saved","/saved/"],["about","/about/"]];
for(const [n,u] of pages){
  await p.goto("http://127.0.0.1:8085"+u,{waitUntil:"domcontentloaded"});
  await new Promise(r=>setTimeout(r,900));
  await p.evaluate(async()=>{const h=document.documentElement.scrollHeight;for(let y=0;y<h;y+=600){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,40));}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,150));});
  await p.screenshot({path:`${OUT}/${n}.png`,fullPage:true});
  await p.screenshot({path:`${OUT}/${n}-top.png`,fullPage:false});
  console.log("shot",n);
}
await b.close(); server.close();
