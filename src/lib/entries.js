// Doc file/folder tu thao tac keo-tha (DataTransfer) hoac tu input.
// Tra ve mang { file: File, path: string } voi path la duong dan tuong doi trong drop.

// --- Tu keo tha (ho tro ca folder nho long nhau qua webkitGetAsEntry) ---
export async function readDataTransfer(dataTransfer) {
  const items = dataTransfer.items;
  if (items && items.length && items[0].webkitGetAsEntry) {
    const entries = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i].webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
    const out = [];
    for (const entry of entries) {
      await walkEntry(entry, '', out);
    }
    return out;
  }
  // Fallback: chi co file phang
  return Array.from(dataTransfer.files || []).map((f) => ({ file: f, path: f.name }));
}

function walkEntry(entry, prefix, out) {
  return new Promise((resolve) => {
    if (entry.isFile) {
      entry.file((file) => {
        out.push({ file, path: prefix + entry.name });
        resolve();
      }, () => resolve());
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const all = [];
      const readBatch = () => {
        reader.readEntries(async (batch) => {
          if (!batch.length) {
            for (const child of all) {
              await walkEntry(child, prefix + entry.name + '/', out);
            }
            resolve();
          } else {
            all.push(...batch);
            readBatch(); // doc tiep (readEntries tra ve toi da ~100 moi lan)
          }
        }, () => resolve());
      };
      readBatch();
    } else {
      resolve();
    }
  });
}

// --- Tu <input webkitdirectory> ---
export function readDirectoryInput(fileList) {
  return Array.from(fileList).map((f) => ({
    file: f,
    path: f.webkitRelativePath || f.name,
  }));
}

// --- Tu <input> file thuong ---
export function readFileInput(fileList) {
  return Array.from(fileList).map((f) => ({ file: f, path: f.name }));
}

// Phat hien drop co chua folder khong (co path chua '/')
export function hasFolders(entries) {
  return entries.some((e) => e.path.includes('/'));
}
