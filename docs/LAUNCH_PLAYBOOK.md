# EveryCityMap v1.0.0 — Go-Live & First-1000-Users Launch Playbook

> **Status**: Feature-frozen v1.0.0 Release Candidate · Zero required environment variables · Ready for 3-minute Vercel deployment.

---

## 1. 3-Minute Vercel Production Deployment Checklist

1. **Import GitHub Repository**
   - Open [vercel.com/new](https://vercel.com/new) and select **`kenshin-ai-101/everycitymap`**.
   - Framework Preset: **Next.js** (auto-detected via `vercel.json`).
   - Install / Build Commands: leave defaults (`pnpm install` automatically runs `postinstall` to copy `public/maplibre-gl-worker.mjs`).
   - **Environment Variables**: **None required on day 1!** `SITE_URL` in `src/lib/ogCardModel.ts` automatically resolves `VERCEL_PROJECT_PRODUCTION_URL` (your `*.vercel.app` URL) so OG cards, `sitemap.xml`, `robots.txt`, `canonical`, and JSON-LD work immediately out of the box.
2. **Click Deploy** (~90 seconds build time for 84 static pages + 6 Serverless API routes).
3. **Enable Built-in Telemetry (2 clicks in Vercel Dashboard)**
   - Project → **Analytics** tab → **Enable Web Analytics** (receives automatic pageviews + custom `poster_exported` & `share_link_copied` funnel events via `src/lib/analytics.ts`).
   - Project → **Speed Insights** tab → **Enable Speed Insights** (real-user Core Web Vitals).
4. **Later, When Binding a Custom Domain (e.g. `everycitymap.com`)**
   - Project → **Settings → Domains** → Add domain & configure DNS (`A` / `CNAME`).
   - Optionally set `NEXT_PUBLIC_SITE_URL=https://everycitymap.com` in Production env vars and redeploy so every URL locks to your primary domain.
   - Submit `https://<your-domain>/sitemap.xml` in **Google Search Console** & **Bing Webmaster Tools** (indexes all 65 curated city guide pages + calculator + directory).

---

## 2. 60-Second Post-Deploy Production Verification

Replace `<YOUR_APP>` with your live Vercel domain and run from local workspace:

```bash
# 1. Automated full production smoke check against live Vercel URL
E2E_BASE_URL=https://<YOUR_APP>.vercel.app pnpm run e2e:smoke

# 2. Quick HTTP header + OG + PWA sanity check
curl -sI https://<YOUR_APP>.vercel.app/ | grep -iE 'x-frame-options|x-content-type-options|referrer-policy'
curl -s https://<YOUR_APP>.vercel.app/manifest.webmanifest | head -c 260
```

External Rich Card Validators (paste your live URL):
- **OpenGraph / X / Discord Preview**: [opengraph.xyz](https://www.opengraph.xyz/) — test:
  - `https://<YOUR_APP>.vercel.app/` (Brand card)
  - `https://<YOUR_APP>.vercel.app/city/tokyo` (City art card)
  - `https://<YOUR_APP>.vercel.app/studio/tokyo?mode=compare&cm=cities&theme=midnight&rcity=paris` (Dual-city split card)
  - `https://<YOUR_APP>.vercel.app/studio/sanfrancisco?mode=deconstruct&theme=paper&layout=slab` (Isometric 3D card)
- **Google Rich Results (JSON-LD)**: [search.google.com/test/rich-results](https://search.google.com/test/rich-results) — test `/`, `/cities`, `/city/tokyo`, `/tools/print-size-calculator`.

---

## 3. Ready-to-Post Launch Copy Pack (Week 1 Distribution)

### A. Product Hunt
- **Tagline (≤60 chars)**: `Turn any city on Earth into 8K posters & 3D relief dioramas`
- **Short Pitch**:
  > EveryCityMap is a browser-native cartography studio for creating gallery-grade city map art — no account, no Photoshop, zero server render queue.
  >
  > - **22 curated art & neon themes** with 3-color live tuning & custom JSON import
  > - **8-layer 3D terrain dioramas** powered by real 30m DEM elevation + historical map time slider
  > - **4 interactive workshops**: 1:1 Dual-City Compare, 1:1 3-City Life Triptych, 5-Theme Spectrum Ribbon & 3D Relief Slab
  > - **True prepress exports**: up to 8K PNG, layered physical-mm Vector SVG, and 300 DPI PDF with 3mm `/TrimBox` bleed & crop marks — plus live living-room wall mockups
- **Best 5 Launch Screenshots to Upload**:
  1. Tokyo 3D Paper Relief Slab (white studio plinth)
  2. Living-room framed Mockup preview of a Kyoto / Tokyo poster
  3. 1:1 Dual-City Split Curtain (`Tokyo vs Paris`)
  4. 1:1 3-City Life Triptych (`HOME · STUDY · LIFE` gallery frame)
  5. 5-Theme Spectrum Ribbon collage

### B. X / Twitter Launch Thread (Hook Tweet)
> I built a browser-based city map studio that turns any coordinates on Earth into:
> • 22-theme 8K wall posters (with living-room frame mockups)
> • 8-layer 3D terrain dioramas from real 30m elevation
> • 1:1 true-scale 3-city triptychs & dual-city comparisons
> • Print-shop-ready 300 DPI PDFs with 3mm bleed & layered Vector SVGs
>
> Free, zero signup, runs 100% in WebGL2:
> https://<YOUR_APP>.vercel.app
>
> Drop your city below — I'll reply with your custom 3D relief link 👇

### C. Reddit (`r/MapPorn`, `r/InternetIsBeautiful`, `r/SideProject`)
- **r/MapPorn visual hook**: Post a crisp 1:1 equal-scale comparison image (`Tokyo vs Paris` or `Venice vs Amsterdam` or `San Francisco 1975 vs 2020`) exported directly from EveryCityMap, then share the interactive comparison link in the top comment.
- **r/SideProject angle**: Emphasize zero-backend client WebGL2 rendering, 300 DPI `/TrimBox` pure-JS PDF generator, and 84 statically generated SEO city pages.

### D. 小红书 / 即刻（中文首发帖）
- **标题**：`免费做了一套「人生三城」和「3D 地形沙盘」地图海报神器，直接出 300 DPI 印刷 PDF`
- **正文亮点**：
  - 选你出生、上学、工作的 3 座城，一键生成 **1:1 真实同比例尺三联挂画**，还能实时看挂在客厅/书桌上的装裱效果
  - 任意城市一键拆成 **8 层 3D 地形纸雕沙盘**（真实 30m 高程起伏）
  - 22 套艺术与霓虹配色 + 支持直接输入经纬度，最高导 **8K PNG / 分层矢量 SVG / 3mm 出血印刷 PDF**
  - 免注册、打开浏览器就能玩，评论区报城市名直接甩你专属 3D 沙盘链接

---

## 4. 14-Day Post-Launch Decision Gate (Data-Driven v1.1)

Watch these 3 metrics in **Vercel Web Analytics** over the first 14 days — do NOT build new features until real user behavior speaks:

| Metric | Event / Signal | Decision Trigger |
| :--- | :--- | :--- |
| **Top Export Format** | `poster_exported` (`format`: `pdf` / `svg` / `png` / `mockup`) | If >30% exports are 300 DPI `pdf` / `8k` / `triptych` → prioritize **Stripe digital unlock or Gelato/Printful POD framed print checkout**. |
| **Viral Sharing Ratio** | `share_link_copied` (`workshop`: `compare` / `triptych` / `ribbon` / `deconstruct`) | Double down distribution & landing-page hero on whichever workshop has the highest share-to-visit ratio. |
| **Organic Search Pull** | Top landing pages (`/city/[slug]`, `/tools/print-size-calculator`) | Expand curated editorial guides & city catalog only for regions showing real search impressions in Search Console. |
