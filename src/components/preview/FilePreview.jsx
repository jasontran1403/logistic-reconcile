import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, FileQuestion, RotateCw, Trash2 } from 'lucide-react';
import PdfPreview from './PdfPreview';
import SheetPreview from './SheetPreview';
import { api } from '../../lib/api';

const OFFICE_EXT = ['xlsx', 'xls', 'xlsm', 'xlsb', 'doc', 'docx'];

/**
 * Component preview tai su dung: next/prev + ten + thu tu.
 * allowRotate: hien nut xoay (cho file scan sai chieu, dung o phan bang chung).
 */
export default function FilePreview({ files, index, onIndex, allowRotate = false, highlights = [], onRemove, onDelete, onHover, cellMode = false, cellHighlights = [] }) {
  const file = files[index];
  const [rotation, setRotation] = useState(0);

  // Reset goc xoay khi doi file
  useEffect(() => { setRotation(0); }, [index, file?.relativePath]);

  if (!file) {
    return (
      <div className="h-full grid place-items-center text-text-2">
        <div className="text-center">
          <FileQuestion size={40} className="mx-auto mb-2 opacity-60" />
          Chọn một file để xem trước
        </div>
      </div>
    );
  }

  const ext = (file.ext || file.fileName.split('.').pop() || '').toLowerCase();
  const prev = () => onIndex(Math.max(0, index - 1));
  const next = () => onIndex(Math.min(files.length - 1, index + 1));
  const canRotate = allowRotate && (ext === 'pdf' || OFFICE_EXT.includes(ext));

  const renderBody = () => {
    if (ext === 'pdf') return <PdfPreview src={api.fileUrl(file.relativePath)} path={file.relativePath} rotation={rotation} highlights={highlights} onHover={onHover} />;
    if (OFFICE_EXT.includes(ext)) {
      // To khai (xlsx) o che do highlight theo O -> render dang bang (SheetPreview) de to dung O.
      if (cellMode) return <SheetPreview relativePath={file.relativePath} highlights={cellHighlights} onHover={onHover} />;
      return <PdfPreview src={api.filePdfUrl(file.relativePath)} path={file.relativePath} rotation={rotation} highlights={highlights} onHover={onHover} />;
    }
    if (ext === 'csv') return <SheetPreview relativePath={file.relativePath} />;
    return (
      <div className="h-full grid place-items-center text-text-2">
        <div className="text-center">
          <FileQuestion size={40} className="mx-auto mb-2 opacity-60" />
          <p className="mb-3">Không hỗ trợ xem trước định dạng .{ext}</p>
          <a href={api.fileUrl(file.relativePath, true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-sm">
            <Download size={16} /> Tải xuống
          </a>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 pb-3 shrink-0">
        <button onClick={prev} disabled={index === 0}
          className="p-2 rounded-lg border border-border hover:bg-surface-2 disabled:opacity-40 transition-colors">
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 min-w-0 text-center">
          <p className="text-sm font-medium text-text truncate">{file.fileName}</p>
          <p className="text-xs text-text-2">File {index + 1} / {files.length}</p>
        </div>
        <button onClick={next} disabled={index === files.length - 1}
          className="p-2 rounded-lg border border-border hover:bg-surface-2 disabled:opacity-40 transition-colors">
          <ChevronRight size={18} />
        </button>
        {canRotate && (
          <button onClick={() => setRotation((r) => (r + 90) % 360)} title="Xoay 90°"
            className="p-2 rounded-lg border border-border hover:bg-surface-2 transition-colors">
            <RotateCw size={18} />
          </button>
        )}
        {onDelete ? (
          <button onClick={() => onDelete(file)} title="Xóa file (khỏi DB, data xử lý và ổ đĩa)"
            className="p-2 rounded-lg border border-red-400/50 text-red-500 hover:bg-red-500/10 transition-colors">
            <Trash2 size={18} />
          </button>
        ) : onRemove && file.extracted ? (
          <button onClick={() => onRemove(file)} title="Xóa data đã xử lý (giữ file gốc)"
            className="p-2 rounded-lg border border-red-400/50 text-red-500 hover:bg-red-500/10 transition-colors">
            <Trash2 size={18} />
          </button>
        ) : (
          <a href={api.fileUrl(file.relativePath, true)} title="Tải xuống"
            className="p-2 rounded-lg border border-border hover:bg-surface-2 transition-colors">
            <Download size={18} />
          </a>
        )}
      </div>

      <div className="flex-1 min-h-0">
        <AnimatePresence mode="wait">
          <motion.div key={file.relativePath}
            initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }} className="h-full">
            {renderBody()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
