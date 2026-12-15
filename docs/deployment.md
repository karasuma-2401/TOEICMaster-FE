# TOEICMaster Frontend Deployment Guide

Use this guide when an AI coding agent inspects, configures, or deploys `TOEICMaster-FE` on Vercel.
When both repositories are available in the workspace, also read `../TOEICMaster-BE/docs/runbooks/mvp-production-deployment.md` and `../TOEICMaster-BE/docs/runbooks/ai-agent-deployment-operations.md`.

---

## 1. AI Agent Autonomy and Security Boundaries

- **Autonomous read-only actions:** query `GET /api/system/ping`, inspect `/login` or `/register` public output, and inspect Vercel metadata with `vercel:get_project`, `vercel:list_deployments`, `vercel:get_deployment`, or `vercel:filter_project_envs` (`decrypt: "false"`).
- **Require explicit user approval before:** editing Vercel environment variables, triggering production redeployments, or pushing Git commits.
- **Never expose secrets:** never read decrypted secret values unless strictly needed, never place secrets in `NEXT_PUBLIC_` variables or client components, and never commit `.env` or `.env.local`.

---

## 2. Vercel Service Coordinates (Non-Secret)

| Setting                   | Value                                                           |
| ------------------------- | --------------------------------------------------------------- |
| **Project Name / ID**     | `toeicmaster-fe` (`prj_x9DhVtV3PHUkqG0nNhV5oOBoS6qh`)           |
| **Team ID**               | `team_mnqaYQy4oOL0ABmei1maz7Ri`                                 |
| **Production URL**        | `https://toeicmaster-fe.vercel.app`                             |
| **Runtime & Framework**   | Next.js (`output: "standalone"`), Node.js `24.x`, region `iad1` |
| **Paired Backend Origin** | `https://toeicmaster-be.onrender.com`                           |

---

## 3. Production Environment Variables

Configure these keys in the Vercel **Production** environment (no `NEXT_PUBLIC_` prefix):

| Key                       | Purpose                                                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`            | Backend origin without `/api/v1` (`https://toeicmaster-be.onrender.com`)                                                                                 |
| `AUTH_SESSION_SECRET`     | High-entropy random secret for BFF session encryption                                                                                                    |
| `GOOGLE_CLIENT_ID`        | Public Google OAuth 2.0 Web Client ID (`1028501821398-b3fpiigadsk7sfkciivc71tul65mpk61.apps.googleusercontent.com`), matching backend `Google__ClientId` |
| `TRUST_PROXY_HEADERS`     | `true` behind Vercel ingress                                                                                                                             |
| `API_UPSTREAM_TIMEOUT_MS` | `45000` (upstream BFF request timeout)                                                                                                                   |
| `API_UPLOAD_TIMEOUT_MS`   | `60000` (upstream BFF upload timeout)                                                                                                                    |
| `API_HEALTH_TIMEOUT_MS`   | `15000`                                                                                                                                                  |
| `ADMIN_PREVIEW`           | `false`                                                                                                                                                  |

---

## 4. Vercel and BFF Operational Notes

- **Updating `sensitive` environment variables:** when calling `vercel:edit_project_env`, send only `{ value }` in `requestBody`; including `key` or `type` returns `400 BAD_REQUEST` (`You cannot change the key of a Sensitive Environment Variable`).
- **Redeploy required after env edits:** updated Vercel environment variables only apply to new deployments; trigger a production redeploy via `vercel:create_deployment` (`deploymentId`, `name: "toeicmaster-fe"`, `project: "prj_x9DhVtV3PHUkqG0nNhV5oOBoS6qh"`, `target: "production"`) and wait for `readyState == "READY"`.
- **Preview vs production URLs:** `ssoProtection.enabled` protects preview hostnames (`*-tylerpalms-projects.vercel.app`), so public checks should target `https://toeicmaster-fe.vercel.app`.
- **Same-origin CSRF enforcement:** state-changing BFF routes under `src/app/api/` check `sameOrigin(request)`, so `curl` tests against `https://toeicmaster-fe.vercel.app/api/...` require `-H "Origin: https://toeicmaster-fe.vercel.app"`.
- **4.5 MB payload limit:** Vercel Serverless Functions enforce a 4.5 MB request body ceiling, so large media uploads use presigned direct-to-R2 URLs rather than BFF proxying.
- **Google OAuth requirements:** `/login` and `/register` read `process.env.GOOGLE_CLIENT_ID` dynamically (`export const dynamic = "force-dynamic"`), and `https://toeicmaster-fe.vercel.app` must be listed under **Authorized JavaScript origins** in Google Cloud Console.

---

## 5. Verification Commands

```sh
curl --fail -i https://toeicmaster-fe.vercel.app/api/system/ping
curl -sS https://toeicmaster-fe.vercel.app/login | grep -oE "[0-9]+-[a-zA-Z0-9]+\.apps\.googleusercontent\.com"
```
