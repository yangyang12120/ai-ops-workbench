# Site Architecture And Domain Risk Audit - 2026-06-09

## Scope

This audit reviews the current xiaoyingying.top website architecture, with focus on:

- Public reachability from other machines and WeChat.
- ICP/WeChat filing symptoms after filing approval.
- Cloudflare Pages + Worker + Tencent backend routing.
- Risks that should be isolated from ongoing feature threads.

No business feature code was changed during this audit.

## Current Architecture

```text
Browser / WeChat
  -> https://www.xiaoyingying.top
     -> Cloudflare Pages frontend
     -> Cloudflare Worker routes for /api, /files, /storage, /logs
        -> BACKEND_ORIGIN=https://api.xiaoyingying.top
        -> TCP fallback api-origin.xiaoyingying.top:3088 with Host YOUR_SERVER_IP:3088
           -> Tencent Lighthouse YOUR_SERVER_IP
              -> Nginx api.xiaoyingying.top:443
                 -> Node backend 127.0.0.1:3088
```

The intended canonical public website should be:

```text
https://www.xiaoyingying.top/
```

## Verified Facts

Checked on 2026-06-09:

- `https://www.xiaoyingying.top/` returns HTTP 200 and loads Cloudflare Pages HTML.
- `https://www.xiaoyingying.top/api/state` returns HTTP 200 backend JSON through Worker.
- `https://api.xiaoyingying.top/api/state` returns HTTP 200 backend JSON with trusted TLS.
- `http://www.xiaoyingying.top/` redirects to `https://www.xiaoyingying.top/`.
- `https://xiaoyingying.top/` fails because the apex domain resolves only to `fd10:aec2:5dae::`.
- `http://xiaoyingying.top/` fails DNS resolution from curl on this workstation.
- `https://mp.xiaoyingying.top/` returns Cloudflare HTTP 530.
- `www.xiaoyingying.top` and `mp.xiaoyingying.top` resolve to Cloudflare IPs.
- `api.xiaoyingying.top` and `api-origin.xiaoyingying.top` resolve to `YOUR_SERVER_IP`.
- The online homepage HTML does not currently contain `ICP备`, `备案`, `beian`, `miit`, or `公安`.

Update after remediation on 2026-06-09:

- `https://www.xiaoyingying.top/` now contains `豫ICP备2026023711号` linking to `https://beian.miit.gov.cn/`.
- Cloudflare DNS for `xiaoyingying.top` and `mp.xiaoyingying.top` was moved away from the old tunnel target and now points to `neirong-yunying.pages.dev`.
- Cloudflare authoritative DNS and `1.1.1.1` now return Cloudflare IPv6 for apex `AAAA`; domestic recursive DNS (`114.114.114.114`, `223.5.5.5`) may temporarily keep the old `fd10:aec2:5dae::` answer until cache TTL expires.
- Cloudflare Worker now handles `xiaoyingying.top/*` and `mp.xiaoyingying.top/*` at the edge and returns HTTP 308 to `https://www.xiaoyingying.top/`.
- Verified `https://xiaoyingying.top/`, `https://mp.xiaoyingying.top/`, and deep paths preserve path/query while redirecting to the canonical `www` host.
- Cloudflare Pages custom-domain or Redirect Rules access is no longer blocking public reachability, but keeping the redirect in Worker makes `cloudflare/wrangler.toml` the source of truth.

Domestic DNS checks against `114.114.114.114` and `223.5.5.5` produced the same high-risk apex record:

```text
xiaoyingying.top -> fd10:aec2:5dae::
```

## Key Risks

### P0 - Multiple Public Entrances Are Not Healthy

Users may receive different links:

- `https://www.xiaoyingying.top/` works.
- `https://xiaoyingying.top/` does not work.
- `https://mp.xiaoyingying.top/` returns Cloudflare 530.

This explains the symptom "it opens on my machine, but not on other computers" when different users open different hostnames or cached links.

