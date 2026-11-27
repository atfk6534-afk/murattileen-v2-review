# مرتلين v2.8.0 — حزمة المصدر الكاملة

هذه الحزمة تحتوي كل ما استُخدم لبناء إصدار 2.8.0 (versionCode 43) من تطبيق مرتلين.

## المحتويات

- الـ APK لا يُرفع هنا (مخرجات بناء) — يوزَّع برابط تحميل منفصل
  - الإصدار الحالي: `com.murattileen.app` — versionCode 43 — versionName 2.8.0
  - موقّع بنفس شهادة v2.6.0 (يحدّث التطبيق في مكانه دون حذف)
- `android_project/` — مشروع الأندرويد كاملًا كما بُني منه الـ APK:
  - `AndroidManifest.xml`, `res/`, `src/` (MainActivity)
  - `assets/www/` — التطبيق نفسه (HTML/JS/CSS) مع:
    - `assets/data/` — البيانات المدموجة النهائية (`tasbeha.json`, `liturgies.json`, ...)
    - `assets/books/` — الكتب المصوّرة الأصلية من v2.6.0 بدون أي ضغط أو تعديل
    - `assets/fonts/` — خط Athanasius + خط FreeSerif المضاف لدعم القبطي
- `build_apk.sh` — سكربت البناء (aapt2 → javac → d8 → zipalign → apksigner)
- `merge/` — دمج نصوص القبطي:
  - `merge_patches.py` — سكربت الدمج (قابل لإعادة التشغيل مع أي باتشات جديدة)
  - `patches/` — كل الباتشات المستخدمة (تسبحة A/B، قداسات v1/d/كيسم/v2 FINAL، مردات البخور)
  - `base_data/` — بيانات الأساس قبل الدمج (`liturgies_v2.6.0.json` من v2.6.0، `tasbeha_v264_arba3.json` من نسخة الأربع 2.6.4)
- `fonts/FreeSerif.ttf` — الخط المضاف (GNU FreeSerif 2012، رخصة GPL مع استثناء تضمين الخط)

## إعادة الدمج من الباتشات

```bash
mkdir merge_base
cp merge/base_data/liturgies_v2.6.0.json merge_base/liturgies.json
cp merge/base_data/tasbeha_v264_arba3.json merge_base/tasbeha.json
python3 merge/merge_patches.py merge_base merge/patches merge_out
# الناتج: merge_out/tasbeha.json و merge_out/liturgies.json + merge_report.json
```

السكربت يطبّق أيضًا روابط الهزات (p.sh) لأجزاء التسبحة إلى صفحات كتاب tasbeha_j1.

## إعادة بناء الـ APK

المتطلبات: JDK 17، Android build-tools 34 (aapt2/d8/zipalign/apksigner)، platform android-35.
عدّل المسارات أعلى `build_apk.sh` ثم:

```bash
bash build_apk.sh
```

## ملاحظة مهمة عن التوقيع

ملف الـ keystore وكلمة سره غير موجودين في هذه الحزمة عمدًا (أسرار داخلية).
السكربت يولّد keystore جديدًا إن لم يجد واحدًا — لكن التحديث في مكان التطبيق المثبّت
يتطلب التوقيع بنفس الـ keystore الأصلي الموقّع به v2.6.0. ضعه في `../build/keystore/`
بجانب مجلد android قبل البناء.

## أبرز تغييرات 2.8.0 (إصلاحات المراجعة)

- إصلاح زر «رجوع» داخل التطبيق (كان يعود للرئيسية دائمًا بدل خطوة للخلف).
- تفعيل التكبير بالقرص (pinch-to-zoom) في WebView.
- تحكم في حجم الخط من القائمة الجانبية (صغير/عادي/كبير/أكبر)، محفوظ.
- عارض صفحات بملء الشاشة للكتب المصورة مع تكبير وتنقل.
- تخفيف نمط الخلفية + سطح قراءة فاتح خلف النصوص الطويلة.
- صور بلاطات مميزة لأقسام «تسبحة اليوم/قداس اليوم/مدائح/المصادر».
- تفاصيل كاملة في `review/FINAL_AUDIT_REPORT.md` ولقطات قبل/بعد في `review/`.

## تغييرات 2.7.0

- دمج نصوص قبطية Unicode جديدة (تسبحة + قداسات + كيسم + مردات بخور) مع بقاء الصفوف العربية غير المطابقة كما هي (قاعدة عدم الحذف).
- إصلاح عرض القبطي Unicode في القارئ (تحويل لترميز خط Athanasius القديم + عمود قبطي يسار / عربي يمين).
- شريط علوي ثابت في القارئ مع قائمة منسدلة للانتقال بين الأجزاء.
- روابط هزات من أجزاء التسبحة إلى صفحات كتاب «ألحان التسبحة ج1 بالهزات» (أسامة لطفي)، منها لحن شيريه نيه ماريا ص ٥٢ وما بعدها.

## للمراجع الخارجي (v2.8.0)

- `PROJECT_MAP.md` — خريطة المشروع وكل المسارات وملفات البيانات
- `REVIEW_GUIDE.md` — كيف تشغّل التطبيق محليًا وأين تراجع كل شيء
- `REVIEW_CHECKLIST.md` — قائمة فحص جاهزة
- `review/screenshots/` — 19 لقطة حقيقية لكل شاشة (متصفح headless بعرض موبايل)
