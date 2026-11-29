const fs=require('fs'),path=require('path'),vm=require('vm');
const code=fs.readFileSync(path.join(__dirname,'..','src','js','hero-anim.js'),'utf8');
let rects=[];const ctx={fillStyle:'#000',fillRect(x,y,w,h){rects.push({c:this.fillStyle,x,y,w,h});}};
const canvas={width:200,height:70,getContext(){return ctx;},getBoundingClientRect(){return{top:0,left:0,width:200,height:70};}};
let raf=null;
const sb={console,document:{hidden:false,querySelector(s){return s==='[data-hero-anim]'?canvas:null;},documentElement:{getAttribute(){return null;}},addEventListener(){}},
window:{matchMedia(){return{matches:false};}},requestAnimationFrame(f){raf=f;return 1;},cancelAnimationFrame(){raf=null;},Number,Math,Date};
sb.IntersectionObserver=function(cb){this.observe=()=>cb([{isIntersecting:true}]);};
sb.MutationObserver=function(){this.observe=()=>{};};
sb.window.IntersectionObserver=sb.IntersectionObserver;sb.window.MutationObserver=sb.MutationObserver;
sb.window.requestAnimationFrame=sb.requestAnimationFrame;sb.window.cancelAnimationFrame=sb.cancelAnimationFrame;
vm.createContext(sb);vm.runInContext(code,sb,{filename:'hero-anim.js'});
for(let i=1;i<=6;i++){const f=raf;raf=null;rects=[];f(1000+i*16.7);console.log(i,rects.length,JSON.stringify(rects.slice(0,3)));}
