(function(g){
'use strict';
const D={bx:12,by:10,bw:72,bh:65,cw:16,ch:23,overlap:18,tilt:7,limit:8,fxX:85,fxY:34,fw:10,fh:31,ow:32,oh:65,thumb:90,cols:3,move:280,settle:180,open:240,flash:140,power:65,radius:120,glow:45,volume:35,skin:'paper',effect:'warm',sound:'paper'};
const R={bx:[0,65],by:[0,60],bw:[20,100],bh:[20,85],cw:[6,28],ch:[8,45],overlap:[0,45],tilt:[0,16],limit:[1,16],fxX:[0,94],fxY:[0,85],fw:[6,30],fh:[10,60],ow:[20,48],oh:[28,78],thumb:[55,100],cols:[2,4],move:[80,900],settle:[80,500],open:[80,700],flash:[60,450],power:[10,100],radius:[70,200],glow:[0,100],volume:[0,100]};
const O={skin:['paper','leather','clip','art'],effect:['warm','white','ring','dust'],sound:['paper','pin','soft','mute']};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function settings(raw={}){const s={...D};for(const [k,[a,b]] of Object.entries(R))if(raw[k]!=null&&Number.isFinite(+raw[k]))s[k]=clamp(+raw[k],a,b);for(const [k,v] of Object.entries(O))if(v.includes(raw[k]))s[k]=raw[k];s.bw=Math.min(s.bw,100-s.bx);s.bh=Math.min(s.bh,100-s.by);s.fw=Math.min(s.fw,100-s.fxX);s.fh=Math.min(s.fh,100-s.fxY);s.cols=Math.round(s.cols);s.limit=Math.round(s.limit);return s}
const bounds=s=>({x:s.bx,y:s.by,w:s.bw,h:s.bh}),folder=s=>({x:s.fxX,y:s.fxY,w:s.fw,h:s.fh}),size=(e,s)=>({w:s.cw*(e.kind==='letter'?1.1:1),h:s.ch*(e.kind==='memo'?.85:1)});
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))/Math.min(a.w*a.h,b.w*b.h)}
function choose(e,others,s,p,avoid=folder(s)){const b=bounds(s),z=size(e,s),m=.8,loX=b.x+m,loY=b.y+m,hiX=b.x+b.w-z.w-m,hiY=b.y+b.h-z.h-m;if(hiX<loX||hiY<loY)return null;const d={x:clamp(p.x,loX,hiX),y:clamp(p.y,loY,hiY)},c=[d];for(let y=loY;y<=hiY+.01;y+=1.5)for(let x=loX;x<=hiX+.01;x+=1.5)c.push({x,y});c.sort((a,b)=>(a.x-d.x)**2+(a.y-d.y)**2/4-(b.x-d.x)**2-(b.y-d.y)**2/4);return c.find(p=>{const a={...p,...z};return (!avoid||overlap(a,avoid)<.001)&&others.every(o=>overlap(a,{...o,...size(o,s)})<=s.overlap/100+.0001)})||null}
g.EvidenceLayout={VERSION:'0.1.0',D,R,O,settings,bounds,folder,size,overlap,choose};
})(window);