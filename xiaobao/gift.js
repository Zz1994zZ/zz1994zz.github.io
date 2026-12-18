// Encrypted static-page loader. Only the fragment in the invitation supplies the key.
(async function openParcel(){
 'use strict';
 const gate=document.getElementById('gate');
 const note=gate.querySelector('.postcard');
 const text=new TextDecoder(), bytes=new TextEncoder();
 const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
 const raw=location.hash.slice(1);
 window.addEventListener('hashchange',()=>location.reload());
 if(!raw)return;
 function display(box,title,body,retry){
   box.querySelector('h1').textContent=title;
   box.querySelector('p').textContent=body;
   box.querySelector('progress').hidden=true;
   const btn=box.querySelector('button');btn.hidden=!retry;btn.onclick=retry||null;
 }
 function progress(box,p){
   box.querySelector('p').textContent='正在打开礼物 · '+p+'%';
   const bar=box.querySelector('progress');bar.hidden=false;bar.value=p;
 }
 if(!window.isSecureContext||!window.crypto?.subtle){
   display(note,'请使用系统浏览器','请复制完整的 https 链接，用新版浏览器打开。');return;
 }
 let key,info;
 async function open(data,label){
   return new Uint8Array(await crypto.subtle.decrypt({
     name:'AES-GCM',iv:data.subarray(0,12),additionalData:bytes.encode(label),tagLength:128
   },key,data.subarray(12)));
 }
 try{
   if(!/^[A-Za-z0-9_-]{43}$/.test(raw))throw new Error();
   const rawBytes=decode(raw.replace(/-/g,'+').replace(/_/g,'/')+'=');
   key=await crypto.subtle.importKey('raw',rawBytes,'AES-GCM',false,['decrypt']);
   const parcel=document.getElementById('parcel');
   info=JSON.parse(text.decode(await open(decode(parcel.textContent.trim()),'manifest-v1')));
   parcel.remove();
 }catch{
   display(note,'这份邀请没有打开','请重新扫码，或复制家人发来的完整链接，保留 # 和后面的字符。');return;
 }
 const template=note.cloneNode(true);
 const blobUrl=(type,parts)=>URL.createObjectURL(new Blob(parts,{type}));
 // Retry individual pieces, not the whole film. Decryption must succeed before use.
 function read(id,onProgress,attempt){
   return new Promise((resolve,reject)=>{
     const xhr=new XMLHttpRequest();
     xhr.open('GET','data/'+id+'.bin'+(attempt?'?attempt='+attempt:''));
     xhr.responseType='arraybuffer';xhr.timeout=90000;
     xhr.onprogress=e=>onProgress(e.loaded);
     xhr.onload=()=>xhr.status===200?resolve(new Uint8Array(xhr.response)):reject(new Error());
     xhr.onerror=xhr.ontimeout=()=>reject(new Error());
     xhr.send();
   });
 }
 async function load(label,onProgress){
   const files=info[label], counts=files.map(()=>0), result=[];
   const total=files.reduce((n,f)=>n+f.size+28,0);
   let next=0,stopped=false;
   async function worker(){
     while(next<files.length&&!stopped){
       const i=next++, f=files[i];
       const report=n=>{
         counts[i]=Math.max(counts[i],n);
         onProgress(Math.min(99,Math.floor(100*counts.reduce((a,b)=>a+b,0)/total)));
       };
       for(let attempt=0;attempt<3;attempt++){
         try{
           const buf=await read(f.id,report,attempt);
           if(buf.length!==f.size+28)throw new Error();
           result[i]=await open(buf,label+'-'+i);
           report(buf.length);break;
         }catch(e){
           if(attempt===2){stopped=true;throw e}
           await new Promise(resolve=>setTimeout(resolve,750*(attempt+1)));
         }
       }
     }
   }
   await Promise.all(Array.from({length:3},worker));onProgress(100);
   return result;
 }
 let movie=null,watching=null,percent=0;
 function warmFilm(){
   if(!movie){
     percent=0;
     movie=load('film',p=>{percent=p;if(watching?.isConnected)progress(watching,p)})
       .then(parts=>{window.pack['film.mp4']=blobUrl('video/mp4',parts);return true})
       .catch(()=>{movie=null;return false});
   }
   return movie;
 }
 function showFilm(app,play){
   const holder=document.createElement('div');holder.className='gift-wait';
   const box=template.cloneNode(true);holder.append(box);app.append(holder);
   watching=box;display(box,'成长纪念片','');progress(box,percent);
   warmFilm().then(ok=>{
     if(!holder.isConnected)return;
     watching=null;
     if(ok)play();
     else display(box,'影片还没加载好','检查网络后再试一次，通关记录会保留。',play);
   });
 }
 async function start(){
   display(note,'一份周岁礼物','');progress(note,0);
   const parts=await load('game',p=>progress(note,p));
   const all=new Uint8Array(parts.reduce((n,v)=>n+v.byteLength,0));
   let off=0;
   for(const part of parts){all.set(part,off);off+=part.byteLength}
   const assets=Object.create(null);
   for(const file of info.files){
     const data=all.subarray(file.at,file.at+file.n);
     assets[file.name]=blobUrl(file.type,[data]);
   }
   window.pack=assets;
   window.giftFilm={warm:warmFilm,show:showFilm};
   document.title=info.title;
   const style=document.createElement('link');
   style.rel='stylesheet';style.href=assets.style;
   await new Promise((ok,no)=>{style.onload=ok;style.onerror=no;document.head.append(style)});
   const script=document.createElement('script');script.src=assets.app;
   await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.body.append(script)});
   if(!document.getElementById('begin'))throw new Error();
   gate.remove();
 }
 try{await start()}
 catch{display(note,'礼物还没加载好','请检查网络或在系统浏览器中打开。',()=>location.reload())}
})();
