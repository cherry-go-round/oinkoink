// 353의 사전 INSERT를 앱 지역 사전으로 변환한다. 생성 후 변경분을 검토한다.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const source = path.resolve(
  __dirname,
  '../../backend/src/main/resources/db/migration/',
  'V202611021250__create_regions_and_notice_region_links.sql',
);
const content = fs.readFileSync(source, 'utf8');
const insert = content
  .split(
    'INSERT INTO housing.region (region_code,province_code,parent_code,full_name,province_name,district_name,aliases) VALUES',
  )[1]
  ?.split(';')[0];
if (!insert) throw new Error('지역 사전 INSERT를 찾지 못했습니다.');
const pattern =
  /\('([0-9]{5})','([0-9]{5})',(NULL|'[0-9]{5}'),'([^']+)','([^']+)',(NULL|'[^']+'),ARRAY\[([^\]]+)\]\)/g;
const regions = Array.from(insert.matchAll(pattern), (match) => ({
  code: match[1],
  provinceCode: match[2],
  parentCode: match[3] === 'NULL' ? null : match[3].slice(1, -1),
  fullName: match[4],
  province: match[5],
  district: match[6] === 'NULL' ? null : match[6].slice(1, -1),
  aliases: Array.from(match[7].matchAll(/'([^']+)'/g), (alias) => alias[1]),
}));
const codes = new Set(regions.map((region) => region.code));
if (
  regions.length !== 284 ||
  codes.size !== regions.length ||
  regions.some(
    (region) =>
      !codes.has(region.provinceCode) ||
      (region.parentCode !== null && !codes.has(region.parentCode)),
  )
) {
  throw new Error('지역 수 또는 계층이 올바르지 않습니다.');
}
const output = {
  referenceDate: '2026-11-02',
  source: 'https://www.code.go.kr/stdcode/regCodeL.do',
  sourceMigrationSha256: crypto.createHash('sha256').update(content).digest('hex'),
  regions,
};
const destination = path.resolve(__dirname, '../src/features/home/regions.json');
const json = `${JSON.stringify(output, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (JSON.stringify(JSON.parse(fs.readFileSync(destination, 'utf8'))) !== JSON.stringify(output)) {
    throw new Error('FE 지역 사전이 BE와 다릅니다.');
  }
  process.stdout.write('BE 지역 사전 284개 코드·계층과 일치합니다.\n');
} else {
  fs.writeFileSync(destination, json);
}
