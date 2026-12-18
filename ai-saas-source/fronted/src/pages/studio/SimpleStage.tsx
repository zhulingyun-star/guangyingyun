import {useState} from 'react';
import {Check, ChevronRight, Copy, Film, Images, Eye, RotateCcw, Sparkles, X} from 'lucide-react';
import {fileUrl} from '../../api';
import type {StudioGenerationTask} from './StudioCanvasFeed';
import './simpleStage.css';

export const variations = {
  'AI 自动探索':['场景切入','细节特写','上身实拍','痛点解答','体验分享'],
  '只换前三秒':['提问开场','视觉反差','效果前置','悬念开场','细节放大'],
  '不同卖点':['外观设计','使用体验','材质细节','搭配方式','日常便利'],
  '不同人群':['通勤族','学生党','周末出游','轻运动人群','旅行者'],
  '不同场景':['清晨街角','地铁通勤','周末公园','室内生活','城市夜景'],
  '相同要求多次生成':['版本 A','版本 B','版本 C','版本 D','版本 E'],
};
export type Strategy=keyof typeof variations;
export const directions=(s:Strategy,n:number)=>n===1?['原始创意']:variations[s].slice(0,n);
type Props={
  client:string; name:string; photos:string[]; cover?:string; stage:string; demo:boolean;
  plans:{name:string;idea:string}[];styleName:string;brief:string;onPlan:(i:number,v:string)=>void;instruction:string; custom:boolean; outOfSync:boolean; ratio:string; duration:number; count:number;
  strategy:Strategy; tasks:StudioGenerationTask[]; historyCount:number;
  choose:()=>void; example:()=>void; onCover:(id:string)=>void; onCopy:()=>void;
  onEdit:(v:string)=>void; reset:()=>void; show:(s:string)=>void; cancel:(id:string)=>void;
  history:()=>void; remix:(idea:string)=>void;
};
export default function SimpleStage(p:Props){
  const [expanded,expand]=useState(()=>{try{return localStorage.getItem('simple-reading')==='prompt'}catch{return false}});
  const switchRead=(v:boolean)=>{expand(v);try{localStorage.setItem('simple-reading',v?'prompt':'overview')}catch{}};
  const [editing,setEditing]=useState(-1);
  const [selected,select]=useState<number|null>(null);
  const [copied,copy]=useState(false);
  const [retry,setRetry]=useState<'failed'|'queue'|'cancelled'|'done'>('failed');
  const [details,toggleDetails]=useState(false);
  const [hidden,hide]=useState(false);
  const active=p.stage==='running';
  const ready=p.stage==='after';
  const image=(id?:string)=>id?fileUrl(p.client,id):undefined;
  const sample=['早八只剩五分钟，今天穿哪双？','三套造型切换，脚下这双鞋始终不变。','开场直给全身穿搭，再推近鞋面细节。'];
  const titles=variations['只换前三秒'].slice(0,3);
  return <section className="sx" aria-label="简易创作画布">
    <header className="sx-head"><strong>{active?'正在生成':ready?'本次作品':'创作预览'}</strong>
      {p.demo&&(active||ready)&&<span className="sx-demo">状态示例</span>}
      <button onClick={p.history}><Images size={15}/>历史作品 {p.historyCount} <ChevronRight size={14}/></button>
    </header>
    <div className="sx-scroll">
      {!active&&!ready&&(!p.name?
        <div className="sx-empty">
          <div className="sx-stack"><div/><div/><div><Film size={36} strokeWidth={1.25}/></div></div>
          <h2>从一款商品开始</h2><p>选择商品后，在这里预览素材和生成指令。</p>
          <div><button className="sx-primary" onClick={p.choose}>选择商品</button><button onClick={p.example}>体验示例 <ChevronRight size={14}/></button></div>
        </div>:
        <div className={'sx-pre'+(expanded?' expanded':'')}>
          {!expanded&&<div className="sx-display">
            <div className="sx-photo" style={{aspectRatio:p.ratio.replace(":","/")}}>{p.cover?<img src={image(p.cover)} alt={p.name}/>:<Images size={40}/>}</div>
            <div className="sx-info"><small>商品构图 · {p.styleName}</small><h2>{p.name}</h2><p>{p.ratio}　·　{p.duration} 秒　·　{p.count} 条</p>
              <div className="fine-brief">{p.brief || "围绕商品主图与已确认卖点自由发挥"}</div><div className="sx-thumbs">{p.photos.map((id,i)=><button key={id} aria-label={'主参考图 '+(i+1)} aria-pressed={p.cover===id} onClick={()=>p.onCover(id)}><img src={image(id)} alt=""/></button>)}</div>
            </div>
          </div>}
          {!expanded&&<section className="fine-plans"><header><strong>本轮创意 · {p.count} 条</strong><small>{p.count>1?p.strategy:p.styleName}</small></header>
            <div>{p.plans.map((plan,i)=><article key={i}>
              <button onClick={()=>setEditing(editing===i?-1:i)}><b>{String.fromCharCode(65+i)}　{plan.name}</b><small>{editing===i?'完成':'编辑'}</small></button>
              {editing===i?<textarea aria-label="方向文案" autoFocus maxLength={600} value={plan.idea} onChange={e=>p.onPlan(i,e.target.value)} />:<p onClick={()=>setEditing(i)}>{plan.idea}</p>}
            </article>)}</div></section>}
          <div className="sx-instructions">
            <header><strong><Sparkles size={15}/> 生成指令</strong><small>{p.outOfSync?'参数已变更':p.custom?'已编辑':'实时同步'}</small>
            {p.custom&&<button onClick={p.reset}><RotateCcw size={14}/>同步</button>}
            <button onClick={()=>{p.onCopy();copy(true);setTimeout(()=>copy(false),1600)}}>{copied?<Check size={14}/>:<Copy size={14}/>}复制</button>
            <button onClick={()=>switchRead(!expanded)}>{expanded?'创意概览':'完整指令 ↗'}</button></header>
            {expanded&&<textarea aria-label="简易生成指令" value={p.instruction} onChange={e=>p.onEdit(e.target.value)}/>}{expanded&&p.count>1&&<p>{p.plans.map(v=>v.name+"："+v.idea).join(" ／ ")}</p>}
          </div>
        </div>)}
      {(active||ready)&&<div className="sx-rounds">
        {p.demo&&<>
          <div className="sx-batch"><b>第 1 轮 · 只换前三秒</b><small>{active?(retry==='done'?'2/3':'1/3')+' 已完成':'3 条'} · 15s · 9:16</small><button onClick={()=>toggleDetails(!details)}>本轮参数</button>
            {active?<button onClick={()=>hide(!hidden)}>{hidden?'展开进度':'收起进度'}</button>:<button onClick={()=>p.show('before')}>复用参数</button>}
          </div>
          {details&&<p>视频成片 · 竖屏 9:16 · 720p · 15 秒 · 3 条 · 只换前三秒</p>}
          {!hidden&&<div className="sx-grid">{titles.map((v,i)=><article key={v}>
            <div className={'sx-frame style'+i+(active && (i===1 || i===2&&retry!=='done')?' pending':'')}>
              <img src={image(p.cover)} alt=""/>
              {active&&i===1?<Progress pct={68} label="正在合成画面"/>:active&&i===2&&retry!=='done'?<div className="sx-progress">
              <b>{retry==='failed'?'生成中断':retry==='queue'?'重新排队中':'已取消'}</b>
              {retry==='queue'?<button onClick={()=>setRetry('cancelled')}>取消排队</button>:<button onClick={()=>{setRetry('queue');window.setTimeout(()=>setRetry(old=>old==='queue'?'done':old),4200)}}>仅重试此条</button>}
            </div>:<><span>00:15 · 示例封面</span><button className="sx-open" aria-label={'查看'+v} onClick={()=>select(i)}><Eye size={18}/></button></>}
            </div>
            <b>{'ABC'[i]}　{v}</b>
            <p className="sx-hook">{sample[i]}</p>
            {ready&&<button onClick={()=>p.remix(sample[i])}>用这个开场再创作 →</button>}
          </article>)}</div>}
          <div className="sx-batch"><small>{active?'模拟进度 · 可继续准备下一轮':'示例仅展示封面和创意，不含视频文件。'}</small>
          <button className="sx-primary" onClick={()=>{hide(false);p.show(active?'after':'before')}}>{active?'查看完成效果':'返回创作预览'}</button></div>
          {selected!==null&&<dialog className="sx-detail" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>select(null)}>
            <button aria-label="关闭" onClick={()=>select(null)}><X size={18}/></button>
            <h3>{titles[selected]}</h3><p>{sample[selected]}</p><button className="sx-primary" onClick={()=>p.remix(sample[selected])}>带入创意</button>
          </dialog>}
        </>}
        {!p.demo&&p.tasks.map(t=><article key={t.taskId}>
          <div className="sx-batch"><b>第 {t.roundNo} 轮 · {t.productName}</b><small>{t.count} 条 · {t.duration}s · {t.ratio}</small>
            <button onClick={()=>p.cancel(t.taskId)}>取消该轮</button></div>
          <div className="sx-grid">{Array.from({length:t.count},(_,i)=><article key={i}>
            <div className="sx-frame pending" style={{aspectRatio:t.ratio.replace(":","/")}}>{t.previewImage&&<img src={image(t.previewImage)} alt=""/>}
              <Progress pct={Math.min(98,Math.max(0,t.progress-i*6))} label={t.stageLabel}/></div>
            <b>{t.variantNames?.[i] || '版本 '+(i+1)}</b>
          </article>)}</div>
        </article>)}
        {!p.demo&&<div className="sx-batch"><small>模拟生成中，可继续下一轮或离开页面。</small><button onClick={()=>p.show('before')}>准备下一轮 →</button></div>}
      </div>}
    </div>
  </section>
}
function Progress({pct,label}:{pct:number;label:string}){
 return <div className="sx-progress"><strong>{pct?pct+'%':'···'}</strong><span>{label}</span><div className="fine-track" role="progressbar" aria-label={label} aria-valuenow={pct}><i style={{width:pct+"%"}}/></div></div>
}
