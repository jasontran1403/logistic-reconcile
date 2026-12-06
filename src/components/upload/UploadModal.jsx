import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, FileX2, FolderUp, Rocket, RotateCcw } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import DropZone from './DropZone';
import { buildPlan } from '../../lib/folderValidation';
import { DOC_LABELS } from '../../lib/classify';
import { formatBytes } from '../../lib/format';
import { useUploadStore } from '../../store/uploadStore';
import { toast } from '../../store/toastStore';

/**
 * Upload nguyen folder (Nhap-khau / Xuat-khau hoac folder cap duoi).
 * He thong tu doc cau truc, loc MV, tao folder con con thieu va dua file vao dung cho.
 */
export default function UploadModal({ open, onClose, flow }) {
  const [entries, setEntries] = useState([]);
  const [selFlow, setSelFlow] = useState(flow || 'IMPORT'); // user chon NK/XK trong modal
  const start = useUploadStore((s) => s.start);

  useEffect(() => { if (!open) setEntries([]); else setSelFlow(flow || 'IMPORT'); }, [open, flow]);

  const plan = useMemo(() => (entries.length ? buildPlan(selFlow, entries) : null), [entries, selFlow]);
  const canStart = plan && plan.items.length > 0 && (plan.errors?.length ?? 0) === 0;

  const handleStart = () => {
    const s = useUploadStore.getState();
    if (s.active && ['preparing', 'uploading', 'committing'].includes(s.phase)) {
      toast.error('Đang có phiên upload khác. Hãy đợi hoặc hủy trong bảng tiến trình.');
      return;
    }
    start(selFlow, plan.items);
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title="Upload hồ sơ theo thư mục"
      subtitle="Chọn luồng rồi thả folder ngày (dd.MM) hoặc folder chứa nhiều ngày — tự tạo tháng còn thiếu"
      icon={<FolderUp size={18} />}
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-text-2">
            {plan ? (
              <>Sẽ upload <b className="text-text">{plan.items.length}</b> file
                {plan.skipped?.length > 0 && <> · bỏ qua <b>{plan.skipped.length}</b> file MV</>}
              </>
            ) : 'Chưa chọn folder'}
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setEntries([])}>
                <RotateCcw size={15} /> Làm lại
              </Button>
            )}
            <Button variant="accent" size="md" disabled={!canStart} onClick={handleStart}>
              <Rocket size={16} /> Bắt đầu upload
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Chon luong dua file vao */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-text-2">Đưa vào:</span>
          {[['IMPORT', 'Nhập khẩu'], ['EXPORT', 'Xuất khẩu']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setSelFlow(v)}
              className={`text-sm px-3 py-1.5 rounded-xl border transition-colors ${selFlow === v
                ? 'bg-primary/15 border-primary/50 text-text font-medium'
                : 'border-border text-text-2 hover:text-text'}`}>
              {label}
            </button>
          ))}
        </div>

        <DropZone onEntries={setEntries} />

        {plan && (
          <div className="space-y-3">
            {plan.errors?.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-red-400/40 bg-red-500/10 p-3">
                <p className="text-sm font-medium text-red-500 flex items-center gap-2 mb-1">
                  <AlertTriangle size={15} /> Sai cấu trúc ({plan.errors.length})
                </p>
                <ul className="text-xs text-red-500/90 space-y-0.5 max-h-28 overflow-y-auto list-disc pl-5">
                  {plan.errors.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </motion.div>
            )}

            {plan.stats?.byType && Object.keys(plan.stats.byType).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(plan.stats.byType).map(([t, n]) => (
                  <Badge key={t} className="bg-surface-2 text-text-2">{DOC_LABELS[t] || t}: {n}</Badge>
                ))}
              </div>
            )}

            {plan.skipped?.length > 0 && (
              <p className="text-xs text-text-2 flex items-center gap-1">
                <FileX2 size={13} /> Bỏ qua file rác: {plan.skipped.slice(0, 8).join(', ')}
                {plan.skipped.length > 8 && ` … (+${plan.skipped.length - 8})`}
              </p>
            )}

            {plan.items.length > 0 && (
              <div className="rounded-xl border border-border divide-y divide-border max-h-56 overflow-y-auto">
                {plan.items.slice(0, 300).map((it) => (
                  <div key={it.clientId} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <CheckCircle2 size={15} className="text-green-500 shrink-0" />
                    <span className="truncate flex-1 text-text">{it.fileName}</span>
                    <span className="text-xs text-text-2 shrink-0">{DOC_LABELS[it.docType]}</span>
                    <span className="text-xs text-text-2 shrink-0 w-16 text-right">{formatBytes(it.size)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
