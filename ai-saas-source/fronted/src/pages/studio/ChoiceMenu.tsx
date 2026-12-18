import {useState,useRef,useLayoutEffect,useId} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronDown,FolderKanban,Search,Plus} from 'lucide-react';
import {Link} from 'react-router-dom';
import './fine.css';

type Choice={id:string;title:string;note?:string;disabled?:boolean};
export function ChoiceMenu({name,value,options,change,id,search=false,openInitially=false}:{
 name:string;value:string;options:Choice[];change:(v:string)=>void;id?:string;search?:boolean;openInitially?:boolean;
}){
 const [open,toggle]=useState(openInitially);
 const [q,query]=useState('');
 const anchor=useRef<HTMLButtonElement>(null), panel=useRef<HTMLDivElement>(null);
 const listId=useId();
 const visible=options.filter(o=>o.title.toLowerCase().includes(q.trim().toLowerCase()));
 function close(){toggle(false);query('');anchor.current?.focus({preventScroll:true})}
 useLayoutEffect(()=>{
  if(!open)return;
  const menu=panel.current!,button=anchor.current!;
  function position(){
   const r=button.getBoundingClientRect();
   const margin=12,w=Math.min(innerWidth-24,Math.max(r.width,search?328:238));
   const up=innerHeight-r.bottom<Math.min(390,menu.scrollHeight+36)&&r.top>innerHeight-r.bottom;
   Object.assign(menu.style,{width:w+'px',left:Math.max(margin,Math.min(r.width<w?r.left:r.right-w,innerWidth-w-margin))+'px',top:up?'auto':r.bottom+6+'px',bottom:up?innerHeight-r.top+6+'px':'auto',maxHeight:Math.max(84,(up?r.top:innerHeight-r.bottom)-20)+'px',transformOrigin:up?'bottom':'top'});
  }
  position();
  const observer=new ResizeObserver(position);
  observer.observe(menu);observer.observe(button);
  menu.querySelector<HTMLElement>('input,[aria-selected=true]')?.focus({preventScroll:true});
  const out=(e:Event)=>{if(!button.contains(e.target as Node)&&!menu.contains(e.target as Node)){toggle(false);query('')}};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close()}};
  window.addEventListener('keydown',key,true);window.addEventListener('pointerdown',out,true);window.addEventListener('focusin',out);
  window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
  return ()=>{observer.disconnect();window.removeEventListener('keydown',key,true);window.removeEventListener('pointerdown',out,true);window.removeEventListener('focusin',out);window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true)};
 },[open]);
 return <><button className="fine-trigger" type="button" ref={anchor} id={id} aria-label={name} aria-expanded={open} aria-haspopup="listbox" aria-controls={open?listId:undefined} onClick={()=>open?close():toggle(true)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();toggle(true)}}}>
 <span>{options.find(o=>o.id===value)?.title||name}</span><ChevronDown size={14}/></button>
 {open&&createPortal(<div ref={panel} className="fine-popup" onKeyDown={e=>{
  const rows=Array.from(panel.current!.querySelectorAll<HTMLButtonElement>('[role=option]:not(:disabled)'));
  if(!rows.length)return;
  const i=rows.indexOf(document.activeElement as HTMLButtonElement);
  if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();rows[0].click()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();rows[(i<0?(e.key==='ArrowDown'?0:rows.length-1):(i+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length)].focus()}
 }}>
 {search?<label><Search size={15}/><input value={q} onChange={e=>query(e.target.value)} placeholder="搜索活动项目"/></label>:<small>{name}</small>}
 <div role="listbox" aria-label={name} id={listId}>{visible.map(o=><button type="button" key={o.id} disabled={o.disabled} role="option" aria-selected={o.id===value} onClick={()=>{change(o.id);close()}}>
 {search&&<FolderKanban size={17}/>}
 {name==='画面比例'&&<i style={{aspectRatio:o.id.replace(':','/'),height:parseFloat(o.id)<9?'13px':'20px'}}/>}
 <span>{o.title}{o.note&&<small>{o.note}</small>}</span>{o.id===value&&<Check size={16}/>}</button>)}
 {!visible.length&&<small>没有匹配的活动</small>}</div>
 {search&&<Link to="/?view=campaigns" target="_blank" rel="noopener"><Plus size={15}/>前往项目页新建活动 ↗</Link>}
 </div>,document.body)}</>
}
