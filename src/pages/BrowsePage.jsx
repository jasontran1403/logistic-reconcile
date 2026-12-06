import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw, PanelLeftClose, PanelLeft, Folder, FolderPlus, FolderX, Upload,
  Loader2, FolderTree as FolderTreeIcon, Database, GitCompareArrows, Trash2, CheckCircle2, Search, X, Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { toast } from '../store/toastStore';
import { useUploadStore } from '../store/uploadStore';
import { useAuthStore } from '../store/authStore';
import FolderTree from '../components/browse/FolderTree';
import FilePreview from '../components/preview/FilePreview';
import UploadModal from '../components/upload/UploadModal';
import ProgressFab from '../components/upload/ProgressFab';
import Navbar from '../components/layout/Navbar';
import ProcessModal from '../components/extract/ProcessModal';
import { useProcessStore } from '../store/processStore';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import ErrorState from '../components/ui/ErrorState';
import { TreeSkeleton, ContentSkeleton } from '../components/ui/Skeleton';
import { formatBytes } from '../lib/format';
import { displayPath } from '../lib/pathMeta';

const CHILD_HINT = {
  FLOW_ROOT: 'Tên tháng dạng MM.yyyy (vd 12.2026)',
  MONTH: 'Tên ngày dạng dd.MM (vd 04.12)',
  DAY: 'Tên lô (vd LG26120129 - AWB ...)',
};

const RE_MONTH = /^(\d{2})\.(\d{4})$/; // MM.yyyy
const RE_DAY = /^(\d{2})\.(\d{2})$/;   // dd.MM

// So sanh GIAM DAN: thang theo nam roi thang; ngay theo thang roi ngay; con lai theo chuoi
function cmpDesc(a, b) {
  const am = RE_MONTH.exec(a.name), bm = RE_MONTH.exec(b.name);
  if (am && bm) {
    if (+am[2] !== +bm[2]) return +bm[2] - +am[2]; // nam giam dan
    return +bm[1] - +am[1];                          // thang giam dan
  }
  const ad = RE_DAY.exec(a.name), bd = RE_DAY.exec(b.name);
  if (ad && bd) {
    if (+ad[2] !== +bd[2]) return +bd[2] - +ad[2]; // thang giam dan
    return +bd[1] - +ad[1];                          // ngay giam dan
  }
  return b.name.localeCompare(a.name, undefined, { numeric: true });
}

function sortTreeDesc(nodes) {
  return [...(nodes || [])]
    .sort(cmpDesc)
    .map((n) => ({ ...n, children: n.children ? sortTreeDesc(n.children) : n.children }));
}

