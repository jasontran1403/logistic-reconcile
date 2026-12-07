import { Fragment, useEffect, useState } from 'react';
import { RefreshCw, Wallet, Plus, Loader2, Download, FileText, Users, CalendarRange, ChevronRight, ChevronDown } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import DateRangePicker, { fmtKey } from '../components/ui/DateRangePicker';
import { api } from '../lib/api';
import { toast } from '../store/toastStore';

// Cac loai loi de loc bao cao
const ERR_TYPES = [
  { key: 'SO_VAN_DON', label: 'Số vận đơn' },
  { key: 'DIEM_LUU_KHO', label: 'Điểm lưu kho' },
  { key: 'PHUONG_TIEN', label: 'Phương tiện vận chuyển' },
  { key: 'TONG_TRONG_LUONG', label: 'Tổng trọng lượng hàng' },
  { key: 'SO_HOA_DON', label: 'Số hóa đơn' },
  { key: 'INCO', label: 'Phương thức vận chuyển' },
  { key: 'TONG_TRI_GIA', label: 'Tổng trị giá hóa đơn' },
  { key: 'HANG_HOA', label: 'Hàng hóa' },
];

const fmtTok = (n) => (n ?? 0).toLocaleString('vi-VN');
const fmtUsd = (n) => '$' + (n ?? 0).toFixed(4);
const fmtTime = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '');

// Gom file 1 JOB thành TỪNG LẦN đối chiếu (các file cùng 1 lần được ghi cách nhau vài giây).
// files vào đã sắp xếp mới -> cũ. Trả về nhóm mới nhất ở đầu, đánh số: mới nhất = n, cũ nhất = 1.
function groupRuns(files) {
  if (!files || !files.length) return [];
  const GAP = 90 * 1000; // > 90s coi là lần đối chiếu khác
  const groups = [];
  let cur = null, prevT = null;
  for (const f of files) {
    const t = f.time ? new Date(f.time).getTime() : 0;
    if (cur && prevT != null && Math.abs(prevT - t) <= GAP) cur.files.push(f);
    else { cur = { files: [f], time: f.time }; groups.push(cur); }
    prevT = t;
  }
  const n = groups.length;
  return groups.map((g, i) => {
    const inTok = g.files.reduce((s, f) => s + (f.inputTokens || 0), 0);
    const outTok = g.files.reduce((s, f) => s + (f.outputTokens || 0), 0);
    const cost = g.files.reduce((s, f) => s + (f.costUsd || 0), 0);
    return { runNo: n - i, time: g.time, files: g.files, inTok, outTok, cost };
  });
}
const dmy = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

