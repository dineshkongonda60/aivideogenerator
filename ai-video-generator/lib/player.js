// Builds a standalone HTML video player from the JSON script the model returns.
// The model never writes HTML or JS, so Play / Stop / Reset always work and
// model output can't inject code (all text is inserted with textContent).

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TEMPLATE = String.raw`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>__TITLE__</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--page:#efede6;--bg:#faf9f5;--fg:#1f1e1d;--mut:#6b6963;--acc:#d97757;--card:#fff;--line:#e3e0d8;--r:__RATIO__;--u:__U__;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--page:#141311;--bg:#1c1b19;--fg:#f3f1ea;--mut:#a29f96;--card:#2a2926;--line:#3a3834;color-scheme:dark}}
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{background:var(--page);color:var(--fg);font-family:Georgia,serif;display:flex;align-items:center;justify-content:center}
#wrap{display:flex;flex-direction:column;align-items:center;width:100%}
#stage{container-type:inline-size;position:relative;overflow:hidden;background:var(--bg);width:min(100%,calc((100vh - 70px)*var(--r)));aspect-ratio:var(--r)}
#scene{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:9cqw}
.tag{font-family:system-ui,sans-serif;font-size:calc(3cqw*var(--u));letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin-bottom:1.2cqw}
h1{font-weight:500;font-size:calc(9cqw*var(--u));line-height:1.1;margin:0 0 2cqw}
p{font-family:system-ui,sans-serif;color:var(--mut);font-size:calc(4.2cqw*var(--u));margin:0;max-width:30em}
.chips{display:flex;flex-wrap:wrap;gap:1.6cqw;justify-content:center;margin-top:3cqw}
.chip{font-family:system-ui,sans-serif;font-size:calc(3.6cqw*var(--u));background:var(--card);border:1px solid var(--line);border-radius:999px;padding:.55em 1em}
.in{opacity:0;transform:translateY(12px);animation:pop .6s forwards}
@keyframes pop{to{opacity:1;transform:none}}
#fill{position:absolute;left:0;bottom:0;height:5px;width:0;background:var(--acc)}
#ctl{height:70px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;font-family:system-ui,sans-serif;font-size:14px}
button{font:inherit;padding:.5em 1em;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--fg);cursor:pointer}
button.main{background:var(--acc);border-color:var(--acc);color:#fff}
#time{color:var(--mut);min-width:80px;text-align:right}
</style></head><body>
<div id="wrap">
<div id="stage"><div id="scene"></div><div id="fill"></div></div>
<div id="ctl"><button id="play" class="main">▶ Play</button><button id="stop">■ Stop</button><button id="reset">↺ Reset</button>
<label id="vl"><input type="checkbox" id="voice"> Voice</label><span id="time"></span></div>
</div>
<script>
var DATA=__DATA__;
var S=DATA.scenes,N=S.length,D=DATA.durationSec*1000,seg=D/N,el=0,last=0,playing=false,cur=-1,raf=0,voice=false;
var $=function(i){return document.getElementById(i)};
var scene=$('scene'),fill=$('fill'),tm=$('time'),TTS=window.speechSynthesis;
function fmt(ms){var s=Math.floor(ms/1000);return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2)}
function mk(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function render(i){
  var d=S[i],pts=d.points||[],avail=Math.max(1,seg/1000-2.5);
  scene.textContent='';
  scene.appendChild(mk('div','tag in','Scene '+(i+1)+' of '+N));
  scene.appendChild(mk('h1','in',d.heading));
  var p=mk('p','in',d.text);p.style.animationDelay='.6s';scene.appendChild(p);
  var c=mk('div','chips');
  pts.forEach(function(t,k){var s=mk('span','chip in',t);s.style.animationDelay=(1.2+k*avail/Math.max(1,pts.length))+'s';c.appendChild(s)});
  scene.appendChild(c);
}
function say(i){if(!voice||!TTS)return;TTS.cancel();TTS.speak(new SpeechSynthesisUtterance(S[i].narration||''))}
function ui(){fill.style.width=(el/D*100)+'%';tm.textContent=fmt(el)+' / '+fmt(D)}
function tick(now){
  if(!playing)return;
  el+=now-last;last=now;
  if(el>=D){el=D;stop()}
  var i=Math.min(N-1,Math.floor(el/seg));
  if(i!==cur){cur=i;render(i);say(i)}
  ui();
  if(playing)raf=requestAnimationFrame(tick);
}
function play(){
  if(playing)return;
  if(el>=D)el=0;
  el=Math.floor(el/seg)*seg;cur=-1;playing=true;last=performance.now();
  raf=requestAnimationFrame(tick);
}
function stop(){playing=false;cancelAnimationFrame(raf);if(TTS)TTS.cancel();ui()}
function reset(){stop();el=0;cur=0;render(0);ui()}
$('play').onclick=play;$('stop').onclick=stop;$('reset').onclick=reset;
$('voice').onchange=function(e){voice=e.target.checked;if(voice&&playing)say(cur);if(!voice&&TTS)TTS.cancel()};
if(!TTS)$('vl').style.display='none';
render(0);cur=0;ui();
</script></body></html>`;

export function buildPlayerHtml(v) {
  const portrait = v.mode === 'short';
  const data = JSON.stringify({ title: v.title, durationSec: v.durationSec, scenes: v.scenes }).replace(/</g, '\\u003c');
  return TEMPLATE
    .replace('__RATIO__', portrait ? '0.5625' : '1.7778')
    .replace('__U__', portrait ? '1' : '0.62')
    .replace('__TITLE__', () => esc(v.title))
    .replace('__DATA__', () => data);
}
