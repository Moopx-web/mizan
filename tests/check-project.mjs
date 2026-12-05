import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const assert = (cond, msg) => { if (!cond) { console.error('FAIL ' + msg); process.exitCode = 1; } else console.log('PASS ' + msg); };

const required = [
  'src/index.html','electron/main.js','electron/preload.js','package.json','package-lock.json',
  'README.md','USER_GUIDE.md','CHANGELOG.md','LICENSE','CONTRIBUTING.md','SECURITY.md','.gitignore',
  'assets/icons/icon.png','assets/icons/icon-256.png','assets/fonts/alexandria-arabic.woff2',
  'docs/screenshots','tests/acceptance.js','tests/run_acceptance.py','tests/seed-legacy-db.html','التسطيب/README.md','التسطيب/Arch/PKGBUILD',
  'builder.deb.json','builder.rpm.json','builder.appimage.json',
  '.github/workflows/ci.yml','.github/ISSUE_TEMPLATE/bug_report.md','.github/ISSUE_TEMPLATE/feature_request.md'
];
for (const f of required) assert(fs.existsSync(path.join(root, f)), 'موجود: ' + f);

const html = read('src/index.html');
const main = read('electron/main.js');
const preload = read('electron/preload.js');
const pkg = JSON.parse(read('package.json'));

assert(html.includes("const DB_NAME = 'mizan';"), 'اسم قاعدة البيانات mizan');
assert(html.includes("appName: 'ميزان'"), 'اسم التطبيق العربي ميزان');
assert(html.includes("appName: 'Mizan'"), 'اسم التطبيق الإنجليزي Mizan');
assert(html.includes('firstLaunchCompleted'), 'حالة شاشة التشغيل الأول');
assert(html.includes('mizanDesktop'), 'جسر سطح المكتب mizanDesktop');
assert(!html.includes('moopxDesktop'), 'لا يوجد الجسر القديم');
assert(!html.includes('MOOPX Finance'), 'لا يوجد اسم المنتج القديم في الواجهة');
for (const color of ['#7546A8','#19121F','#BCA9D1','#F4EFF7','#B2A6BA']) {
  assert(!html.includes(color), 'لا توجد هوية اللون القديم ' + color);
}
assert(html.includes('https://moopx.netlify.app'), 'رابط المطور محفوظ في صفحة المطور');
assert(main.includes('app.mizan.finance') || pkg.build.appId === 'app.mizan.finance', 'App ID الخاص بميزان');
assert(main.includes('~/.config') && main.includes("'mizan'"), 'مجلد بيانات المستخدم mizan');
assert(!preload.includes('moopx:'), 'IPC يستخدم بادئة mizan فقط');
assert(pkg.name === 'mizan' && pkg.version === '1.0.0', 'اسم الحزمة والإصدار');
assert(pkg.main === 'electron/main.js', 'مدخل Electron');

const inline = html.match(/<script>([\s\S]*)<\/script>/);
assert(!!inline, 'يوجد سكربت التطبيق');
if (inline) {
  try { new Function(inline[1]); assert(true, 'صياغة JavaScript للواجهة سليمة'); }
  catch (e) { assert(false, 'صياغة JavaScript للواجهة: ' + e.message); }
}
for (const f of [path.join(root,'electron/main.js'), path.join(root,'electron/preload.js')]) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'ignore' }); assert(true, 'صياغة ' + path.basename(f) + ' سليمة'); }
  catch { assert(false, 'صياغة ' + path.basename(f)); }
}
