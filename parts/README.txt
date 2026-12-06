PARTS - قاعدة قطع العتاد (GLITCH HUNTER)

المجلدات: RAMs / CPUs / GPUs / Motherboards  (قطعة = ملف JSON واحد)

اضافة قطعة جديدة:
1) انسخ اي ملف من نفس المجلد وغيّر الاسم (الاسم = id، مثل cpu-ryzen7-7800x3d.json)
2) عدّل المحتوى (id يطابق اسم الملف، type يطابق المجلد)
3) شغّل:  node parts/build-index.js
   (يفحص الملفات ويكتب parts-data.js تلقائيا. اذا فيه خطأ يوقف ويقول اين)

الاستخدام في اي صفحة (بهذا الترتيب):
  <script src="../parts/parts-data.js"></script>
  <script src="../parts/parts-api.js"></script>   (عدّل المسار حسب مكان الصفحة)

  PartsDB.byType('CPU')            // كل المعالجات مرتبة بالمستوى
  PartsDB.get('cpu-core-i9-14900k')
  PartsDB.checkBuild({motherboard:'mb-...', cpu:'cpu-...', rams:['ram-ddr4-16gb','ram-ddr4-16gb'], gpu:'gpu-...'})
     -> { ok, errors:[...], warnings:[...] }
  PartsDB.compatibleWith('GPU', {motherboard:'mb-...'})   // للمتجر: القطع التي تناسب ما ركبه اللاعب

الفحص الحالي: Socket + عائلة المعالج (وBIOS) + نوع الرام وعددها وسعتها القصوى
+ منفذ الشاشة (AGP/PCIe وجهد AGP).

game.price / game.unlock / game.storage = null الى ان نضع جدول التوازن.
checked=true يعني ان المواصفات تم التحقق منها من مصادر (sources). false = تحتاج مراجعة.

تجربة سريعة على الجوال: افتح parts/viewer.html

GPU: game.style = assault | balanced | marksman (تعديل يدوي ممكن). القاعدة: bandwidth/coreMHz
(<0.09 اقتحام، 0.09-0.2 متوازن، >0.2 قناص). المستوى 1 دائما متوازن (اساس x1.0).
