# Arch Linux

`PKGBUILD` يبني ميزان من المصدر ويثبّت ملفات التشغيل في `/opt/mizan` مع رابط `/usr/bin/mizan` وملف Desktop Entry.

## الاستخدام

```bash
cd التسطيب/Arch
makepkg -si
```

## قبل النشر

عدّل في `PKGBUILD`:

- `url` و`source` ليشيرا إلى المستودع الفعلي (`OWNER` → اسم حساب GitHub).
- `sha256sums` بعد توفر ملف الإصدار الرسمي؛ `SKIP` مقبول أثناء التطوير فقط.

AppImage لا يُعد حزمة Arch أصلية؛ استخدم `PKGBUILD` للتثبيت الأصلي.
