# PROJECT_MAP — خريطة مشروع مرتلين v2.7.0

التطبيق: WebView أندرويد يغلّف تطبيق ويب ثابت (HTML/CSS/JS بلا أي إطار عمل ولا build step).
نقطة الدخول الحقيقية: `android_project/assets/www/index.html` ← `js/app.js` ← كل البيانات من `assets/data/*.json`.

## شجرة المشروع

```
android_project/
├── AndroidManifest.xml        # package com.murattileen.app, versionCode 42, versionName 2.7.0
├── res/                       # أيقونة التطبيق وقيم أندرويد
├── src/com/murattileen/app/MainActivity.java   # WebView wrapper فقط
└── assets/www/                # التطبيق نفسه
    ├── index.html             # الصفحة الوحيدة (SPA)
    ├── css/app.css            # كل التنسيقات + تعريفات الخطوط + الشريط الثابت
    ├── js/app.js              # كل المنطق: الراوتر + كل الشاشات (ملف واحد)
    └── assets/
        ├── data/              # 13 ملف JSON = كل المحتوى (انظر الجدول)
        ├── books/             # 12 مجلد كتب مصوّرة (هزات أسامة لطفي) ~125MB webp
        ├── shorot/            # 17 صورة هزات مفردة (jpg)
        ├── img/               # أيقونات وصور الواجهة
        ├── fonts/             # cs_new_athanasius (قبطي legacy) + FreeSerif + NotoNaskhArabic
        └── music/             # صفحات نوتة موسيقية (png) لألحان مختارة
merge/                         # دمج نصوص القبطي (انظر README)
build_apk.sh                   # بناء الـ APK يدويًا (aapt2/javac/d8/zipalign/apksigner)
fonts/FreeSerif.ttf            # نسخة الخط المضاف
review/screenshots/            # لقطات حقيقية لكل شاشة (متصفح headless)
```

## الراوتر (js/app.js → دالة route)

كل المسارات hash-based داخل الصفحة الواحدة:

| المسار | الشاشة |
|---|---|
| `#/` | الرئيسية (بلاطات المكتبة + بطاقة اليوم) |
| `#/today` | قراءات وقطمارس اليوم (عمودان قبطي/عربي) |
| `#/tasbeha` | فهرس أجزاء تسبحة نصف الليل (229 جزءًا) |
| `#/tasbeha/:i` | نص جزء تسبحة + الشريط الثابت + زر الهزات إن وُجد |
| `#/tasbeha-today` | تسبحة اليوم حسب الطقس |
| `#/liturgies` | قائمة كتب القداسات والخدمات (13 كتابًا) |
| `#/liturgies/:bookId` | فهرس أجزاء كتاب |
| `#/liturgies/:bookId/:i` | نص جزء (نفس عارض التسبحة) |
| `#/liturgy-today` | قداس اليوم |
| `#/agpeya` / `#/agpeya/:hour` | الأجبية وساعاتها |
| `#/bible` / `#/bible/:book` / `#/bible/:book/:ch` | الكتاب المقدس |
| `#/synax` / `#/synax/:m` / `#/synax/:m/:d` | السنكسار |
| `#/hymns` / `#/hymns/:season` / `#/hymn/...` | مدائح وألحان (مع صفحات نوتة) |
| `#/shorot` / `#/shorot/:season` / `#/shorot/:season/:i` | مكتبة الهزات (صور مفردة) |
| `#/sources` | المصادر: الكتب المصوّرة بالهزات |
| `#/book/:bookId` / `#/book/:bookId/:page` | قارئ الكتب المصوّرة (صفحات webp + فهرس) |
| `#/pascha` / `#/pascha/:day` / `#/pascha/:day/:page` | البصخة المقدسة |

## ملفات البيانات (assets/data)

| الملف | المحتوى |
|---|---|
| tasbeha.json | تسبحة نصف الليل السنوية، 229 جزءًا (قبطي Unicode + عربي) — **مدموج في 2.7.0** |
| liturgies.json | 13 كتابًا: basil/gregory/cyril/kisam(قسمة)/incense(بخور)/maradat_bokhor(مردات)... — **مدموج** |
| agpeya.json | الأجبية (عربي فقط — مقصود) |
| bible.json | الكتاب المقدس (أكبر ملف 11.6MB) |
| lectionary.json | القطمارس/القراءات |
| synax.json | السنكسار (عربي فقط — مقصود) |
| hymns.json | المدائح حسب المواسم |
| pascha.json | البصخة |
| books_index.json | فهرس الكتب المصوّرة + نص كل صفحة (للبحث) |
| book_tocs.json | فهارس صفحات كل كتاب (العنوان → رقم صفحة الصورة) |
| shorot_index.json | الهزات المفردة (16 لحنًا + aliases) |
| music_index.json | ربط الألحان بصفحات النوتة |
| meta.json | مواسم وأيام |

## عرض القبطي (js/app.js → renderPrayerLines2Col)

- بيانات التسبحة/القداسات قبطي Unicode؛ الخط Athanasius ترميزه legacy لاتيني،
  لذلك يحوّل `MAPCOPT` كل حرف قبطي إلى رمز الخط القديم وقت العرض (لا يعدّل البيانات).
- التحقق: جولة فحص برمجية على 855 سطرًا قبطيًا — صفر أحرف غير مغطاة.
- الأعمدة: قبطي شمال (LTR) | عربي يمين (RTL) مثل القطمارس.
- الدفنار والسنكسار والروبركات تبقى عربية فقط بقرار من المالك.

## روابط الهزات

حقل `sh` على جزء التسبحة (يكتبه merge_patches.py من جدول SHOROT_LINKS) → زر «الهزات»
يفتح `#/book/tasbeha_j1/:page`. 16 جزءًا مربوطة الآن (منها شيريه نيه ماريا ص53).
باقي الأجزاء تستخدم البحث الضبابي findShorot في shorot_index (صور مفردة).

## بناء الـ APK

لا Gradle. `build_apk.sh`: aapt2 → javac → d8 → zipalign → apksigner
(JDK 17 + build-tools 34 + android-35). التوقيع بملف keystore خارجي (غير مرفق).