Recommended fix:

1. Make `www.xiaoyingying.top` the canonical production site.
2. Keep Cloudflare DNS for apex/mp on Cloudflare-controlled records, not the old tunnel target.
3. Keep the Worker routes for `xiaoyingying.top/*` and `mp.xiaoyingying.top/*` until a Cloudflare Pages/Redirect Rules equivalent is configured and verified.
4. After DNS or Worker changes, verify:

```powershell
nslookup xiaoyingying.top 114.114.114.114
nslookup mp.xiaoyingying.top 114.114.114.114
curl.exe -I -L https://xiaoyingying.top/
curl.exe -I -L https://mp.xiaoyingying.top/
```

Expected:

```text
xiaoyingying.top -> 301/308 -> https://www.xiaoyingying.top/
mp.xiaoyingying.top -> 301/308 -> https://www.xiaoyingying.top/
```

### P0 - WeChat May Still Judge A Non-Canonical Domain As Unfiled

The site filing may be approved, but WeChat users can still be blocked if the link opened inside WeChat is a hostname that is not correctly filed, not correctly reachable, or not configured in WeChat admin surfaces.

Likely current triggers:

- Links using apex `xiaoyingying.top` or `mp.xiaoyingying.top` from before the redirect fix, especially if cached in WeChat.
- Homepage does not visibly display an ICP filing number.
- WeChat Official Account / Open Platform domain configuration may not yet include the exact production hostname.

Recommended fix:

1. Use only `https://www.xiaoyingying.top/` in QR codes, menus, official account articles, Feishu links, and shared links until apex/mp are healthy.
2. Add the ICP filing number to the public page footer, linking to `https://beian.miit.gov.cn/`.
3. In WeChat admin, configure the exact final domain as needed:
   - Official Account business domain: `www.xiaoyingying.top`
   - JS interface security domain: `www.xiaoyingying.top`
   - Web authorization domain: `www.xiaoyingying.top`
4. Upload the WeChat verification file to the frontend static root if WeChat requires one.
   - The current frontend project has no `public/` directory.
   - Recommended implementation: create `wechat-mp-rpa-ui/public/MP_verify_xxx.txt`, so Vite copies it to site root.
5. Do not use `api.xiaoyingying.top` or `mp.xiaoyingying.top` as user-facing WeChat links.

### P1 - Canonical Host Redirect Exists In Backend, But Not At Cloudflare Edge For All Hosts

`backend/server.mjs` can redirect public static requests from bare domain/http to `https://www.xiaoyingying.top`, but Cloudflare Pages handles the `www` frontend and the broken apex/mp requests may not reach this backend logic.

Recommended fix:

- Move public hostname canonicalization to Cloudflare Redirect Rules or Pages custom domain settings.
- Keep backend canonicalization as defense-in-depth only.

### P1 - API Worker Still Depends On TCP Fallback

The Worker keeps a TCP fallback because Tencent/DNSPod domain filing blocks previously affected API-domain Host headers. This is operationally useful, but it is not a clean long-term architecture.

Recommended fix:

- Keep the TCP fallback for now because it protects login/API availability.
- After Tencent filing and domain routing are fully stable, run a controlled test with standard fetch to `https://api.xiaoyingying.top`.
- Only remove TCP fallback after API, login, file, storage, streaming, and Feishu SSE are verified from multiple networks.

### P1 - Codx Upstream Is Still A Known Unavailable Service

The Codx route is now wired, but production `127.0.0.1:3001` is not listening.

Current behavior is acceptable for diagnosis:

```json
{"ok":false,"data":{"ok":false,"configured":true,"error":"fetch failed"}}
```

Recommended fix:

- Either deploy the Codx upstream service on the production server, or hide/disable Codx-specific actions behind the health state until the service is available.

### P2 - Public ICP Footer Was Missing

The public HTML did not expose ICP filing text before remediation. This can hurt user trust and platform review.

