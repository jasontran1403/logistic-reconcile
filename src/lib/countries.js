// Tu dien nuoc: chuan hoa gia tri xuat xu ve ma ISO 3166-1 alpha-2.
// Nhan dien ca ten day du va bat ky ma 2 ky tu ISO (khong hardcode vai nuoc).

// Toan bo ma ISO2
const ISO2 = new Set((
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' '));

// Ten day du -> ma (quet TRUOC ma 2 ky tu de tranh nham)
const NAMES = [
  ['UNITED STATES', 'US'], ['U.S.A', 'US'], ['USA', 'US'], ['AMERICA', 'US'], ['HOA KY', 'US'],
  ['CHINA', 'CN'], ['CHINE', 'CN'], ['TRUNG QUOC', 'CN'], ['P.R.C', 'CN'], ['PRC', 'CN'],
  ['JAPAN', 'JP'], ['NHAT BAN', 'JP'], ['NHAT', 'JP'],
  ['TAIWAN', 'TW'], ['DAI LOAN', 'TW'], ['CHINESE TAIPEI', 'TW'],
  ['MALAYSIA', 'MY'], ['MA LAI', 'MY'],
  ['SINGAPORE', 'SG'],
  ['THAILAND', 'TH'], ['THAI LAN', 'TH'],
  ['SOUTH KOREA', 'KR'], ['KOREA', 'KR'], ['HAN QUOC', 'KR'],
  ['VIETNAM', 'VN'], ['VIET NAM', 'VN'],
  ['PHILIPPIN', 'PH'],
  ['INDONESIA', 'ID'],
  ['GERMANY', 'DE'], ['DEUTSCHLAND', 'DE'], ['DUC', 'DE'],
  ['MEXICO', 'MX'],
  ['COSTA RICA', 'CR'], ['RCA', 'CR'],
  ['UNITED KINGDOM', 'GB'], ['ENGLAND', 'GB'], ['BRITAIN', 'GB'],
  ['FRANCE', 'FR'], ['PHAP', 'FR'],
  ['ITALY', 'IT'], ['ITALIA', 'IT'],
  ['INDIA', 'IN'], ['AN DO', 'IN'],
  ['HONG KONG', 'HK'], ['HONGKONG', 'HK'],
  ['CANADA', 'CA'], ['AUSTRALIA', 'AU'], ['NETHERLANDS', 'NL'], ['HOLLAND', 'NL'],
  ['SWITZERLAND', 'CH'], ['SWEDEN', 'SE'], ['SPAIN', 'ES'], ['POLAND', 'PL'],
  ['CZECH', 'CZ'], ['AUSTRIA', 'AT'], ['BELGIUM', 'BE'], ['BRAZIL', 'BR'],
  ['CAMBODIA', 'KH'], ['CAMPUCHIA', 'KH'], ['LAOS', 'LA'], ['MYANMAR', 'MM'],
  ['TURKEY', 'TR'], ['RUSSIA', 'RU'], ['IRELAND', 'IE'], ['ISRAEL', 'IL'],
];

/** Chuan hoa 1 gia tri xuat xu -> ma ISO2 ('US', 'CR', ...). Khong nhan ra -> ''. */
export function countryCode(s) {
  if (s == null) return '';
  const u = String(s).toUpperCase();
  for (const [name, code] of NAMES) if (u.includes(name)) return code;   // ten day du
  const m = u.match(/[A-Z]{2}/g) || [];
  for (const tok of m) if (ISO2.has(tok)) return tok;                    // ma 2 ky tu ISO
  return '';
}
