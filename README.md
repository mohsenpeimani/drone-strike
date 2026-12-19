# DRONE STRIKE — مرحله A (هستهٔ قابل‌بازی)

بازی اکشن داستانی/تخیلی با نقش اپراتور پهپاد؛ HTML5 Canvas + JavaScript خالص، PWA، آفلاین. بدون وابستگی خارجی.

## اجرا
محلی (سرویس‌ورکر فقط روی `localhost` یا `https` کار می‌کند):
    cd drone-strike && python3 -m http.server 8000
سپس `http://localhost:8000` را در Chrome باز کنید.

## نصب روی اندروید
۱. پوشه را روی GitHub Pages یا Cloudflare Pages منتشر کنید (HTTPS لازم است).
۲. آدرس را در Chrome اندروید باز کنید و یک‌بار کامل بارگذاری شود.
۳. منوی ⋮ ← «Install app» یا «افزودن به صفحه اصلی».

## آفلاین
پس از اولین بارگذاری، Service Worker همهٔ فایل‌ها را کش می‌کند. با قطع اینترنت بازی باز و اجرا می‌شود.

## کنترل
- نیمهٔ چپ: جوی‌استیک شناور برای حرکت
- نیمهٔ راست: کشیدن = جابه‌جایی ضربدر هدف‌گیری؛ لمس کوتاه = هدف‌گیری و شلیک
- دکمه‌ها: شلیک (نگه‌داشتن)، زوم، توقف، شروع مجدد
- کیبورد (برای تست): WASD حرکت، IJKL هدف، Space شلیک، Z زوم، P توقف

## انتشار (توسط شما)
    git init && git add . && git commit -m "phase A"
    # ساخت مخزن در GitHub، سپس:
    git remote add origin <URL> && git push -u origin main
برای Cloudflare Pages: مخزن را وصل کنید؛ Build command خالی، Output directory = `/`.

## ساختار
index.html · style.css · game.js (موتور) · missions.js (داده) · assets.js (گرافیک رویه‌ای/صدا/ذخیره) · manifest.json · service-worker.js · آیکون‌ها