Remediated frontend task:

- Added a small legal/footer block to login and authenticated shells.
- Used the approved filing number: `豫ICP备2026023711号`.
- Linked the ICP number to `https://beian.miit.gov.cn/`.
- Kept it unobtrusive on mobile.

## Recommended Work Distribution

### Ops / Domain Thread

Owner: operations or Team Lead.

Tasks:

- Fix Cloudflare DNS for apex `xiaoyingying.top`.
- Decide whether `mp.xiaoyingying.top` is supported or retired.
- Add Cloudflare Redirect Rules:
  - `http://xiaoyingying.top/*` -> `https://www.xiaoyingying.top/$1`
  - `https://xiaoyingying.top/*` -> `https://www.xiaoyingying.top/$1`
  - `https://mp.xiaoyingying.top/*` -> `https://www.xiaoyingying.top/$1`, if mp is retired.
- Verify from public DNS and phone network.

### Frontend Thread

Owner: frontend/mobile agent.

Tasks:

- Add ICP footer using the approved filing number.
- Add `wechat-mp-rpa-ui/public/MP_verify_xxx.txt` when WeChat admin provides the verification file.
- Ensure footer displays correctly on desktop and mobile login/authenticated views.
- Avoid touching business page internals while other feature threads are active.

### Backend / Worker Thread

Owner: backend/infra agent.

Tasks:

- Keep `/api/state`, login, files, storage and logs checks documented.
- Keep TCP fallback for now.
- Add a small health/runbook page or JSON endpoint only if useful; avoid broad backend refactors during active feature work.

### QA Thread

Owner: QA/regression agent.

Tasks:

- Maintain a domain matrix:
  - `https://www.xiaoyingying.top/`
  - `https://xiaoyingying.top/`
  - `https://mp.xiaoyingying.top/`
  - `https://api.xiaoyingying.top/api/state`
  - `https://www.xiaoyingying.top/api/state`
- Test from:
  - workstation network
  - mobile 4G/5G
  - WeChat in-app browser
  - at least one other computer
- Record screenshots of WeChat filing prompts before and after DNS/WeChat admin changes.

## Immediate Action Checklist

1. Done: confirmed the exact ICP filing number.
2. Done: moved apex/mp away from the old tunnel target and added Worker edge redirects to `www`.
3. Done: added ICP footer and redeployed Cloudflare Pages.
4. Still required in WeChat admin: configure domains for `www.xiaoyingying.top`.
5. Still required when WeChat provides it: add the `MP_verify_xxx.txt` verification file to `wechat-mp-rpa-ui/public/`.
6. Still required: retest the domain matrix from mobile network and WeChat after WeChat cache/admin changes settle.

## Verification Commands

```powershell
nslookup www.xiaoyingying.top 114.114.114.114
nslookup xiaoyingying.top 114.114.114.114
nslookup mp.xiaoyingying.top 114.114.114.114
curl.exe -I -L https://www.xiaoyingying.top/
curl.exe -I -L https://xiaoyingying.top/
curl.exe -I -L https://mp.xiaoyingying.top/
curl.exe -I -L https://api.xiaoyingying.top/api/state
curl.exe -I -L https://www.xiaoyingying.top/api/state
curl.exe -sS https://www.xiaoyingying.top/ | Select-String -Pattern 'ICP备|备案|beian|miit'
```

## Architecture Decision

For the current stage, standardize on:

```text
Canonical website: https://www.xiaoyingying.top/
API in browser: same-origin paths under https://www.xiaoyingying.top/api/*
API origin for Worker/server checks: https://api.xiaoyingying.top/
Deprecated or redirect-only user entrances: xiaoyingying.top, mp.xiaoyingying.top
```

This minimizes user-facing hostnames, reduces WeChat/ICP review ambiguity, and keeps frontend code simple because the browser only talks to same-origin `/api/*`.
