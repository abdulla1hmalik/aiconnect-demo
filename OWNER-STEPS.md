# NexaFlow — Abdullah ke steps (ek ek karke)

Ye woh kaam hain jo sirf aap kar sakte hain, kyunke ye aap ke accounts hain.
Sab kuch muft hai. Kahin card nahi lagega. Password kabhi chat mein na bhejein.

## Step 1 — Cloudflare account (muft)
1. https://dash.cloudflare.com/sign-up kholein.
2. Apni email se muft account banayein. Card wala plan na lein, Free hi rakhein.

## Step 2 — Computer par tayyari (ek dafa)
1. Project folder mein terminal kholein.
2. `npm install` chalayein.
3. `npx wrangler login` chalayein — browser khulega, Allow daba dein.

## Step 3 — Database banayein (muft D1)
1. `npx wrangler d1 create nexaflow` chalayein.
2. Jo `database_id` screen par aaye, woh `wrangler.toml` mein
   `REPLACE_WITH_D1_DATABASE_ID` ki jagah likh dein.
3. `npm run db:migrate:remote` chalayein.

## Step 4 — Site live karein (muft workers.dev link)
1. `npm run deploy` chalayein.
2. Screen par link aayega, masalan `https://nexaflow.<aapka-naam>.workers.dev`
3. Woh link khol kar khud dekhein ke site chal rahi hai.

## Step 5 — TensorPass site key (muft)
1. https://plan.tensorpass.app/sites kholein, sign in karein.
2. Apna workers.dev wala domain likhein (sirf domain, https:// ke baghair).
3. Key copy karein — `tpk_` se shuru hogi. Ye key public hoti hai, chhupani nahi parti.
4. `src/main.js` mein `tpk_YOUR_KEY_HERE` ki jagah apni key likh dein.
5. Dobara `npm run deploy` chalayein.
   Is ke baad jin visitors ke paas AI Wallet nahi, unhein bhi roz 3 muft jawab milenge.

## Step 6 — Khud test karein
1. Live link kholein.
2. "Talk to AI" dabayein, apna AI account connect karein
   (AI Wallet extension, ya Sign in with TensorPass / OpenRouter).
3. Poochhein: "Which plan fits a team of 12 with a $60 monthly budget?"
4. Jawab mein Growth plan aana chahiye.
5. Phir kahein: "I need help, my invoices are not syncing" —
   ticket banne se pehle confirmation card aayega, Approve dabayein,
   ticket number (NF-...) milna chahiye.
6. Screenshot le lein.

## Step 7 — GitHub par lagayein
1. https://github.com/new kholein, login hon `abdulla1hmalik` se.
2. Repository name: `aiconnect-demo`, Public rakhein, Create dabayein.
3. Terminal mein project folder se:
   `git init && git add . && git commit -m "NexaFlow — TensorPass AI Connect demo"`
4. `git branch -M main`
5. `git remote add origin https://github.com/abdulla1hmalik/aiconnect-demo.git`
6. `git push -u origin main`
   (GitHub password ki jagah token mange to GitHub Settings → Developer settings
   → Personal access tokens se token banayein. Token chat mein kabhi na bhejein.)

## Step 8 — Ilan ko reply
1. `SUBMISSION.md` mein tayyar email draft hai.
2. Us mein `[DEMO LINK]` ki jagah apna workers.dev link likhein.
3. `[REPO LINK]` ki jagah GitHub repo ka link likhein.
4. Bhejne se pehle mujhe dikha dein, phir bhejein.
