# 🔐 School Telegram Report System (Secured for Hosting)

ប្រព័ន្ធផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ និងលំហាត់ទៅក្រុម Telegram អាណាព្យាបាលសិស្ស (ខ្មែរ / English) ដែលត្រូវបានពង្រឹងសុវត្ថិភាពកម្រិត Production សម្រាប់ដាក់ Hosting (Render, Vercel, Railway, VPS/Docker)។

## 🛡️ មុខងារសុវត្ថិភាព (Security Architecture)

1. **Server-Side Login ពិតប្រាកដ (មិនអាច Bypass តាម F12 / DevTools)**
   - ទំព័រ Dashboard (`/`) ត្រូវបានការពារនៅលើ Server (`views/dashboard.html` មិនស្ថិតក្នុង `public/` ឡើយ) — បើមិនទាន់ Login នឹង Redirect ទៅ `/login` ភ្លាម។
   - ពាក្យសម្ងាត់ត្រូវបាន Hash ដោយ `crypto.scrypt` + Random Salt និងពិនិត្យដោយ Constant-Time (`timingSafeEqual`) ដើម្បីការពារ Timing Attack & Username Enumeration។
2. **លាក់ Telegram Bot Token & Chat ID ១០០% នៅលើ Server (`.env`)**
   - Token និង Chat ID មិនដែលបញ្ជូនទៅ Browser ឬទុកក្នុង `localStorage` ឡើយ។
   - Server ជាអ្នកផ្ទៀងផ្ទាត់ទិន្នន័យ បង្កើតទម្រង់សារ និងផ្ញើទៅ `api.telegram.org` ដោយផ្ទាល់ ព្រមទាំងលុប/លាក់ Token ចេញពី Error Logs គ្រប់ករណី។
3. **Session & CSRF & Brute-Force Protection**
   - Session Cookie ជាប្រភេទ `HttpOnly; Secure; SameSite=Strict` ចុះហត្ថលេខា HMAC-SHA256 និងភ្ជាប់ជាមួយ `pwVersion` (ពេល Admin បិទគណនី ឬប្តូរពាក្យសម្ងាត់ Session ចាស់ទាំងអស់ឈប់ដំណើរការភ្លាមៗ)។
   - ការពារ CSRF ដោយ Double-Submit Token (`X-CSRF-Token`) + ពិនិត្យ `Origin/Referer` គ្រប់សំណើ POST/PATCH/DELETE។
   - ការពារ Brute-Force (Login ខុស ៥ ដងក្នុង ១៥ នាទី នឹងជាប់ Lock បណ្តោះអាសន្ន) និង Rate Limit លើការផ្ញើរបាយការណ៍។
4. **Role-Based Access Control (Admin + គ្រូបង្រៀនច្រើននាក់)**
   - **Admin**: គ្រប់គ្រងគណនីគ្រូ (បង្កើត/បិទ/ប្តូរលេខសម្ងាត់/លុប), បើក/បិទ Live Mode, តេស្ត Telegram Bot ពី Server និងមើល Audit Logs។
   - **Teacher**: ចូលផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ និងប្តូរពាក្យសម្ងាត់ខ្លួនឯង (មិនអាចចូល `/api/admin/*` ឬឃើញការកំណត់ Bot)។
