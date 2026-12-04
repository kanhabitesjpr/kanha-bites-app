# KANHA BITES — Final Upgrade Package

## इस पैकेज में हुए बदलाव
- Dashboard के लिए Cream / Cocoa / Champagne रंगों की theme.
- Home page का संदेश Breakfast + Lunch दोनों को स्पष्ट करता है.
- `Chat with Kanha` नाम का floating FAQ assistant जोड़ा गया है. यह offline/local FAQ उत्तर देता है; यह live AI सेवा नहीं है.
- Customer, Admin, Kitchen और Rider dashboard में notification panel को ऊपर रखा गया है. यह मौजूदा `notifications` table और `user_id` field पर निर्भर है; वास्तविक visibility Supabase RLS से नियंत्रित होगी.
- Customer के `नया बच्चा जोड़ें` बटन के तुरंत नीचे child form रखा गया है.
- `.env.example` को placeholders से बदला गया है. इस ZIP में वास्तविक `.env` शामिल नहीं है.
- PWA manifest में Cream theme color और Breakfast + Lunch description सेट की गई है.

## जरूरी सुरक्षा
1. अपनी असली Supabase URL और Publishable Key को StackBlitz Environment Variables में रखें.
2. `.env` या `.env.local` को GitHub पर commit न करें. `.gitignore` में इनके ignore नियम पहले से हैं.
3. `.env.example` में केवल placeholder values हैं.
4. `service_role` या secret key को कभी भी `VITE_` variable या frontend code में न रखें.

## StackBlitz में लगाने का तरीका
1. ZIP extract करें.
2. अपने मौजूदा प्रोजेक्ट की backup copy रखें.
3. इस ZIP के source/config files को प्रोजेक्ट में update करें. अपनी असली `.env` फाइल को अलग सुरक्षित रखें; इस ZIP में वह जानबूझकर नहीं है.
4. StackBlitz में Environment Variables उसी project/repository scope में configured रखें.
5. Dependencies install होने के बाद `npm run build` चलाएँ.

## iPhone / iOS
इस संस्करण में iOS के लिए PWA install flow रखा गया है, Native iOS `.ipa` नहीं. iPhone पर Safari में वेबसाइट खोलें → Share → Add to Home Screen → Add. वेबसाइट HTTPS पर deploy होनी चाहिए. App Store/TestFlight के लिए भविष्य में अलग native iOS build, Apple Developer signing और Xcode workflow आवश्यक होगा.

## Android
मौजूदा Capacitor Android project और GitHub Actions workflow सुरक्षित रखे गए हैं. Release APK/AAB को Play Store या direct distribution से पहले Android signing, package configuration और वास्तविक device testing की जरूरत होगी.

## Database / SQL सीमा
इस source ZIP से Supabase Database schema, RLS policies, RPC functions, notification delivery और background GPS की वास्तविक स्थिति प्रमाणित नहीं की जा सकती. इनकी final verification के लिए project के SQL migrations/schema और Supabase policies की समीक्षा तथा वास्तविक test accounts से परीक्षण आवश्यक है.

## Build verification
इस working environment में `npm ci` dependency download timeout हुआ, इसलिए इस पैकेज के लिए production build pass होने का दावा नहीं किया जा रहा. StackBlitz में dependencies install होने के बाद `npm run build` चलाकर परिणाम जाँचें.
