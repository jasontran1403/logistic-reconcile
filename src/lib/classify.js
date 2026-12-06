// Ban sao logic phan loai tu backend (FileClassifier) de hien thi truoc cho user.
// Backend van la nguoi quyet dinh cuoi cung.

const MV_JUNK = /^MV\d*\.pdf$/i;
const TO_KHAI = /^ToKhaiHQ.*\.(xls|xlsx)$/i;
const INVOICE_SCI = /.*_SCI\.pdf$/i;
const AWB = /^AWB.*\.pdf$/i;
const TBHD = /^TBH[DĐ].*/i;
const MASTER_IMPORT = /^HANG\s*NHAP.*\.(xls|xlsx)$/i;
const MASTER_EXPORT = /^HANG\s*XUAT.*\.(xls|xlsx)$/i;

export const DOC_LABELS = {
  INVOICE: 'Invoice',
  AWB: 'AWB',
  ARRIVAL_NOTICE: 'TB hàng đến',
  INVOICE_AWB: 'Invoice/AWB',
  MASTER_DATA: 'Master data',
  DECLARATION: 'Tờ khai',
  JUNK: 'File rác (MV)',
  UNKNOWN: 'Khác',
};

export function isJunk(fileName) {
  return MV_JUNK.test(fileName.trim());
}

// File he thong do OS tao ra (macOS .DS_Store, ._xxx ; Windows Thumbs.db, desktop.ini)
const SYSTEM_FILES = /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;
export function isSystemFile(fileName) {
  const n = fileName.trim();
  return SYSTEM_FILES.test(n) || n.startsWith('._');
}

export function classify(flow, fileName) {
  const name = fileName.trim();
  if (isJunk(name)) return 'JUNK';
  if (TO_KHAI.test(name)) return 'DECLARATION';
  if (flow === 'IMPORT') {
    if (MASTER_IMPORT.test(name)) return 'MASTER_DATA';
    if (INVOICE_SCI.test(name)) return 'INVOICE';
    if (AWB.test(name)) return 'AWB';
    if (TBHD.test(name)) return 'ARRIVAL_NOTICE';
    return 'INVOICE_AWB';
  } else {
    if (MASTER_EXPORT.test(name)) return 'MASTER_DATA';
    return 'INVOICE_AWB';
  }
}

// Mau badge theo loai tai lieu
export const DOC_COLORS = {
  INVOICE: 'bg-accent-2/15 text-accent-2',
  AWB: 'bg-primary/15 text-primary',
  ARRIVAL_NOTICE: 'bg-accent/20 text-text',
  INVOICE_AWB: 'bg-primary/15 text-primary',
  MASTER_DATA: 'bg-accent/20 text-text',
  DECLARATION: 'bg-accent-2/20 text-accent-2',
  UNKNOWN: 'bg-surface-2 text-text-2',
};
