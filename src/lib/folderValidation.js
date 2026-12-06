// Dung ke hoach upload tu danh sach entries ({file, path}) + kiem tra cau truc.
//
// Cau truc chuan (theo spec):
//   <flow root> / Thang(MM.yyyy) / Ngay(dd.MM) / Lo / cac file
//   Nhap khau: ngoai ra co the co master data nam ngay o <flow root>
//
// Ho tro them: folder gop dang dd.MM.yyyy (vd 04.12.2026) -> tu tach Thang + Ngay.
//
// >>> Neu cau truc thuc te khac, chi can sua 3 regex duoi day. <<<

import { isSystemFile, classify } from './classify';

const MONTH = /^\d{2}\.\d{4}$/;          // MM.yyyy   (vd 12.2026)
const DAY = /^\d{2}\.\d{2}$/;            // dd.MM     (vd 04.12)
const DATE_COMBINED = /^(\d{2})\.(\d{2})\.(\d{4})$/; // dd.MM.yyyy (vd 04.12.2026)

let seq = 0;
const nextId = () => `f${Date.now()}_${seq++}`;

function basename(path) {
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(i + 1) : path;
}

/**
 * @returns { items, skipped, errors, stats }
 *   items   : [{ clientId, file, fileName, size, docType, dest }]
 *             dest = { month, day, lot } | { flowRoot: true }
 *   skipped : [fileName]  (file rac MV)
 *   errors  : [string]    (sai cau truc)
 */
export function buildPlan(flow, entries) {
  const items = [];
  const skipped = [];
  const errors = [];

  for (const { file, path } of entries) {
    const fileName = basename(path);

    // Bo qua file he thong (.DS_Store, ._xxx, Thumbs.db...) - khong tinh la loi
    if (isSystemFile(fileName)) continue;

    // KHONG loc file rac o upload nua - upload het, file rac/JUNK se duoc bo qua o buoc DOI CHIEU.

    const parts = path.split('/').filter(Boolean);
    const dirs = parts.slice(0, -1); // bo ten file

    const anchor = findAnchor(dirs);

    if (anchor) {
      items.push(makeItem(flow, file, fileName, anchor));
    } else {
      // Khong tim thay chuoi thang/ngay/lo
      if (flow === 'IMPORT' && dirs.length <= 1) {
        // Master data nam ngay o Nhap-khau (0 hoac 1 segment la ten thu muc goc)
        items.push(makeItem(flow, file, fileName, { flowRoot: true }));
      } else if (flow === 'IMPORT') {
        errors.push(`Nhập khẩu - sai cấu trúc (thiếu Tháng/Ngày/Lô): ${path}`);
      } else {
        errors.push(`Xuất khẩu - file phải nằm trong folder Lô: ${path}`);
      }
    }
  }

  const stats = {
    total: items.length,
    skipped: skipped.length,
    byType: items.reduce((acc, it) => {
      acc[it.docType] = (acc[it.docType] || 0) + 1;
      return acc;
    }, {}),
  };

  return { items, skipped, errors, stats };
}

function findAnchor(dirs) {
  const curYear = new Date().getFullYear();
  for (let i = 0; i < dirs.length; i++) {
    // Case: folder gop dd.MM.yyyy / Lo / file
    const m = DATE_COMBINED.exec(dirs[i]);
    if (m) {
      const [, dd, MM, yyyy] = m;
      const lot = dirs[i + 1];
      if (lot && i + 2 === dirs.length) {
        return { month: `${MM}.${yyyy}`, day: `${dd}.${MM}`, lot };
      }
    }
    // Case: Thang(MM.yyyy) / Ngay(dd.MM) / Lo / file
    if (MONTH.test(dirs[i]) && DAY.test(dirs[i + 1] || '')) {
      const lot = dirs[i + 2];
      if (lot && i + 3 === dirs.length) {
        return { month: dirs[i], day: dirs[i + 1], lot };
      }
    }
    // Case: chi co Ngay(dd.MM) / Lo / file -> Thang suy ra = MM.<nam hien tai>
    if (DAY.test(dirs[i])) {
      const [dd, MM] = dirs[i].split('.');
      const lot = dirs[i + 1];
      if (lot && i + 2 === dirs.length) {
        return { month: `${MM}.${curYear}`, day: dirs[i], lot };
      }
    }
  }
  return null;
}

function makeItem(flow, file, fileName, dest) {
  let docType = classify(flow, fileName);
  if (dest.flowRoot) docType = 'MASTER_DATA';
  return {
    clientId: nextId(),
    file,
    fileName,
    size: file.size,
    docType,
    dest,
  };
}

/** Tao plan cho che do "chon file + chon folder dich" (1 folderId cho tat ca). */
export function buildPlanForFolder(flow, entries, folderId) {
  const items = [];
  const skipped = [];
  for (const { file } of entries) {
    const fileName = file.name;
    if (isSystemFile(fileName)) continue;
    // KHONG loc file rac o upload (loc o buoc doi chieu)
    items.push({
      clientId: nextId(),
      file,
      fileName,
      size: file.size,
      docType: classify(flow, fileName),
      dest: { folderId },
    });
  }
  return { items, skipped, errors: [], stats: { total: items.length, skipped: skipped.length } };
}