// SYNC = goi thang (truc tiep /v1/messages); BATCH = qua Batch API
function CallTypeBadge({ type }) {
  const batch = String(type || '').toUpperCase() === 'BATCH';
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
      batch ? 'bg-violet-500/15 text-violet-500' : 'bg-sky-500/15 text-sky-500'
    }`}>
      {batch ? 'Batch' : 'Trực tiếp'}
    </span>
  );
}

function Card({ label, value, cls, sub }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2/40 p-3">
      <p className="text-[11px] text-text-2">{label}</p>
      <p className={`text-base font-semibold ${cls || ''}`}>{value}{sub}</p>
    </div>
  );
}

export default function AdminPage() {
  const [pool, setPool] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState(null);      // user summary
  const [detail, setDetail] = useState(null); // UserUsage
  const [fund, setFund] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exp, setExp] = useState(null);       // {all:bool, ids:Set} - modal xuat bao cao
  const [exporting, setExporting] = useState(false);
  const [jobs, setJobs] = useState([]);       // thong ke theo JOB
  const [openJob, setOpenJob] = useState(null); // index JOB dang mo rong (xem file ben trong)

  const load = () => {
    setLoading(true);
    api.adminOverview().then((o) => { setPool(o.pool); setUsers(o.users); })
      .catch((e) => toast.error(e.message)).finally(() => setLoading(false));
    api.adminJobUsage().then(setJobs).catch(() => {});
  };
  useEffect(load, []);

  const openDetail = (u) => {
    setSel(u); setDetail(null);
    api.adminUsage(u.user.id).then(setDetail).catch((e) => toast.error(e.message));
  };

  const doFund = async () => {
    const amt = parseFloat(fund.amount);
    if (!amt) { toast.error('Nhập số tiền'); return; }
    setBusy(true);
    try {
      const p = await api.adminFund(amt, fund.note || '');
      setPool(p); setFund(null); load();
      toast.success('Đã nạp vào quỹ chung');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const doExport = async () => {
    const ids = exp.all ? null : [...exp.ids];
    if (!exp.all && (!ids || ids.length === 0)) { toast.error('Chọn ít nhất 1 nhân viên'); return; }
    setExporting(true);
    try {
      const errs = exp.errors && exp.errors.size ? [...exp.errors] : null;
      const blob = await api.adminReport(ids, fmtKey(exp.from), fmtKey(exp.to), errs);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-kiem-soat-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setExp(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setExporting(false);
    }
  };

  const userName = (id) => {
    const u = users.find((x) => x.user.id === id);
    return u ? (u.user.fullName || u.user.username) : (id != null ? `#${id}` : '—');
  };
  const fmtTime = (t) => { try { return t ? new Date(t).toLocaleString('vi-VN') : '—'; } catch { return '—'; } };

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-bg">
      <Navbar />
      <div className="shrink-0 flex items-center justify-end gap-2 px-4 pt-20 pb-3 border-b border-border bg-surface/60 backdrop-blur">
        <Button variant="outline" size="sm" onClick={() => setExp({ all: true, ids: new Set(), from: null, to: null, errors: new Set() })}><Download size={15} /> Export báo cáo</Button>
        <Button variant="accent" size="sm" onClick={() => setFund({ amount: '', note: '' })}><Plus size={15} /> Nạp quỹ chung</Button>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw size={15} /> Tải lại</Button>
      </div>

      {/* 4 CARD CHUNG (pool) - mọi user thấy giống nhau */}
      <div className="shrink-0 px-4 pt-3 pb-2">
        <p className="text-xs font-medium text-text-2 mb-2">Quỹ chung (tổng tất cả tài khoản)</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card label="Số dư quỹ" value={fmtUsd(pool?.balance)} cls="text-primary" />
          <Card label="Chi phí đã dùng" value={fmtUsd(pool?.totalCost)} cls="text-red-500" />
          <Card label="Token in" value={fmtTok(pool?.totalInputTokens)} />
          <Card label="Token out" value={fmtTok(pool?.totalOutputTokens)} />
        </div>
      </div>

      {/* QUẢN LÝ THEO JOB — nằm DƯỚI (order-3), chiếm hết chiều cao còn lại, tự cuộn bên trong. */}
      <div className="order-3 flex-1 min-h-0 px-4 pb-4 flex flex-col">
        <p className="shrink-0 text-xs font-medium text-text-2 mb-2">Theo JOB ({jobs.length}) — token &amp; chi phí mỗi lô (giữ cả lô/file đã xóa) · bấm 1 JOB để xem từng file</p>
        <div className="flex-1 min-h-0 rounded-xl border border-border bg-surface overflow-hidden">
          <div className="h-full overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-2/60 text-text-2 sticky top-0">
                <tr>
                  <th className="text-left px-2 py-1.5 w-6"></th>
                  <th className="text-left px-2 py-1.5">JOB</th>
                  <th className="text-left px-2 py-1.5">Tài khoản</th>
                  <th className="text-left px-2 py-1.5">Model</th>
                  <th className="text-right px-2 py-1.5">Token in</th>
                  <th className="text-right px-2 py-1.5">Token out</th>
                  <th className="text-right px-2 py-1.5">Chi phí</th>
                  <th className="text-right px-2 py-1.5">Số file đã xử lý</th>
                  <th className="text-left px-2 py-1.5">Gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {jobs.length === 0 ? (
                  <tr><td colSpan={9} className="px-2 py-4 text-center text-text-2">Chưa có dữ liệu</td></tr>
                ) : jobs.map((j, i) => {
                  const open = openJob === i;
                  return (
                    <Fragment key={i}>
                      <tr className="hover:bg-surface-2/40 cursor-pointer" onClick={() => setOpenJob(open ? null : i)}>
                        <td className="px-2 py-1.5 text-text-2">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                        <td className="px-2 py-1.5 text-text">{j.jobName || `#${j.folderId ?? '?'}`}</td>
                        <td className="px-2 py-1.5 text-text-2">{userName(j.userId)}</td>
                        <td className="px-2 py-1.5 text-text-2">{j.models}</td>
                        <td className="px-2 py-1.5 text-right">{fmtTok(j.inputTokens)}</td>
                        <td className="px-2 py-1.5 text-right">{fmtTok(j.outputTokens)}</td>
                        <td className="px-2 py-1.5 text-right text-red-500">{fmtUsd(j.costUsd)}</td>
                        <td className="px-2 py-1.5 text-right">{j.runs}</td>
                        <td className="px-2 py-1.5 text-text-2">{fmtTime(j.lastTime)}</td>
                      </tr>
                      {open && (
                        <tr className="bg-surface-2/30">
                          <td></td>
                          <td colSpan={8} className="px-2 py-2">
                            <div className="rounded-lg border border-border/60 overflow-hidden">
                              <table className="w-full text-[11px]">
                                <thead className="bg-surface-2/60 text-text-2">
                                  <tr>
                                    <th className="text-left px-2 py-1">Tên file</th>
                                    <th className="text-left px-2 py-1">Model</th>
                                    <th className="px-2 py-1">Loại</th>
                                    <th className="text-right px-2 py-1">Token in</th>
                                    <th className="text-right px-2 py-1">Token out</th>
                                    <th className="text-right px-2 py-1">Chi phí</th>
                                    <th className="text-left px-2 py-1">Thời gian</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40">
                                  {(!j.files || j.files.length === 0) ? (
                                    <tr><td colSpan={7} className="px-2 py-2 text-center text-text-2">Không có file</td></tr>
                                  ) : groupRuns(j.files).map((g) => (
                                    <Fragment key={g.runNo}>
                                      {/* phân cách theo LẦN đối chiếu (mới nhất ở trên) */}
                                      <tr className="bg-surface-2/70">
                                        <td colSpan={7} className="px-2 py-1 text-[11px] font-semibold text-text">
                                          Lần {g.runNo} · {fmtTime(g.time)} · {g.files.length} file · <span className="text-red-500">{fmtUsd(g.cost)}</span>
                                        </td>
                                      </tr>
                                      {g.files.map((f, k) => (
                                        <tr key={k} className="hover:bg-surface-2/40">
                                          <td className="px-2 py-1 pl-5 text-text break-all">{f.fileName || '—'}</td>
                                          <td className="px-2 py-1 text-text-2">{f.model}</td>
                                          <td className="px-2 py-1 text-center"><CallTypeBadge type={f.callType} /></td>
                                          <td className="px-2 py-1 text-right">{fmtTok(f.inputTokens)}</td>
                                          <td className="px-2 py-1 text-right">{fmtTok(f.outputTokens)}</td>
                                          <td className="px-2 py-1 text-right text-red-500">{fmtUsd(f.costUsd)}</td>
                                          <td className="px-2 py-1 text-text-2">{fmtTime(f.time)}</td>
                                        </tr>
                                      ))}
                                    </Fragment>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Tài khoản + chi tiết — order-2 (trên JOB), cao cố định, mỗi panel tự cuộn */}
      <div className="order-2 shrink-0 h-[38vh] px-4 pb-3 grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-4">
        {/* Danh sach user */}
        <div className="rounded-xl border border-border bg-surface overflow-hidden flex flex-col min-h-0">
          <div className="shrink-0 px-4 py-2.5 border-b border-border text-sm font-medium text-text">Tài khoản ({users.length})</div>
          {loading ? (
            <div className="p-6 text-center text-text-2"><Loader2 className="animate-spin mx-auto" /></div>
          ) : (
            <div className="divide-y divide-border/60 flex-1 min-h-0 overflow-y-auto">
              {users.map((u) => (
                <button key={u.user.id} onClick={() => openDetail(u)}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-2 transition-colors ${sel?.user.id === u.user.id ? 'bg-primary/10' : ''}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-text">{u.user.fullName || u.user.username}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${u.user.role === 'ADMIN' ? 'bg-amber-400/20 text-amber-600' : 'bg-surface-2 text-text-2'}`}>{u.user.role}</span>
                  </div>
                  <div className="text-xs text-text-2 mt-1 flex gap-3 flex-wrap">
                    <span>@{u.user.username}</span>
                    <span>Upload: {u.filesUploaded}</span>
                    <span className="text-emerald-600">Xong: {u.filesDone}</span>
                    <span>Lô: {u.lotsImport}/{u.lotsExport}</span>
                    <span className="text-red-500">{fmtUsd(u.costUsd)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chi tiet 1 user (so lieu RIENG) */}
        <div className="rounded-xl border border-border bg-surface p-4 min-h-0 overflow-y-auto">
          {!sel ? (
            <div className="h-full grid place-items-center text-text-2">Chọn 1 tài khoản để xem chi tiết</div>
          ) : !detail ? (
            <div className="p-6 text-center text-text-2"><Loader2 className="animate-spin mx-auto" /></div>
          ) : (
            <>
              <h2 className="font-semibold text-text">{sel.user.fullName || sel.user.username}</h2>
              <p className="text-xs text-text-2">@{sel.user.username} · {sel.user.email || 'không có email'}</p>

              {/* Hàng 1: 3 số RIÊNG của user */}
              <div className="grid grid-cols-3 gap-2 mt-4">
                <Card label="Đã sử dụng" value={fmtUsd(detail.costUsd)} cls="text-red-500" />
                <Card label="Token in" value={fmtTok(detail.inputTokens)} />
                <Card label="Token out" value={fmtTok(detail.outputTokens)} />
              </div>
              {/* Hàng 2: file upload / xử lý xong (done/total) / số lô (nhập/xuất) */}
              <div className="grid grid-cols-3 gap-2 mt-2">
                <Card label="File đã upload" value={detail.filesUploaded} />
                <Card label="Đã xử lý"
                  value={<span className="text-emerald-600">{detail.filesDone}</span>}
                  sub={<span className="text-text-2">/{detail.filesUploaded}</span>} />
                <Card label="Số lô (Nhập/Xuất)" value={`${detail.lotsImport}/${detail.lotsExport}`} />
              </div>

              <p className="text-xs font-medium text-text-2 mt-4 mb-1">Lịch sử usage (100 gần nhất)</p>
              <div className="rounded-lg border border-border overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-2/60 text-text-2 sticky top-0">
                    <tr><th className="text-left px-2 py-1">Thời gian</th><th className="text-left px-2 py-1">Model</th><th className="px-2 py-1">Loại</th><th className="text-right px-2 py-1">In</th><th className="text-right px-2 py-1">Out</th><th className="text-right px-2 py-1">Chi phí</th></tr>
                  </thead>
                  <tbody>
                    {detail.recentUsage.length === 0 && <tr><td colSpan={6} className="text-center py-3 text-text-2">Chưa có</td></tr>}
                    {detail.recentUsage.map((r, i) => (
                      <tr key={i} className="border-t border-border/50">
                        <td className="px-2 py-1">{fmtTime(r.time)}</td>
                        <td className="px-2 py-1">{r.model}</td>
                        <td className="px-2 py-1 text-center"><CallTypeBadge type={r.callType} /></td>
                        <td className="px-2 py-1 text-right">{fmtTok(r.inputTokens)}</td>
                        <td className="px-2 py-1 text-right">{fmtTok(r.outputTokens)}</td>
                        <td className="px-2 py-1 text-right">{fmtUsd(r.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal open={!!fund} onClose={() => !busy && setFund(null)} size="lg"
        title="Nạp quỹ chung" icon={<Wallet size={18} />}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setFund(null)} disabled={busy}>Hủy</Button>
            <Button variant="accent" size="sm" onClick={doFund} disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Nạp
            </Button>
          </div>
        }>
        {fund && (
          <div className="space-y-3">
            <div className="space-y-2">
              <input autoFocus type="number" step="0.01" value={fund.amount}
                onChange={(e) => setFund({ ...fund, amount: e.target.value })} placeholder="Số tiền (USD)"
                className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
              <input value={fund.note} onChange={(e) => setFund({ ...fund, note: e.target.value })} placeholder="Ghi chú (tùy chọn)"
                className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
            </div>

            {/* Lịch sử nạp quỹ chung — nằm trong modal */}
            <div className="border-t border-border/60 pt-3">
              <p className="text-xs font-medium text-text-2 mb-1.5 flex items-center gap-1"><Wallet size={13} /> Lịch sử nạp quỹ chung</p>
              <div className="rounded-xl border border-border overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-2/60 text-text-2 sticky top-0">
                    <tr><th className="text-left px-3 py-1.5">Thời gian</th><th className="text-right px-3 py-1.5">Số tiền</th><th className="text-left px-3 py-1.5">Ghi chú</th></tr>
                  </thead>
                  <tbody>
                    {(!pool || pool.recentFunds.length === 0) && <tr><td colSpan={3} className="text-center py-3 text-text-2">Chưa có</td></tr>}
                    {pool?.recentFunds.map((r, i) => (
                      <tr key={i} className="border-t border-border/50">
                        <td className="px-3 py-1.5">{fmtTime(r.time)}</td>
                        <td className="px-3 py-1.5 text-right text-emerald-600">{fmtUsd(r.amount)}</td>
                        <td className="px-3 py-1.5">{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal xuat bao cao PDF: Tat ca / chon nhieu nhan vien + khoang thoi gian */}
      <Modal open={!!exp} onClose={() => !exporting && setExp(null)} size="lg"
        title="Xuất báo cáo kiểm soát (PDF)" icon={<FileText size={18} />}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setExp(null)} disabled={exporting}>Hủy</Button>
            <Button variant="accent" size="sm" onClick={doExport} disabled={exporting}>
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {exporting ? 'Đang tạo…' : 'Xuất PDF'}
            </Button>
          </div>
        }>
        {exp && (
          <div className="relative space-y-3">
            {exporting && (
              <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-surface/85 backdrop-blur-sm">
                <div className="text-center">
                  <div className="relative mx-auto mb-3 w-14 h-14">
                    <span className="absolute inset-0 rounded-2xl bg-primary/20 animate-ping" />
                    <span className="absolute inset-0 grid place-items-center rounded-2xl bg-primary text-on-primary">
                      <FileText size={24} />
                    </span>
                  </div>
                  <p className="text-sm font-medium text-text">Đang tạo báo cáo PDF…</p>
                  <p className="text-xs text-text-2 mt-1">Đang tổng hợp &amp; dựng file, vui lòng đợi</p>
                </div>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="radio" checked={exp.all} onChange={() => setExp({ ...exp, all: true })} />
              <span className="font-medium text-text">Tất cả nhân viên</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="radio" checked={!exp.all} onChange={() => setExp({ ...exp, all: false })} />
              <span className="font-medium text-text flex items-center gap-1"><Users size={14} /> Chọn nhân viên</span>
            </label>
            {!exp.all && (
              <div className="rounded-lg border border-border max-h-60 overflow-y-auto divide-y divide-border/60">
                {users.map((u) => {
                  const on = exp.ids.has(u.user.id);
                  return (
                    <label key={u.user.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-surface-2">
                      <input type="checkbox" checked={on} onChange={() => {
                        const ids = new Set(exp.ids);
                        on ? ids.delete(u.user.id) : ids.add(u.user.id);
                        setExp({ ...exp, ids });
                      }} />
                      <span className="text-text">{u.user.fullName || u.user.username}</span>
                      <span className="text-text-2 text-xs">@{u.user.username}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Khoang thoi gian - lich 2 thang */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-text flex items-center gap-1"><CalendarRange size={14} /> Khoảng thời gian</span>
                <button type="button" onClick={() => setExp({ ...exp, from: null, to: null })}
                  className="text-xs text-text-2 hover:text-text underline">Tất cả thời gian</button>
              </div>
              <p className="text-xs text-text-2 mb-2">
                {exp.from ? `${dmy(exp.from)}${exp.to ? ' → ' + dmy(exp.to) : ' → …'}` : 'Chưa chọn — lấy tất cả các lô'}
              </p>
              <DateRangePicker from={exp.from} to={exp.to} onChange={(f, t) => setExp({ ...exp, from: f, to: t })} />
            </div>

            {/* Loc theo loai loi sai (chon nhieu) */}
            <div className="border-t border-border/60 pt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-text">Lọc theo lỗi sai</span>
                <button type="button" onClick={() => setExp({ ...exp, errors: new Set() })}
                  className="text-xs text-text-2 hover:text-text underline">Tất cả lỗi</button>
              </div>
              <p className="text-xs text-text-2 mb-2">
                {exp.errors && exp.errors.size ? `Chỉ xuất tờ khai có: ${[...exp.errors].length} loại lỗi` : 'Không lọc — xuất tất cả tờ khai'}
              </p>
              <div className="flex flex-wrap gap-2">
                {ERR_TYPES.map((et) => {
                  const on = exp.errors?.has(et.key);
                  return (
                    <button key={et.key} type="button"
                      onClick={() => {
                        const s = new Set(exp.errors);
                        on ? s.delete(et.key) : s.add(et.key);
                        setExp({ ...exp, errors: s });
                      }}
                      className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${on
                        ? 'bg-primary/15 border-primary/50 text-text'
                        : 'border-border text-text-2 hover:text-text hover:border-border/80'}`}>
                      {et.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
