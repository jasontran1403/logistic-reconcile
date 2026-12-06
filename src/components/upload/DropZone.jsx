import { motion } from 'framer-motion';
import { UploadCloud, FolderUp, FilePlus2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { readDataTransfer, readDirectoryInput, readFileInput } from '../../lib/entries';

/**
 * Khung keo-tha nhieu file hoac 1 folder lon. Goi onEntries([{file,path}]).
 */
export default function DropZone({ onEntries, busy }) {
  const [over, setOver] = useState(false);
  const fileInput = useRef(null);
  const dirInput = useRef(null);

  const handleDrop = async (e) => {
    e.preventDefault();
    setOver(false);
    if (busy) return;
    const entries = await readDataTransfer(e.dataTransfer);
    if (entries.length) onEntries(entries);
  };

  return (
    <div>
      <motion.div
        onDragOver={(e) => { e.preventDefault(); if (!over) setOver(true); }}
        onDragLeave={(e) => { e.preventDefault(); setOver(false); }}
        onDrop={handleDrop}
        animate={over ? { scale: 1.01 } : { scale: 1 }}
        className={`relative rounded-2xl border-2 border-dashed p-8 text-center transition-colors
          ${over ? 'border-accent bg-accent/5' : 'border-border bg-surface-2/40'}`}
      >
        <motion.div
          animate={over ? { y: -6 } : { y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 18 }}
          className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 text-primary grid place-items-center mb-3"
        >
          <motion.div
            animate={over ? { scale: [1, 1.15, 1] } : { scale: 1 }}
            transition={{ repeat: over ? Infinity : 0, duration: 1.1 }}
          >
            <UploadCloud size={30} />
          </motion.div>
        </motion.div>

        <p className="font-medium text-text">
          {over ? 'Thả vào đây…' : 'Kéo & thả file hoặc nguyên folder'}
        </p>
        <p className="text-sm text-text-2 mt-1">
          Hỗ trợ nhiều file cùng lúc hoặc 1 thư mục lớn (lọc tự động file rác MV)
        </p>

        <div className="flex items-center justify-center gap-2 mt-4">
          <button
            onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm
              bg-surface border border-border hover:bg-surface-2 transition-colors"
          >
            <FilePlus2 size={16} /> Chọn file
          </button>
          <button
            onClick={() => dirInput.current?.click()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm
              bg-surface border border-border hover:bg-surface-2 transition-colors"
          >
            <FolderUp size={16} /> Chọn folder
          </button>
        </div>

        <input
          ref={fileInput} type="file" multiple hidden
          onChange={(e) => { if (e.target.files?.length) onEntries(readFileInput(e.target.files)); e.target.value = ''; }}
        />
        <input
          ref={dirInput} type="file" webkitdirectory="" directory="" multiple hidden
          onChange={(e) => { if (e.target.files?.length) onEntries(readDirectoryInput(e.target.files)); e.target.value = ''; }}
        />
      </motion.div>
    </div>
  );
}
