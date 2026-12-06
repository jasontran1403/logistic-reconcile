import { AnimatePresence, motion } from 'framer-motion';
import { Activity, CheckCircle2, XCircle, Loader2, Ban, Gauge, Wifi } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import ProgressBar from '../ui/ProgressBar';
import { useUploadStore } from '../../store/uploadStore';
import { formatBytes, formatSpeed, clampPercent } from '../../lib/format';

const STATUS_ICON = {
  pending: <div className="w-3.5 h-3.5 rounded-full border-2 border-text-2/40" />,
  uploading: <Loader2 size={15} className="animate-spin text-accent" />,
  done: <CheckCircle2 size={15} className="text-green-500" />,
  error: <XCircle size={15} className="text-red-500" />,
};

export default function ProgressModal({ open, onClose }) {
  const s = useUploadStore();
  const running = ['preparing', 'uploading', 'committing'].includes(s.phase);

  const phaseLabel = {
    preparing: 'Đang khởi tạo…', uploading: 'Đang tải lên…', committing: 'Đang lưu vào server…',
    done: 'Hoàn tất ✓', error: 'Lỗi', aborted: 'Đã hủy', idle: '',
  }[s.phase];

  return (
    <Modal
      open={open} onClose={onClose}
      title="Tiến trình upload" subtitle={phaseLabel} icon={<Activity size={18} />}
      size="lg"
      footer={
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 text-sm text-text-2">
            <span className="inline-flex items-center gap-1.5"><Wifi size={14} /> {formatSpeed(s.speedBps)}</span>
            <span className="inline-flex items-center gap-1.5"><Gauge size={14} /> {s.doneCount}/{s.totalCount} file</span>
          </div>
          <div className="flex gap-2">
            {running && (
              <Button variant="danger" size="sm" onClick={() => s.abort()}>
                <Ban size={15} /> Hủy & rollback
              </Button>
            )}
            {!running && s.phase !== 'idle' && (
              <Button variant="primary" size="sm" onClick={() => { s.dismiss(); onClose(); }}>
                Đóng
              </Button>
            )}
          </div>
        </div>
      }
    >
      {/* Tong quan */}
      <div className="rounded-2xl bg-surface-2/40 border border-border p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-text">Tổng tiến độ</span>
          <span className="text-sm font-semibold text-text">{clampPercent(s.overallPercent)}%</span>
        </div>
        <ProgressBar value={s.overallPercent} color="accent" />
        <div className="flex items-center justify-between mt-2 text-xs text-text-2">
          <span>{formatBytes(s.sentBytes)} / {formatBytes(s.totalBytes)}</span>
          {s.phase === 'uploading' && s.currentFileName && (
            <span className="truncate max-w-[55%]">Đang gửi: {s.currentFileName} · {clampPercent(s.currentPercent)}%</span>
          )}
        </div>
      </div>

      {s.phase === 'error' && (
        <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-500 mb-4">
          {s.errorMsg} — Server đã rollback, không lưu file nào.
        </div>
      )}
      {s.phase === 'aborted' && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-600 mb-4">
          {s.errorMsg}
        </div>
      )}
      {s.phase === 'done' && (
        <div className="rounded-xl border border-green-400/40 bg-green-500/10 p-3 text-sm text-green-600 mb-4">
          Đã lưu {s.doneCount} file vào Desktop thành công.
        </div>
      )}

      {/* Danh sach file */}
      <div className="rounded-xl border border-border divide-y divide-border max-h-72 overflow-y-auto">
        <AnimatePresence initial={false}>
          {s.files.map((f) => (
            <motion.div key={f.clientId}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="px-3 py-2">
              <div className="flex items-center gap-2">
                {STATUS_ICON[f.status] || STATUS_ICON.pending}
                <span className="truncate flex-1 text-sm text-text">{f.name}</span>
                <span className="text-xs text-text-2 shrink-0">{clampPercent(f.percent)}%</span>
              </div>
              {f.status === 'uploading' && (
                <div className="mt-1.5 ml-5"><ProgressBar value={f.percent} color="primary" /></div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
