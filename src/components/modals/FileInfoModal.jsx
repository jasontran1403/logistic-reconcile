import { useEffect, useState } from 'react';
import { FileText, Tag, CalendarDays, Boxes, FolderClosed, CornerDownRight, User, Clock } from 'lucide-react';
import BigModal from '../ui/BigModal';
import FilePreview from '../preview/FilePreview';
import { extractMeta, displayPath } from '../../lib/pathMeta';
import { buildHighlights } from '../../lib/fields';
import { api } from '../../lib/api';

function Row({ icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-surface-2 text-text-2 grid place-items-center shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-xs text-text-2">{label}</p>
        <p className="text-sm text-text break-all">{value || '-'}</p>
      </div>
    </div>
  );
}

// Render duong dan dang cay theo cap
function PathTree({ path }) {
  const segments = (path || '').split('/').filter(Boolean);
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-surface-2 text-text-2 grid place-items-center shrink-0">
        <FolderClosed size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-text-2 mb-1">Đường dẫn</p>
        <div className="font-mono text-[12px] leading-5">
          {segments.map((seg, i) => (
            <div key={i} className="flex items-start gap-1 text-text break-all" style={{ paddingLeft: i * 16 }}>
              {i > 0 && <CornerDownRight size={13} className="text-text-2 shrink-0 mt-0.5" />}
              <span>{seg}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function FileInfoModal({ file, flow, onClose }) {
  const meta = file ? extractMeta(file.relativePath) : null;
  const [highlights, setHighlights] = useState([]);

  // To khai -> nap ket qua doi chieu de highlight
  useEffect(() => {
    setHighlights([]);
    if (file && file.docType === 'DECLARATION' && file.folderId != null) {
      api.reconcile(file.folderId)
        .then((r) => setHighlights(buildHighlights(r)))
        .catch(() => {});
    }
  }, [file]);

  return (
    <BigModal open={!!file} onClose={onClose}
      title={file?.fileName} subtitle="Thông tin & xem trước" icon={<FileText size={18} />}>
      {file && (
        <div className="h-full flex flex-col md:flex-row">
          {/* Thong tin ben trai (rong hon) */}
          <aside className="md:w-[34%] shrink-0 border-b md:border-b-0 md:border-r border-border p-4 space-y-4 overflow-y-auto">
            <Row icon={<Tag size={16} />} label="Loại" value={flow === 'IMPORT' ? 'Nhập khẩu' : 'Xuất khẩu'} />
            <Row icon={<User size={16} />} label="Người upload" value={file.uploaderName} />
            <Row icon={<Clock size={16} />} label="Thời gian upload"
              value={file.uploadedAt ? new Date(file.uploadedAt).toLocaleString('vi-VN') : null} />
            <Row icon={<CalendarDays size={16} />} label="Ngày - Tháng - Năm" value={meta?.date} />
            <Row icon={<Boxes size={16} />} label="Lô" value={meta?.lot} />
            <PathTree path={displayPath(file.relativePath)} />
          </aside>

          {/* Preview ben phai */}
          <div className="flex-1 min-h-0 p-3">
            <FilePreview files={[file]} index={0} onIndex={() => {}} highlights={highlights} />
          </div>
        </div>
      )}
    </BigModal>
  );
}
