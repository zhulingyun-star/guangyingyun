import {useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {roi,yuan,type MaterialRow} from './campaign';

const choices=[
 ['开场','只调整前三秒开场，以一个真实的使用场景引出需求，保持受众、核心卖点和后续节奏一致。'],
 ['人群','只调整目标受众，保留原商品、核心卖点和叙事结构。'],
 ['卖点','只替换核心卖点，保留开场和目标人群，仅使用商品资料已确认的信息。'],
 ['场景','只切换使用场景，保留人物、口播和商品展示节奏。'],
];
const title=(r:MaterialRow)=>r.materialName||r.standardName||r.title;
export default function Iteration({row,client,items}:{row:MaterialRow;client:string;items:MaterialRow[]}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [choice,select]=useState(0);
 const [note,setNote]=useState('');
 const peers=items.filter(r=>r.jobId!==row.jobId&&r.productId===row.productId);
 const [compare,setCompare]=useState('');
 const peer=peers.find(r=>r.jobId===compare)??peers[0];
 const idea=('参考《'+title(row)+'》为'+row.productName+'制作对照素材。'+choices[choice][1]+note).slice(0,600);
 if(!row.productId)return null;
 return <>
   <button className="ar-iterate" onClick={()=>dialog.current?.showModal()}>复盘与衍生 ↗</button>
   <dialog className="ar-retro" ref={dialog} aria-label="复盘与衍生">
    <header><b>复盘与衍生</b><button onClick={()=>dialog.current?.close()} aria-label="关闭复盘">×</button></header>
    <h3>{row.productName}</h3>
    <p>来源 · {title(row)}</p>
    {peer && <select aria-label="同款对照素材" value={peer.jobId} onChange={e=>setCompare(e.target.value)}>{peers.map(p=><option key={p.jobId} value={p.jobId}>对照 · {title(p)}</option>)}</select>}
    <div className="ar-metrics-row">
     {[row,peer].filter(Boolean).map((item,i)=><section key={item.jobId}>
       <small>{i?'对照':'来源'} · 净 ROI</small><strong>{roi(item.netRoi)}</strong>
       <p>消耗 {yuan(item.totalCost)}　净成交 {yuan(item.netGmv)}</p>
       <Link to={'/library/'+item.jobId}>查看成片 ↗</Link>
     </section>)}
    </div>
    <p>{peer?'对照取自本页同款素材，指标差异不代表创意因果。':'本页暂无同款对照，可先创建一个新版本。'}</p>
    <h3>这次只改一项</h3>
    <nav>{choices.map(([label],i)=><button key={label} aria-pressed={choice===i} onClick={()=>select(i)}>{label}</button>)}</nav>
    <p>{choices[choice][1]}</p>
    <textarea maxLength={260} aria-label="补充创作要求" placeholder="补充创作要求（选填）" value={note} onChange={e=>setNote(e.target.value)}/>
    <Link className="ar-next" to={'/create/pro?'+new URLSearchParams({product:row.productId,fromJob:row.jobId})}
      state={{clientId:client,idea,duration:row.duration,ratio:row.ratio}}>带入专业画布 →</Link>
   </dialog>
 </>
}
