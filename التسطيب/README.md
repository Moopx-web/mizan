# حزم تثبيت ميزان | MIZAN

تُوزَّع حزم التثبيت الرسمية كمرفقات في إصدار GitHub:
https://github.com/Moopx-web/mizan/releases/tag/v1.0.0

```text
mizan_1.0.0_amd64.deb
mizan-1.0.0.x86_64.rpm
Mizan-1.0.0-x86_64.AppImage
```

لإعادة البناء محليًا من المصدر:

```bash
npm run dist:deb
npm run dist:rpm
npm run dist:appimage
```

لا توضع بيانات المستخدم داخل الحزم. إزالة التطبيق لا تحذف `~/.config/mizan/`.
