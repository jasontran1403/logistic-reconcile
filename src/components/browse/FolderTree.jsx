import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Folder, FolderOpen } from 'lucide-react';

function TreeNode({ node, selectedId, onSelect, onContextMenu, depth, defaultOpenIds, highlightIds }) {
  const [open, setOpen] = useState(depth < 1 || !!defaultOpenIds?.has(node.id));
  const hasChildren = node.children && node.children.length > 0;
  const selected = selectedId === node.id;
  const hit = highlightIds?.has(node.id);

  // mo ra khi ket qua tim kiem yeu cau
  useEffect(() => { if (defaultOpenIds?.has(node.id)) setOpen(true); }, [defaultOpenIds, node.id]);

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-1.5 pr-2 rounded-lg cursor-pointer group transition-colors
          ${selected ? 'bg-primary/15 text-primary' : hit ? 'bg-amber-400/25 text-text' : 'hover:bg-surface-2 text-text'}`}
        style={{ paddingLeft: depth * 14 + 4 }}
        onClick={() => onSelect(node)}
        onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(node, e); }}
      >
        <button
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
          className={`p-0.5 rounded ${hasChildren ? '' : 'invisible'}`}
        >
          <motion.span animate={{ rotate: open ? 90 : 0 }}><ChevronRight size={15} /></motion.span>
        </button>
        {open && hasChildren ? <FolderOpen size={16} className="text-primary shrink-0" />
          : <Folder size={16} className="text-primary shrink-0" />}
        <span className="truncate text-sm flex-1">{node.name}</span>
        {node.fileCount > 0 && (
          <span className="text-[10px] text-text-2 bg-surface-2 rounded-full px-1.5">{node.fileCount}</span>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && hasChildren && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            {node.children.map((c) => (
              <TreeNode key={c.id} node={c} selectedId={selectedId}
                onSelect={onSelect} onContextMenu={onContextMenu}
                depth={depth + 1} defaultOpenIds={defaultOpenIds} highlightIds={highlightIds} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FolderTree({ nodes, selectedId, onSelect, onContextMenu, defaultOpenIds, highlightIds }) {
  if (!nodes || nodes.length === 0) {
    return <p className="text-sm text-text-2 p-3">Chưa có thư mục nào.</p>;
  }
  return (
    <div className="space-y-0.5">
      {nodes.map((n) => (
        <TreeNode key={n.id} node={n} selectedId={selectedId}
          onSelect={onSelect} onContextMenu={onContextMenu} depth={0}
          defaultOpenIds={defaultOpenIds} highlightIds={highlightIds} />
      ))}
    </div>
  );
}
