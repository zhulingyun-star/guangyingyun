import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {ListChecks,Search,X} from 'lucide-react';
import {useWorkspace} from '../components/UI';
import {useStudioTasks} from '../pages/studio/StudioTasksContext';
import {useLibrary} from '../pages/products/data';
import {useReferenceLibrary} from '../pages/references/data';
import {useProjectLibrary,projectPath} from '../pages/projects/data';
import {useVideoLibrary,videoName} from '../pages/library/data';

type Entry={name:string;type:string;to:string;keywords?:string;status?:string;pct?:number};
const modes={ONE_CLICK:'simple',FRAMEWORK:'pro',STORY:'story',REMAKE:'remake'};
export default function WorkHub(){
  const {client,username}=useWorkspace();
  const {tasks}=useStudioTasks();
  const [panel,show]=useState('');
  const [q,setQ]=useState('');
  const [filter,setFilter]=useState('全部');
  const key='gy-recent:'+username+':'+client.id;
  const [recent,setRecent]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}});
  const dialog=useRef<HTMLDialogElement>(null);
  const navigate=useNavigate();
  function open(next:string){
    setQ('');setFilter('全部');show(next);
  }
  useEffect(()=>{
    const press=(e:KeyboardEvent)=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open('搜索')}
    };
    window.addEventListener('keydown',press);
    return ()=>window.removeEventListener('keydown',press);
  },[]);
  useEffect(()=>{if(panel){dialog.current?.showModal();dialog.current?.querySelector('input')?.focus()}},[panel]);
  const running=tasks.filter(t=>t.status==='running').length;
  const close=()=>{dialog.current?.close();show('')};
  function go(row:Entry){
    const next=[row.to,...recent.filter(r=>r!==row.to)].slice(0,6);
    setRecent(next);try{localStorage.setItem(key,JSON.stringify(next))}catch{}
    close();navigate(row.to);
  }
  return <div className="ar-hub">
    <button aria-label="全局搜索" title="搜索 · Ctrl / ⌘ K" onClick={()=>open('搜索')}><Search size={17}/></button>
    <button aria-label="任务中心" title="任务中心" onClick={()=>open('任务中心')}><ListChecks size={19}/>{running>0&&<b>{running}</b>}</button>
    {panel && <dialog ref={dialog} className="ar-panel" aria-label={panel} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close()}}} onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
      <div className="ar-inside">
        <header><strong>{panel}</strong><small>{client.name}</small><button onClick={close} aria-label="关闭"><X size={17}/></button></header>
        <input type="search" placeholder="查找商品、项目、参考视频或成片" aria-label="搜索内容" value={q} onChange={e=>setQ(e.target.value)}/>
        {panel==='任务中心'&&<nav>{['全部','进行中','待审片','已完成','异常'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</nav>}
        <Results {...{panel,q,go,filter,recent}}/>
      </div>
    </dialog>}
  </div>
}

function Results({panel,q,go,filter,recent}:{panel:string;q:string;go:(r:Entry)=>void;filter:string;recent:string[]}){
  const {tasks,batches}=useStudioTasks();
  const {products}=useLibrary();
  const {projects}=useProjectLibrary();
  const {refs}=useReferenceLibrary();
  const {videos}=useVideoLibrary();
  const search=panel==='搜索';
  const entries:Entry[]=[];
  for(const t of tasks)entries.push({name:t.productName,type:t.status==='failed'?t.errorMessage||'生成失败':t.stageLabel,to:'/create/'+(t.mode?modes[t.mode]:'simple'),status:t.status==='failed'?'异常':'进行中',pct:t.progress});
  for(const b of batches)entries.push({name:b.project.name,type:'本次生成 · '+b.videos.length+' 条',to:'/create/'+modes[b.mode]+'?focusBatch='+b.batchId,status:'已完成'});
  for(const p of projects) entries.push({name:p.name,type:'创作任务',to:projectPath(p),status:p.versions.running?'进行中':['BLOCKED','FAILED'].includes(p.versions.latestStatus||'')?'异常':p.versions.unreviewed?'待审片':p.versions.usable?'已完成':'草稿'});
  const state=(v?:string)=>v==='FAILED'?'异常':['QUEUED','RUNNING','PROCESSING'].includes(v||'')?'进行中':v==='COMPLETED'?'已完成':'';
  for(const p of products)entries.push({name:p.group.productName,keywords:[p.group.sku,...(p.info?.spec?.skus??[]).map(r=>r.sku)].join(' '),type:'商品分析',to:'/products/'+p.anchorId,status:state(p.info?.analysis?.status)});
  for(const r of refs)entries.push({name:r.name,type:'参考片拆解',to:'/references/'+r.assetId,status:state(r.storyboard.status)||(r.storyboard.hasReport?'已完成':'')});
  if(search)for(const v of videos)entries.push({name:videoName(v),keywords:v.code,type:'成片',to:'/library/'+v.id});
  const shortcuts:Entry[]=[{name:'新建商品',type:'快捷操作',to:'/products/new'},{name:'简易创作',type:'快捷操作',to:'/create/simple'},{name:'参考视频库',type:'快捷操作',to:'/references'}];
  const term=q.trim().toLowerCase();
  const list=search&&!term?[...recent.flatMap(path=>entries.filter(e=>e.to===path).slice(0,1)),...shortcuts]:[...(search?shortcuts:[]),...entries].filter(e=>(search||e.status&&(filter==='全部'||filter===e.status))&&[e.name,e.type,e.keywords].join(' ').toLowerCase().includes(term));
  return <div className="ar-results">{list.map((e,i)=><button key={e.to+i} onClick={()=>go(e)}><span><small>{e.type}</small><b>{e.name}</b></span><em>{e.status==='进行中'&&e.pct!=null?e.pct+'%':e.status} →</em></button>)}{!list.length&&<p>暂无匹配内容</p>}</div>
}