export default function BrowsePage() {
  const { flow } = useParams();
  const FLOW = flow === 'export' ? 'EXPORT' : 'IMPORT';

  const me = useAuthStore((s) => s.user);
  const isAdmin = me?.role === 'ADMIN';
  const [users, setUsers] = useState([]);
  const [viewUserId, setViewUserId] = useState(null); // admin: user dang xem
  // Admin phai chon user truoc moi hien cay; user thuong = chinh minh
  const ownerId = isAdmin ? viewUserId : null;
  const ready = !isAdmin || viewUserId != null;
  const viewingOther = isAdmin && viewUserId != null && viewUserId !== me?.id; // chi doc

  const [flowsData, setFlowsData] = useState([]); // [{flow, root, tree}] - hien ca Nhap-khau + Xuat-khau
  const [loadingTree, setLoadingTree] = useState(true);
  const [treeError, setTreeError] = useState('');

  const [selected, setSelected] = useState(null);
  const [content, setContent] = useState(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState('');
  const [fileIndex, setFileIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const refreshProcess = useProcessStore((s) => s.refresh);
  const processRunning = useProcessStore((s) => s.isRunning());
  const [ctx, setCtx] = useState(null);            // {node,x,y}
  const [newFolder, setNewFolder] = useState(null); // {parent}
  const [newName, setNewName] = useState('');
  const [confirm, setConfirm] = useState(null);     // {title,message,onYes,confirmLabel}
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [searchRes, setSearchRes] = useState(null); // {expandIds, folderHitIds, files}

  const uploadPhase = useUploadStore((s) => s.phase);

  // Cay thu muc = CA 2 node goc (Nhap-khau + Xuat-khau) + cac thang ben trong moi cai
  const treeNodes = useMemo(() =>
    flowsData.filter((f) => f.root).map((f) => ({
      id: f.root.id, name: f.root.name, relativePath: f.root.relativePath,
      level: 'FLOW_ROOT', flow: f.flow, children: sortTreeDesc(f.tree), fileCount: 0,
    })), [flowsData]);

  // Tu mo nhanh con dau tien (moi nhat): goc -> thang moi nhat -> ngay -> lo
  const defaultOpenIds = useMemo(() => {
    const ids = new Set();
    let cur = treeNodes[0]?.children?.[0];
    while (cur) { ids.add(cur.id); cur = cur.children?.[0]; }
    return ids;
  }, [treeNodes]);

  // Tim kiem: mo rong + highlight folder/file trung ten
  const openIds = useMemo(() => {
    const ids = new Set(defaultOpenIds);
    (searchRes?.expandIds || []).forEach((id) => ids.add(id));
    return ids;
  }, [defaultOpenIds, searchRes]);
  const highlightFolderIds = useMemo(() => new Set(searchRes?.folderHitIds || []), [searchRes]);
  const fileHitPaths = useMemo(
    () => new Set((searchRes?.files || []).map((f) => f.relativePath)), [searchRes]);

  // Admin: nap danh sach user de chon
  useEffect(() => {
    if (!isAdmin) return;
    api.adminOverview().then((o) => setUsers(o.users.map((u) => u.user))).catch(() => {});
  }, [isAdmin]);

  // Goi API tim kiem (debounce)
  useEffect(() => {
    const q = search.trim();
    if (!q || !ready) { setSearchRes(null); return; }
    const t = setTimeout(() => {
      // Tim ca 2 luong roi gop
      Promise.all([api.browseSearch('IMPORT', q, ownerId), api.browseSearch('EXPORT', q, ownerId)])
        .then(([a, b]) => setSearchRes({
          expandIds: [...(a.expandIds || []), ...(b.expandIds || [])],
          folderHitIds: [...(a.folderHitIds || []), ...(b.folderHitIds || [])],
          files: [...(a.files || []), ...(b.files || [])],
        })).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [search, ownerId, ready]);

  const loadTree = () => {
    if (!ready) { setFlowsData([]); return; }
    setLoadingTree(true); setTreeError('');
    Promise.all([
      Promise.all([api.folderRoot('IMPORT', ownerId), api.tree('IMPORT', ownerId)]),
      Promise.all([api.folderRoot('EXPORT', ownerId), api.tree('EXPORT', ownerId)]),
    ])
      .then(([imp, exp]) => setFlowsData([
        { flow: 'IMPORT', root: imp[0], tree: imp[1] },
        { flow: 'EXPORT', root: exp[0], tree: exp[1] },
      ]))
      .catch((e) => { setTreeError(e.message); toast.error(e.message); })
      .finally(() => setLoadingTree(false));
  };
  // Nap lai khi doi user dang xem (luon hien ca 2 luong)
  useEffect(() => { setSelected(null); loadTree(); /* eslint-disable-next-line */ }, [ownerId, ready]);
  useEffect(() => { refreshProcess(); }, [refreshProcess]);

  // Reload cay sau khi upload xong
  useEffect(() => { if (uploadPhase === 'done') loadTree(); /* eslint-disable-next-line */ }, [uploadPhase]);

  // Dong context menu khi click ra ngoai
  useEffect(() => {
    const h = () => setCtx(null);
    window.addEventListener('click', h);
    return () => window.removeEventListener('click', h);
  }, []);

  useEffect(() => {
    if (!selected) { setContent(null); return; }
    setLoadingContent(true); setContentError(''); setFileIndex(0);
    api.folderContent(selected.id)
      .then(setContent)
      .catch((e) => { setContentError(e.message); toast.error(e.message); })
      .finally(() => setLoadingContent(false));
  }, [selected]);

  const files = content?.files || [];
  const extractedCount = useMemo(() => files.filter((f) => f.extracted).length, [files]);

  const reloadContent = () => {
    if (!selected) return;
    api.folderContent(selected.id).then(setContent).catch((e) => toast.error(e.message));
  };

  // Xu ly xong -> reload de file chuyen mau xanh
  const prevRunning = useRef(false);
  useEffect(() => {
    if (prevRunning.current && !processRunning) reloadContent();
    prevRunning.current = processRunning;
    // eslint-disable-next-line
  }, [processRunning]);

  // Xoa data xu ly cua 1 file (giu file goc)
  const askRemoveFile = (file) => setConfirm({
    title: 'Xóa data đã xử lý',
    message: `Xóa dữ liệu đã trích xuất của “${file.fileName}”? File gốc vẫn giữ nguyên, lần xử lý sau sẽ đọc lại file này.`,
    onYes: async () => {
      await api.extractResetFile(file.relativePath);
      toast.success('Đã xóa data xử lý của file');
      reloadContent();
    },
  });

  // Xoa data xu ly ca folder (de quy)
  const askRemoveFolder = (folder) => setConfirm({
    title: 'Xóa data đã xử lý',
    message: `Xóa toàn bộ dữ liệu đã trích xuất bên trong “${folder.name}” (gồm các thư mục con)? File gốc vẫn giữ nguyên; lần xử lý sau sẽ chạy lại các file này.`,
    onYes: async () => {
      const r = await api.extractResetFolder(folder.id);
      toast.success(`Đã xóa data xử lý của ${r.removed} file`);
      reloadContent();
    },
  });

  // Xoa HAN thu muc (thang/ngay/lo) + file + data. Khong cho xoa goc.
  const askDeleteFolder = (folder) => setConfirm({
    title: 'Xóa thư mục',
    confirmLabel: 'Xóa thư mục',
    message: `Xóa hẳn thư mục “${folder.name}” cùng toàn bộ thư mục con, file và dữ liệu đã xử lý bên trong? Không thể hoàn tác.`,
    onYes: async () => {
      await api.deleteFolder(folder.id);
      toast.success('Đã xóa thư mục');
      setSelected(null);
      loadTree();
    },
  });

  // Root (Nhap-khau/Xuat-khau) cua 1 node -> de tao Thang dung luong
  const rootOf = (node) => {
    if (!node) return treeNodes[0];
    if (node.level === 'FLOW_ROOT') return node;
    return treeNodes.find((r) => node.relativePath?.startsWith(r.relativePath + '/')) || treeNodes[0];
  };

  // Xoa HAN file: DB + data xu ly + file tren o dia
  const askDeleteFile = (file) => setConfirm({
    title: 'Xóa file',
    confirmLabel: 'Xóa file',
    message: `Xóa hẳn file “${file.fileName}”? Thao tác này xóa file khỏi danh sách, xóa data đã xử lý (nếu có) và xóa file khỏi thư mục lưu. Không thể hoàn tác.`,
    onYes: async () => {
      await api.deleteFile(file.relativePath);
      toast.success('Đã xóa file');
      setFileIndex(0);
      reloadContent();
      loadTree(); // cap nhat so luong file tren cay
    },
  });

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try { await confirm.onYes(); setConfirm(null); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const openCreate = (parent) => { setNewFolder({ parent }); setNewName(''); setCtx(null); };

  const doCreate = async () => {
    if (!newName.trim()) return;
    try {
      await api.createFolder(newFolder.parent.flow || FLOW, newFolder.parent.id, newName.trim());
      toast.success('Đã tạo thư mục');
      setNewFolder(null); setNewName('');
      loadTree();
    } catch (e) { toast.error(e.message); }
  };

  const headerParent = selected || treeNodes[0] || null;

  return (
    <div className="h-screen flex flex-col bg-bg">
      <Navbar />
      {/* Thanh cong cu (nam duoi navbar noi) */}
      <div className="flex items-center gap-2 px-4 pt-20 pb-3 border-b border-border bg-surface/60 backdrop-blur">
        {isAdmin && (
          <div className="flex items-center gap-1.5 mr-auto">
            <Users size={15} className="text-text-2" />
            <select value={viewUserId ?? ''} onChange={(e) => setViewUserId(e.target.value ? Number(e.target.value) : null)}
              className="px-2.5 py-1.5 rounded-lg bg-surface-2/60 border border-border text-sm max-w-[240px]
                focus:outline-none focus:ring-2 focus:ring-ring/40">
              <option value="">— Chọn người dùng —</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{(u.fullName || u.username)}{u.id === me?.id ? ' (tôi)' : ''}</option>
              ))}
            </select>
            {viewingOther && <span className="text-[11px] text-amber-600">Chỉ xem</span>}
          </div>
        )}
        {!isAdmin && <div className="mr-auto" />}

        {!viewingOther && (
          <>
            <Button variant="accent" size="sm" onClick={() => setUploadOpen(true)} disabled={!ready}>
              <Upload size={15} /> Upload
            </Button>
            <Button variant="primary" size="sm" onClick={() => setProcessOpen(true)} disabled={!ready}>
              {processRunning ? <Loader2 size={15} className="animate-spin" /> : <Database size={15} />} Xử lý data
            </Button>
            <Button variant="outline" size="sm" disabled={!ready} onClick={() => {
              toast.info('Đang đối chiếu lại tất cả lô…');
              api.reconcileRunAll().then((r) => toast.success(`Đã đối chiếu ${r.lots} lô`)).catch((e) => toast.error(e.message));
            }}>
              <GitCompareArrows size={15} /> Đối chiếu
            </Button>
            <Button variant="outline" size="sm" onClick={() => selected && askRemoveFolder(selected)} disabled={!selected}
              title={selected ? `Xóa data đã xử lý trong ${selected.name}` : 'Chọn thư mục để xóa data'}>
              <Trash2 size={15} /> Xóa data
            </Button>
            <Button variant="outline" size="sm" onClick={() => selected && askDeleteFolder(selected)}
              disabled={!selected || selected.level === 'FLOW_ROOT'}
              title={selected ? `Xóa thư mục ${selected.name}` : 'Chọn thư mục để xóa'}>
              <FolderX size={15} /> Xóa thư mục
            </Button>
            <Button variant="outline" size="sm" onClick={() => openCreate(rootOf(selected))} disabled={treeNodes.length === 0}
              title="Tạo thư mục Tháng (MM.yyyy)">
              <FolderPlus size={15} /> Tạo tháng
            </Button>
          </>
        )}
        <button onClick={() => setCollapsed((v) => !v)}
          className="p-2 rounded-lg hover:bg-surface-2 text-text-2 transition-colors" title="Ẩn/hiện cây thư mục">
          {collapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <button onClick={loadTree} className="p-2 rounded-lg hover:bg-surface-2 text-text-2 transition-colors" title="Tải lại">
          <RefreshCw size={18} />
        </button>
      </div>

      {isAdmin && !ready ? (
        <div className="flex-1 grid place-items-center text-text-2">
          <div className="text-center">
            <Users size={44} className="mx-auto mb-2 opacity-60" />
            Chọn một người dùng ở trên để xem cây thư mục của họ
          </div>
        </div>
      ) : (
      <div className="flex-1 flex min-h-0">
        {/* Panel trai: cay thu muc */}
        <motion.aside animate={{ width: collapsed ? 0 : 300 }} className="shrink-0 border-r border-border bg-surface overflow-hidden">
          <div className="w-[300px] h-full flex flex-col">
            <div className="p-2 shrink-0">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-2" />
                <input value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm thư mục / tên file…"
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-surface-2/50 border border-border text-sm
                    focus:outline-none focus:ring-2 focus:ring-ring/40" />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-2 hover:text-text">
                    <X size={14} />
                  </button>
                )}
              </div>
              {searchRes && (
                <p className="text-[11px] text-text-2 mt-1 px-1">
                  {searchRes.folderHitIds.length} thư mục · {searchRes.files.length} file khớp
                </p>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-2 pb-2">
              {loadingTree ? (
                <TreeSkeleton />
              ) : treeError ? (
                <ErrorState message={treeError} onRetry={loadTree} compact />
              ) : (
                <FolderTree nodes={treeNodes} selectedId={selected?.id} onSelect={setSelected}
                  defaultOpenIds={openIds} highlightIds={highlightFolderIds}
                  onContextMenu={viewingOther ? undefined : (node, e) => setCtx({ node, x: e.clientX, y: e.clientY })} />
              )}
            </div>
          </div>
        </motion.aside>

        {/* Panel phai */}
        <main className="flex-1 min-w-0 flex flex-col p-4 gap-3">
          {!selected ? (
            <div className="flex-1 grid place-items-center text-text-2">
              <div className="text-center">
                <FolderTreeIcon size={44} className="mx-auto mb-2 opacity-60" />
                Chọn một thư mục bên trái để xem nội dung
              </div>
            </div>
          ) : contentError ? (
            <ErrorState message={contentError} onRetry={() => setSelected({ ...selected })} />
          ) : (loadingContent || !content) ? (
            <ContentSkeleton />
          ) : (
            <>
              <div className="shrink-0">
                <p className="text-xs text-text-2 mb-2 break-all">{displayPath(content.folder.relativePath)}</p>
                {content.subFolders.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {content.subFolders.map((f) => (
                      <button key={f.id} onClick={() => setSelected({ id: f.id, name: f.name })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-2/60
                          border border-border text-sm hover:bg-surface-2 transition-colors">
                        <Folder size={14} className="text-primary" /> {f.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {files.length === 0 && content.subFolders.length === 0 && (
                <div className="flex-1 grid place-items-center text-text-2">Thư mục trống</div>
              )}

              {files.length > 0 && (
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-3">
                  <div className="rounded-xl border border-border bg-surface overflow-y-auto">
                    {extractedCount > 0 && (
                      <div className="px-3 py-1.5 text-[11px] text-blue-500 border-b border-border/60 bg-blue-500/5 flex items-center gap-1.5">
                        <CheckCircle2 size={12} /> {extractedCount}/{files.length} file đã xử lý (màu xanh)
                      </div>
                    )}
                    {files.map((f, i) => {
                      const sel = i === fileIndex;
                      const hit = fileHitPaths.has(f.relativePath);
                      return (
                        <button key={f.id} onClick={() => setFileIndex(i)}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm border-b border-border/60
                            transition-colors ${sel ? 'bg-primary/15 text-primary' : hit ? 'bg-amber-400/20 text-text' : f.extracted ? 'text-blue-500 hover:bg-blue-500/10' : 'hover:bg-surface-2 text-text'}`}>
                          {f.extracted && <CheckCircle2 size={13} className="shrink-0 text-blue-500" />}
                          <span className="truncate flex-1">{f.fileName}</span>
                          <span className="text-[10px] text-text-2 shrink-0">{formatBytes(f.sizeBytes)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-xl border border-border bg-surface p-3 min-h-0">
                    <FilePreview files={files} index={fileIndex} onIndex={setFileIndex} onDelete={askDeleteFile} />
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      )}

      {/* Context menu: tao folder con */}
      <AnimatePresence>
        {ctx && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}
            style={{ position: 'fixed', top: ctx.y, left: ctx.x, zIndex: 60 }}
            onClick={(e) => e.stopPropagation()}
            className="w-56 rounded-xl bg-surface border border-border shadow-2xl p-1">
            <p className="px-3 py-1.5 text-xs text-text-2 truncate">{ctx.node.name}</p>
            {ctx.node.level === 'LOT' ? (
              <p className="px-3 py-2 text-sm text-text-2">Folder lô chỉ chứa file</p>
            ) : (
              <button onClick={() => openCreate(ctx.node)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-surface-2 text-sm text-text">
                <FolderPlus size={15} className="text-primary" /> Tạo thư mục con
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal tao folder */}
      <Modal open={!!newFolder} onClose={() => setNewFolder(null)} size="md"
        title="Tạo thư mục mới" icon={<FolderPlus size={18} />}
        subtitle={newFolder ? `Trong: ${newFolder.parent.name}` : ''}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setNewFolder(null)}>Hủy</Button>
            <Button variant="primary" size="sm" onClick={doCreate} disabled={!newName.trim()}>Tạo</Button>
          </div>
        }>
        {newFolder && (
          <div>
            <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && doCreate()}
              placeholder={CHILD_HINT[newFolder.parent.level] || 'Tên thư mục'}
              className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm
                focus:outline-none focus:ring-2 focus:ring-ring/40" />
            <p className="text-xs text-text-2 mt-2">{CHILD_HINT[newFolder.parent.level]}</p>
          </div>
        )}
      </Modal>

      {/* Modal xac nhan xoa data */}
      <Modal open={!!confirm} onClose={() => !busy && setConfirm(null)} size="md"
        title={confirm?.title || 'Xác nhận'} icon={<Trash2 size={18} className="text-red-500" />}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirm(null)} disabled={busy}>Hủy</Button>
            <Button variant="danger" size="sm" onClick={runConfirm} disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} {confirm?.confirmLabel || 'Xóa data'}
            </Button>
          </div>
        }>
        <p className="text-sm text-text-2">{confirm?.message}</p>
      </Modal>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} flow={FLOW} />
      <ProcessModal open={processOpen} onClose={() => setProcessOpen(false)} flow={FLOW} />

      <div className="fixed bottom-6 right-6 z-40"><ProgressFab /></div>
    </div>
  );
}
