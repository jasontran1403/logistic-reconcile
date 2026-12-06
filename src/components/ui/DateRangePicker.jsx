import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
  'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

const sameDay = (a, b) => a && b &&
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function fmtKey(d) {
  if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthMatrix(y, m) {
  const first = new Date(y, m, 1);
  const startIdx = (first.getDay() + 6) % 7; // T2 = 0
  const cells = [];
  for (let i = 0; i < startIdx; i++) cells.push(null);
  const dim = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= dim; d++) cells.push(new Date(y, m, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Chon khoang ngay, hien 2 thang canh nhau. */
export default function DateRangePicker({ from, to, onChange }) {
  const [view, setView] = useState(() => {
    const b = from || new Date();
    return new Date(b.getFullYear(), b.getMonth(), 1);
  });
  const [hover, setHover] = useState(null);

  const pick = (d) => {
    if (!from || (from && to)) onChange(d, null);
    else if (d < from) onChange(d, null);
    else onChange(from, d);
  };

  const end = to || (from && hover && hover > from ? hover : null);
  const inRange = (d) => from && end && d >= from && d <= end;

  const renderMonth = (base) => {
    const y = base.getFullYear(), m = base.getMonth();
    return (
      <div className="flex-1 min-w-0">
        <div className="text-center text-sm font-medium text-text mb-2">{MONTHS[m]} {y}</div>
        <div className="grid grid-cols-7 gap-0.5 text-[10px] text-text-2 mb-1">
          {WD.map((w) => <div key={w} className="text-center py-0.5">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {monthMatrix(y, m).map((d, i) => d === null ? <div key={i} /> : (
            <button key={i} type="button" onClick={() => pick(d)} onMouseEnter={() => setHover(d)}
              className={`h-8 rounded-md text-xs transition-colors
                ${sameDay(d, from) || sameDay(d, to)
                  ? 'bg-primary text-on-primary font-semibold'
                  : inRange(d) ? 'bg-primary/15 text-text' : 'hover:bg-surface-2 text-text'}`}>
              {d.getDate()}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const right = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  return (
    <div className="rounded-xl border border-border bg-surface-2/30 p-3">
      <div className="flex items-center justify-between mb-1">
        <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
          className="p-1.5 rounded-lg hover:bg-surface-2 text-text-2"><ChevronLeft size={16} /></button>
        <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
          className="p-1.5 rounded-lg hover:bg-surface-2 text-text-2"><ChevronRight size={16} /></button>
      </div>
      <div className="flex gap-4" onMouseLeave={() => setHover(null)}>
        {renderMonth(view)}
        {renderMonth(right)}
      </div>
    </div>
  );
}
