import './quick-filter.css';

export default function QuickFilter({ label, value, change }: {
  label: string; value: string; change: (value:string)=>void;
}) {
  return <input className="gy-quick" type="search" aria-label={label} placeholder={label}
    value={value} onChange={e=>change(e.target.value)}
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();change('')}}} />;
}
