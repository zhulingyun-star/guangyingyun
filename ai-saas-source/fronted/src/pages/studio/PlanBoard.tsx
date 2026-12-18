import {useState} from 'react';
import {Check,LockKeyhole,PencilLine,ChevronDown} from 'lucide-react';
import type {Strategy} from './SimpleStage';
import './plan.css';

const modes:Record<Strategy,string>={
 '只换前三秒':'开场','不同卖点':'卖点','不同场景':'场景','不同人群':'人群','AI 自动探索':'自由探索','相同要求多次生成':'不改脚本'
};
const hints:Record<Strategy,string>={
 '只换前三秒':'开场 3 秒后，沿用同一套展示和收尾。','不同卖点':'用同一拍法展示不同商品细节。','不同场景':'保持脚本和人群，只替换拍摄地点。','不同人群':'保持商品与场景，只调整对谁说、怎么说。','AI 自动探索':'各版允许同时改变多个要素，适合找方向。','相同要求多次生成':'使用同一套要求，比较不同生成结果。'
};
export type Field='人群'|'卖点'|'场景'|'开场'|'展示'|'收尾';
type Brief=Record<Field,string>;
export type PlanData={
 brief:Brief;fixed:Field[];variable:string;strategy:Strategy;rows:{name:string;idea:string;original:string}[];text:string;
};
export function makePlan(input:string,points:string[],scene:string,notes:Record<string,string>,strategy:Strategy,n:number,duration:number):PlanData{
 const text=input.trim();
 const match=(re:RegExp,fallback:string)=>text.match(re)?.[0]||fallback;
 const audience=match(/大学生|学生党|上班族|年轻女性|职场新人|宝妈|通勤族|运动爱好者|年轻男性/,/早八|校园/.test(text)?'学生党':'日常通勤人群');
 const setting=scene||match(/校园|地铁站|办公室|街头|公园|咖啡店|健身房|家中|户外/,/早八/.test(text)?'清晨校园':'日常街景');
 const feature=match(/(?:突出|主打|强调)([^，。；！\n]{2,28})/,'').replace(/^(突出|主打|强调)/,'')||points[0]||'外观与使用细节';
 const defaults:Brief={'人群':audience,'场景':setting,'卖点':feature,'开场':text ? '从「'+text.split(/[。！？]/)[0].slice(0,46)+'」切入，第一镜展示商品。' : '从使用场景切入，第一镜让商品出现在画面中。','展示':'从整体切到细节，以实际使用过程展示卖点。','收尾':'回到商品全貌，以一句自然的选购建议收尾。'};
 const brief={...defaults};
 for(const key of Object.keys(brief) as Field[])brief[key]=notes[key]?.trim()||defaults[key];
 const variable=n===1?'':modes[strategy];
 const fixed=(Object.keys(brief) as Field[]).filter(k=>k!==variable && !(variable==='自由探索'&&['人群','场景','开场'].includes(k)));
 const titles:Record<Strategy,string[]>={
 '只换前三秒':['提问开场','视觉反差','效果前置','细节悬念','第一视角'],
 '不同卖点':['主推卖点','细节展示','使用体验','整体造型','工艺特写'],
 '不同场景':['原场景','室内','出行','休闲','生活'],
 '不同人群':['核心人群','新人','家庭','体验派','细节控'],
 'AI 自动探索':['日常叙事','细节实测','人物口播','场景对比','创意转场'],
 '相同要求多次生成':[]};
 const ideas:Record<Strategy,string[]>={
 '只换前三秒':[/早八|校园/.test(brief.场景+text)?'早八只剩五分钟，今天怎么搭？':'出门前，你会怎么选？第一秒切入使用场景。','同一机位快速切换两套造型，让商品保持在画面中心。','先给出使用后的完整效果，再推近商品。','先拍局部纹理，镜头拉远揭晓商品。','跟随主角视线，伸手拿起商品。'],
 '不同卖点':[brief.卖点,points[1]||'放大局部，展示真实材质纹理。',points[2]||'演示日常使用中的操作细节。','多角度展示商品轮廓。','展示边缘与接缝的处理。'],
 '不同场景':[brief.场景,...['明亮的室内窗边','地铁站出口','周末公园','街角咖啡店','办公桌旁'].filter(x=>!x.includes(brief.场景))],
 '不同人群':[brief.人群,...['初入职场的新人','家庭采购者','周末出游人群','关注质感细节的消费者','学生党'].filter(x=>x!==brief.人群)],
 'AI 自动探索':['从日常出门的动作切入，顺势展示商品。','近距离记录真实使用细节，不加夸张特效。','让主角用一句亲身感受切入。','相同动作跨两个地点转场。','用遮挡转场展示商品不同角度。'],
 '相同要求多次生成':[]};
 const rows=n===1||variable==='不改脚本'?[]:Array.from({length:n},(_,i)=>{
   const original=ideas[strategy][i]||brief.开场;
   return {name:titles[strategy][i],idea:notes[strategy+i]?.trim()||original,original};
 });
 const summary=fixed.map(k=>k+'：'+brief[k]).join('；');
 return {brief,fixed,variable,strategy,rows,text:['本轮方案 · '+n+' 条（优先采用以下创作要求）',summary,...(n>1?[strategy+' · '+(duration===3&&variable==='开场'?'3 秒短片分别尝试不同开场。':hints[strategy])]:[]),...rows.map((x,i)=>String.fromCharCode(65+i)+' · '+x.name+'：'+x.idea)].join('\n')};
}
export default function PlanBoard({plan,change,write,count,duration}:{plan:PlanData;change:(s:Strategy)=>void;write:(key:string,value:string)=>void;count:number;duration:number}){
 const [focus,setFocus]=useState('');
 const [draft,setDraft]=useState('');
  const [previous,remember]=useState('');
  const cancel=()=>{write(focus,previous);setFocus('')};
 const [details,toggle]=useState(false);
 const start=(key:string,value:string)=>{setFocus(key);remember(value);setDraft(value)};
 const editor=(key:string)=><div className="dp-editor">
   <textarea autoFocus aria-label="方案文案" maxLength={180} value={draft} onChange={e=>{setDraft(e.target.value);write(key,e.target.value)}} onKeyDown={e=>{if(e.key==='Escape')cancel()}}/>
   <div><button onClick={()=>{write(key,'');setFocus('')}}>恢复默认</button><button onClick={cancel}>取消</button><button disabled={!draft.trim()} onClick={()=>{write(key,draft.trim());setFocus('')}}>保存</button></div>
 </div>;
 const field=(k:Field)=><div className="dp-field" key={k}><small>{k}</small>
 {focus===k?editor(k):<button aria-label={'编辑'+k} onClick={()=>start(k,plan.brief[k])}>{plan.brief[k]}<PencilLine size={13}/></button>}</div>;
 return <section className="dp-board">
 {count>1&&<>
 <header><strong>本轮变化</strong><small>{count} 个版本</small></header>
 <div className="dp-switch">{(Object.keys(modes) as Strategy[]).map(k=><button key={k} aria-pressed={plan.strategy===k} onClick={()=>{setFocus('');change(k)}}>{plan.strategy===k&&<Check size={14}/>}{k}</button>)}</div>
 <div className="dp-hint"><LockKeyhole size={13}/><span>保持一致 · 商品、画幅、时长、风格{plan.fixed.length>0?'、'+plan.fixed.join('、'):''}</span></div>
 </>}
 <div className="dp-facts">{plan.fixed.filter(k=>['人群','卖点','场景'].includes(k)).map(field)}</div>
 {plan.rows.length>0&&<div className="dp-list">
   <header><strong>{plan.variable==='自由探索'?'创意方向':'分版'+plan.variable}</strong><small>{duration===3&&plan.variable==='开场'?'3 秒短片分别尝试不同开场。':hints[plan.strategy]}</small></header>
   {plan.rows.map((row,i)=>{const key=plan.strategy+i;return <div key={key} className="dp-row">
     <i>{String.fromCharCode(65+i)}</i><b>{row.name}</b>
     {focus===key?editor(key):<button aria-label={'编辑'+row.name} onClick={()=>start(key,row.idea)}>{row.idea}<PencilLine size={14}/></button>}
   </div>})}
 </div>}
 {count>1&&<button className="dp-open" aria-expanded={details} onClick={()=>toggle(!details)}>共同脚本 <ChevronDown size={14}/></button>}
 {(count===1||details)&&<div className="dp-story">{plan.fixed.filter(k=>['开场','展示','收尾'].includes(k)).map(field)}</div>}
 </section>
}
