import {useEffect,useState,useRef} from 'react';
import {useWorkspace} from '../../components/UI';
import {fileUrl,jobUrl} from '../../api';
import {type VideoItem,videoName} from '../library/data';

type Note={at:number;text:string;side:string};
export default function Compare({videos,initial,close}:{videos:VideoItem[];initial:string[];close:()=>void}){
 const {client,username}=useWorkspace();
 const dialog=useRef<HTMLDialogElement>(null);
 const player=useRef<(HTMLVideoElement|null)[]>([]);
 const [ids,setIds]=useState(()=>Array.from(new Set([...initial,...videos.map(v=>v.id)])).slice(0,2));
 const pair=ids.map(id=>videos.find(v=>v.id===id)!);
 const [files,setFiles]=useState<Record<string,string>>({});
 const [sources,setSources]=useState<Record<string,string>>({});
 const urls=useRef<string[]>([]);
 const [dur,setDur]=useState<Record<string,number>>({});
 const [at,seek]=useState(0);
 const [play,setPlay]=useState(false);
 const [target,setTarget]=useState('A');
 const [text,setText]=useState('');
 const [revision,update]=useState(0);
 const key=JSON.stringify(['gy:annotations',username,client.id,...ids.map(id=>[id,sources[id]])]);
 const canPlay=ids.every(id=>dur[id]>0);
 const end=Math.min(...pair.map(v=>dur[v.id]||v.duration||15));
 const read=():Note[]=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}};
 const notes=read();
 const [error,setError]=useState('');
 const save=(list:Note[])=>{try{localStorage.setItem(key,JSON.stringify(list));update(revision+1);setText('')}catch{setError('浏览器未能保存批注')}};
 function pause(){player.current.forEach(el=>el?.pause());setPlay(false)}
 function jump(t:number){seek(t);player.current.forEach(el=>{if(el?.readyState) el.currentTime=t})}
 useEffect(()=>{
   dialog.current?.showModal();
   return ()=>urls.current.forEach(url=>URL.revokeObjectURL(url));
 },[]);
 return <dialog ref={dialog} className="ar-compare" aria-label="对照审片" onCancel={close}>
  <header><strong>对照审片</strong><small>按共同时间轴对比 · 批注仅保存在本机</small><button onClick={close}>关闭 ×</button></header>
  <div className="ar-pair">{pair.map((v,i)=><section key={i}>
    <label>{i?'B':'A'} <select value={v.id} aria-label={'作品'+(i?'B':'A')} onChange={e=>{
      pause();jump(0);setText('');setIds(ids.map((x,k)=>k===i?e.target.value:x))
    }}>{videos.map(x=><option key={x.id} value={x.id} disabled={ids[1-i]===x.id}>{videoName(x)}</option>)}</select></label>
    <video ref={el=>{player.current[i]=el}} key={files[v.id]||v.id} muted playsInline preload="metadata" poster={v.product?.coverId?fileUrl(client.id,v.product.coverId):undefined}
      src={files[v.id]||jobUrl(client.id,v.id)}
      onLoadedMetadata={e=>{const value=e.currentTarget.duration;setDur(old=>({...old,[v.id]:value}))}}
      onEnded={pause}
      onTimeUpdate={e=>{if(!i&&play){const t=e.currentTarget.currentTime;seek(t);const other=player.current[1];if(other&&Math.abs(t-other.currentTime)>.14)other.currentTime=t;if(t>=end)pause()}}}/>
    <div className="ar-source"><small>{dur[v.id]?files[v.id]?'本地预览':'成片':'封面预览'} · {Math.round(dur[v.id]||v.duration)}s</small>
      <label>选择本地视频<input type="file" hidden accept="video/*" onChange={e=>{
        const f=e.target.files?.[0];if(!f)return;
        pause();jump(0);setText("");setSources(old=>({...old,[v.id]:[f.name,f.size,f.lastModified].join(":")}));const url=URL.createObjectURL(f);urls.current.push(url);
        setDur(old=>({...old,[v.id]:0}));setFiles(old=>({...old,[v.id]:url}));
      }}/></label></div>
  </section>)}</div>
  <div className="ar-scrub"><button disabled={!canPlay} onClick={async()=>{
    if(play){pause();return}
    setError('');jump(at>=end?0:at);
    try{await Promise.all(player.current.map(el=>el?.play()));setPlay(true)}catch{pause();setError('请检查视频格式')}
  }}>{play?'暂停':'同步播放'}</button>
  <input type="range" aria-label="对照时间" min={0} max={end} step={0.1} value={at} onChange={e=>{pause();jump(+e.target.value)}}/>
  <span>{at.toFixed(1)}s</span></div>
  <form onSubmit={e=>{e.preventDefault();if(text.trim())save([...notes,{at,side:target,text:text.trim()}])}}>
   <select aria-label="批注对象" value={target} onChange={e=>setTarget(e.target.value)}><option>A</option><option>B</option><option>两版</option></select>
   <input placeholder="记录这个时间点的修改意见" value={text} maxLength={250} onFocus={pause} onChange={e=>setText(e.target.value)}/>
   <button disabled={!text.trim()}>添加批注</button>
  </form>
  {error && <p role="alert">{error}</p>}
  {notes.map((note,i)=><div className="ar-note" key={i}><button onClick={()=>{pause();jump(Math.min(end,note.at))}}>{note.side} · {note.at.toFixed(1)}s　{note.text}</button>
  <button onClick={()=>save(notes.filter((_,k)=>k!==i))}>删除</button></div>)}
 </dialog>
}