5. **ការពារ XSS & Strict Security Headers**
   - លុប `cdn.tailwindcss.com` និង Inline Script ចោលទាំងស្រុង (Pre-compiled CSS + Strict CSP `script-src 'self'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS)។
   - DOM Rendering សុវត្ថិភាព ១០០% (មិនប្រើ `innerHTML` លើទិន្នន័យអ្នកប្រើ ឬ `localStorage` ឡើយ)។

---

## 🚀 ការដំឡើង និងសាកល្បងលើម៉ាស៊ីន (Local Setup)

```bash
# 1. ដំឡើង Dependencies
npm install

# 2. ចងក្រង CSS
npm run build

# 3. បង្កើតគណនី Admin ដំបូង និង .env ដោយស្វ័យប្រវត្តិ
npm run setup

# 4. ចាប់ផ្តើមដំណើរការ Server
npm start
```

បន្ទាប់មកបើក Browser ទៅកាន់: `http://localhost:4820`

---

## ☁️ វិធីដាក់ Hosting ដោយសុវត្ថិភាព

### ជម្រើសទី ១៖ Render / Railway / VPS (ណែនាំ — Admin អាចបន្ថែមគ្រូតាម Web បានផ្ទាល់)

1. Push កូដឡើង GitHub (**ចំណាំ៖** `.env` និង `data/` ត្រូវបានដាក់ក្នុង `.gitignore` ស្រាប់ ដូច្នេះ Secret មិនលេចធ្លាយឡើង GitHub ឡើយ)។
2. ភ្ជាប់ Repo ទៅ Render (អាចប្រើ `render.yaml`) ឬ Railway។
3. កំណត់ **Environment Variables** នៅលើ Hosting Dashboard៖
   - `NODE_ENV=production`
   - `SESSION_SECRET` = (យកពីលទ្ធផល `npm run setup` ឬបង្កើតថ្មី ≥ 32 តួអក្សរ)
   - `TELEGRAM_BOT_TOKEN` = Token ពី `@BotFather`
   - `TELEGRAM_CHAT_ID` = លេខ Group ID (ឧ. `-1001234567890`)
   - `TELEGRAM_LIVE_MODE=true`
   - `ADMIN_USERNAME` = ឈ្មោះ Admin (ឧ. `admin`)
   - `ADMIN_PASSWORD_HASH` = យកពី `npm run hash-password` (ឬដាក់ `USERS_JSON` ពី `npm run manage-users export-env`)
4. **ចំណាំសម្រាប់ Render Free Tier**: ប្រសិនបើអ្នកចង់ឱ្យការបន្ថែមគណនីគ្រូតាម Web UI នៅគង់វង្សរហូតពេល Server Restart សូមប្រើ Persistent Disk (`DATA_DIR=/var/data`) ឬប្រើ `USERS_JSON`។

### ជម្រើសទី ២៖ Vercel (Serverless)

1. ដំឡើងគណនី Admin និងគ្រូបង្រៀនលើម៉ាស៊ីនសិន៖
   ```bash
   npm run setup
   npm run manage-users add        # បន្ថែមគណនីគ្រូតាមត្រូវការ
   npm run manage-users export-env # យកតម្លៃ USERS_JSON=...
   ```
2. Deploy ទៅ Vercel (`vercel.json` រៀបចំរួចស្រាប់)។
3. ដាក់ Environment Variables នៅ Vercel Project Settings៖
   - `NODE_ENV=production`
   - `SESSION_SECRET`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
   - `TELEGRAM_LIVE_MODE=true`
   - `USERS_JSON` (តម្លៃ Base64 ដែលបាន Export ពីជំហានទី ១)

### ជម្រើសទី ៣៖ Docker / VPS

```bash
docker build -t school-telegram-report .
docker run -d --name school-report -p 4820:4820 \
  --env-file .env \
  -v $(pwd)/data:/app/data \
  school-telegram-report
```

---

## 🛠️ ពាក្យបញ្ជាជំនួយ (CLI Commands)

- `npm run setup` — រៀបចំ `.env` + Admin ដំបូង
- `npm run hash-password` — បង្កើត `scrypt` password hash សម្រាប់ដាក់ក្នុង Hosting Env
- `npm run manage-users list` — មើលបញ្ជីគណនីទាំងអស់
- `npm run manage-users add` — បន្ថែមគណនីគ្រូ/Admin ថ្មី
- `npm run manage-users reset-pw <username>` — កំណត់ពាក្យសម្ងាត់ថ្មី
- `npm run manage-users export-env` — Export `USERS_JSON` (Base64) សម្រាប់ Vercel
- `npm test` — រត់តេស្តសុវត្ថិភាពស្វ័យប្រវត្តិ (Automated Security Test Suite)
