import { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import ZoomPanView from './ZoomPanView';
import { api } from '../../lib/api';
import { ContentSkeleton } from '../ui/Skeleton';

/* ---------------- helpers ---------------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const colLetter = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const argbToHex = (argb) => (!argb ? null : '#' + (argb.length === 8 ? argb.slice(2) : argb));

const BW = { thin: '1px', hair: '1px', medium: '2px', thick: '3px', double: '3px', dotted: '1px', dashed: '1px', mediumDashed: '2px', dashDot: '1px', mediumDashDot: '2px', slantDashDot: '2px', mediumDashDotDot: '2px', dashDotDot: '1px' };
const BS = { double: 'double', dotted: 'dotted', dashed: 'dashed', mediumDashed: 'dashed', dashDot: 'dashed', mediumDashDot: 'dashed', slantDashDot: 'dashed', dashDotDot: 'dashed', mediumDashDotDot: 'dashed' };
function borderCss(b) {
  if (!b || !b.style) return null;
  const w = BW[b.style] || '1px';
  const s = BS[b.style] || 'solid';
  const c = argbToHex(b.color && b.color.argb) || '#333';
  return `${w} ${s} ${c}`;
}

// Mau highlight theo trang thai doi chieu (khop mau voi PdfPreview)
const STATUS = {
  MATCH: { bg: 'rgba(34,197,94,.30)', bd: '#22c55e' },
  MISMATCH: { bg: 'rgba(255,153,50,.35)', bd: '#ff9932' },
  MISSING: { bg: 'rgba(239,68,68,.26)', bd: '#ef4444' },
};

function colPx(col) {
  if (!col) return 64;
  if (col.wpx) return Math.round(col.wpx);
  if (col.wch) return Math.round(col.wch * 7 + 5);
  if (col.width) return Math.round(col.width * 7 + 5);
  return 64;
}

function cellStyle(ejsCell, sjsCell) {
  const st = (ejsCell && ejsCell.style) || {};
  const s = [];
  const f = st.font || {};
  if (f.bold) s.push('font-weight:700');
  if (f.italic) s.push('font-style:italic');
  if (f.size) s.push(`font-size:${Math.round(f.size * 1.33)}px`);
  if (f.name) s.push(`font-family:'${f.name}',Calibri,Arial,sans-serif`);
  const fc = argbToHex(f.color && f.color.argb); if (fc) s.push(`color:${fc}`);

  if (st.fill && st.fill.type === 'pattern' && st.fill.pattern === 'solid') {
    const bg = argbToHex(st.fill.fgColor && st.fill.fgColor.argb); if (bg) s.push(`background:${bg}`);
  }
  const al = st.alignment || {};
  const ht = al.horizontal || (sjsCell && sjsCell.t === 'n' ? 'right' : 'left');
  s.push(`text-align:${ht}`);
  if (al.vertical) s.push(`vertical-align:${al.vertical === 'middle' ? 'middle' : al.vertical}`);
  s.push(al.wrapText ? 'white-space:normal;word-break:break-word' : 'white-space:nowrap');

  const bd = st.border || {};
  ['top', 'left', 'right', 'bottom'].forEach((side) => {
    const b = borderCss(bd[side]); if (b) s.push(`border-${side}:${b}`);
  });
  return s.join(';');
}

// Dung 1 sheet. Moi td gan data-ref = toa do O (vd "H12") de highlight theo cellRef.
function renderSheet(ws, ejsWs) {
  if (!ws['!ref']) return '<div style="padding:16px;color:#55615d">Sheet trống</div>';
  const range = XLSX.utils.decode_range(ws['!ref']);
  const merges = ws['!merges'] || [];
  const cols = ws['!cols'] || [];
  const rows = ws['!rows'] || [];

  const covered = new Set(); const anchor = {};
  merges.forEach((m) => {
    for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++)
      if (!(r === m.s.r && c === m.s.c)) covered.add(r + '_' + c);
    anchor[m.s.r + '_' + m.s.c] = { cs: m.e.c - m.s.c + 1, rs: m.e.r - m.s.r + 1 };
  });

  let h = '<table class="xl"><colgroup><col class="idx">';
  for (let c = range.s.c; c <= range.e.c; c++) h += `<col style="width:${colPx(cols[c])}px">`;
  h += '</colgroup><thead><tr><th class="hdr corner"></th>';
  for (let c = range.s.c; c <= range.e.c; c++) h += `<th class="hdr">${colLetter(c + 1)}</th>`;
  h += '</tr></thead><tbody>';

  for (let r = range.s.r; r <= range.e.r; r++) {
    const ejsH = ejsWs ? ejsWs.getRow(r + 1).height : null;
    const hpx = ejsH ? Math.round(ejsH * 1.33) : (rows[r] && rows[r].hpx ? Math.round(rows[r].hpx) : 18);
    h += `<tr style="height:${hpx}px"><th class="hdr rowh">${r + 1}</th>`;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const key = r + '_' + c;
      if (covered.has(key)) continue;
      const a = anchor[key];
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      let val = ''; if (cell) val = cell.w != null ? cell.w : (cell.v != null ? String(cell.v) : '');
      const styleStr = ejsWs ? cellStyle(ejsWs.getCell(r + 1, c + 1), cell)
        : (cell && cell.t === 'n' ? 'text-align:right' : '');
      const span = a ? ` colspan="${a.cs}" rowspan="${a.rs}"` : '';
      h += `<td data-ref="${ref}" style="${styleStr}"${span}>${esc(val)}</td>`;
    }
    h += '</tr>';
  }
  return h + '</tbody></table>';
}

async function buildSheets(buf, ext) {
  const sjs = XLSX.read(buf, { type: 'array' });
  let ejsWb = null;
  if (ext === 'xlsx' || ext === 'xlsm') {
    try { ejsWb = new ExcelJS.Workbook(); await ejsWb.xlsx.load(buf); } catch { ejsWb = null; }
  }
  return sjs.SheetNames.map((name) => ({
    name,
    html: renderSheet(sjs.Sheets[name], ejsWb ? ejsWb.getWorksheet(name) : null),
  }));
}

/**
 * Preview file bang tinh. highlights = [{cellRef, status, tooltip, ...hl}] -> to mau O + hover.
 */
export default function SheetPreview({ relativePath, highlights = [], onHover }) {
  const [sheets, setSheets] = useState([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const gridRef = useRef(null);
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;

  useEffect(() => {
    let alive = true;
    setLoading(true); setError(''); setSheets([]); setActive(0);
    const ext = (relativePath.split('.').pop() || '').toLowerCase();
    fetch(api.fileUrl(relativePath))
      .then((r) => r.arrayBuffer())
      .then(async (buf) => { const s = await buildSheets(buf, ext); if (alive) setSheets(s); })
      .catch((e) => { if (alive) setError('Không đọc được file: ' + e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [relativePath]);

  const html = useMemo(() => sheets[active]?.html || '', [sheets, active]);

  // Tu chon sheet chua O can highlight (to khai thuong 1 sheet; phong khi nhieu sheet)
  useEffect(() => {
    if (!highlights.length || !sheets.length) return;
    const ref = highlights.find((h) => h.cellRef)?.cellRef;
    if (!ref) return;
    const i = sheets.findIndex((s) => s.html.includes(`data-ref="${ref}"`));
    if (i >= 0 && i !== active) setActive(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets, highlights]);

  // To mau O theo cellRef + gan hover (chay lai sau khi html/highlights doi)
  useEffect(() => {
    const root = gridRef.current;
    if (!root) return;
    const applied = [];
    for (const hl of highlights) {
      if (!hl.cellRef) continue;
      const td = root.querySelector(`td[data-ref="${hl.cellRef}"]`);
      if (!td) continue;
      const st = STATUS[hl.status] || STATUS.MISSING;
      td.style.setProperty('background', st.bg, 'important');
      td.style.outline = `2px solid ${st.bd}`;
      td.style.outlineOffset = '-2px';
      td.style.cursor = 'help';
      if (hl.tooltip) td.title = hl.tooltip;
      const enter = () => onHoverRef.current && onHoverRef.current(hl);
      const leave = () => onHoverRef.current && onHoverRef.current(null);
      td.addEventListener('mouseenter', enter);
      td.addEventListener('mouseleave', leave);
      applied.push({ td, enter, leave });
    }
    return () => {
      applied.forEach(({ td, enter, leave }) => {
        td.removeEventListener('mouseenter', enter);
        td.removeEventListener('mouseleave', leave);
        td.style.outline = ''; td.style.cursor = '';
      });
    };
  }, [html, highlights]);

  if (loading) return <ContentSkeleton />;
  if (error) return <div className="h-full flex items-center justify-center text-red-500 text-sm">{error}</div>;

  return (
    <div className="h-full flex flex-col">
      {sheets.length > 1 && (
        <div className="flex gap-1 mb-2 overflow-x-auto shrink-0">
          {sheets.map((s, i) => (
            <button key={s.name + i} onClick={() => setActive(i)}
              className={`px-3 py-1 rounded-lg text-xs whitespace-nowrap border
                ${i === active ? 'bg-primary text-on-primary border-primary' : 'bg-surface border-border text-text-2'}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      <ZoomPanView className="flex-1 bg-white" fitOnLoad fitKey={`${relativePath}|${active}`}>
        <div ref={gridRef} className="ddc-xlsx" dangerouslySetInnerHTML={{ __html: html }} />
      </ZoomPanView>
      <style>{`
        .ddc-xlsx .xl { border-collapse: collapse; table-layout: fixed; font-size: 14px; line-height: 1.15;
          color: #000; background: #fff; font-family: Calibri, Arial, sans-serif; }
        .ddc-xlsx .xl col { border: 1px solid #e6e9e8; }
        .ddc-xlsx .xl tr  { border: 1px solid #e6e9e8; }
        .ddc-xlsx .xl td, .ddc-xlsx .xl th {
          padding: 0 4px; overflow: hidden; vertical-align: bottom; box-sizing: border-box; }
        .ddc-xlsx .xl col.idx { width: 46px; }
        .ddc-xlsx .xl th.hdr { background: #f1f3f2; color: #55615d; text-align: center;
          font-weight: 600; font-size: 11px; border: 1px solid #d6dcda; vertical-align: middle; }
        .ddc-xlsx .xl th.rowh { width: 46px; }
      `}</style>
    </div>
  );
}
