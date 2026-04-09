
import { useState } from "react";

const steps = [
  {
    id: 1,
    title: "1. Login Initiated",
    icon: "👤",
    from: "Client App",
    to: "Entra ID",
    color: "#6366f1",
    description: "User clicks 'Login'. App redirects browser to Entra ID's /authorize endpoint.",
    detail: {
      label: "Authorization Request",
      code: `GET /oauth2/v2.0/authorize
  ?client_id=<app-id>
  &response_type=code
  &redirect_uri=https://yourapp.com/callback
  &scope=openid profile email User.Read
  &state=<csrf-token>
  &code_challenge=<PKCE-hash>
  &code_challenge_method=S256`,
      note: "PKCE (code_challenge) prevents auth code interception attacks — critical for SPAs & mobile apps.",
    },
  },
  {
    id: 2,
    title: "2. User Authenticates",
    icon: "🔐",
    from: "User",
    to: "Entra ID",
    color: "#8b5cf6",
    description: "Entra ID handles login: password, MFA, SSO, Conditional Access. Your app never sees credentials.",
    detail: {
      label: "Entra ID Login UI",
      code: `Entra ID handles:
  ✔ Password / Passwordless
  ✔ MFA (Authenticator, SMS, FIDO2)
  ✔ SSO (if already signed in)
  ✔ Conditional Access policies
  ✔ Risk-based evaluation`,
      note: "Your app is completely isolated from credential handling. This is the key security benefit of delegated auth.",
    },
  },
  {
    id: 3,
    title: "3. Auth Code Returned",
    icon: "🎫",
    from: "Entra ID",
    to: "Client App",
    color: "#a855f7",
    description: "After success, Entra ID redirects back with a short-lived one-time authorization code (~10 min).",
    detail: {
      label: "Redirect with Code",
      code: `GET https://yourapp.com/callback
  ?code=0.AXoA_xyz_short_lived_code...
  &state=<your-original-csrf-token>

⚠ App must verify state === original state
  → prevents CSRF attacks`,
      note: "The auth code is useless on its own — it must be exchanged for tokens with the client secret.",
    },
  },
  {
    id: 4,
    title: "4. Token Exchange",
    icon: "🔄",
    from: "App Backend",
    to: "Entra ID",
    color: "#ec4899",
    description: "Your server (never the browser) POSTs the code + client secret to get real tokens.",
    detail: {
      label: "Token Request (server-to-server)",
      code: `POST /oauth2/v2.0/token
  client_id=<app-id>
  &client_secret=<secret>       ← stays on server!
  &grant_type=authorization_code
  &code=0.AXoA_xyz...
  &redirect_uri=https://yourapp.com/callback
  &code_verifier=<original-PKCE-value>

Response:
  {
    "access_token":  "eyJ0...",   ← JWT for APIs
    "id_token":      "eyJ0...",   ← JWT for identity
    "refresh_token": "0.ARo...",  ← opaque, long-lived
    "expires_in":    3600
  }`,
      note: "The client_secret NEVER touches the browser. This is why code exchange must happen server-side.",
    },
  },
  {
    id: 5,
    title: "5. API Call with Token",
    icon: "📡",
    from: "Client App",
    to: "Your API",
    color: "#f59e0b",
    description: "App attaches the access token as a Bearer token in every API request.",
    detail: {
      label: "Authenticated API Request",
      code: `GET /api/user/profile
  Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGci
                        OiJSUzI1NiIsImtpZCI6ImFiYzEy
                        MyJ9.eyJpc3MiOiJodHRwcz...

  → Your API receives and validates this token`,
      note: "The token is self-contained — your API can validate it without calling Entra ID on every request.",
    },
  },
  {
    id: 6,
    title: "6. Server Validates JWT",
    icon: "✅",
    from: "Your API",
    to: "JWKS Endpoint",
    color: "#10b981",
    description: "API fetches Entra ID's public keys, verifies the signature, and checks all claims.",
    detail: {
      label: "Validation Steps",
      code: `1. Fetch public keys (cached):
   GET /discovery/v2.0/keys
   → Match token's "kid" to correct key

2. Verify RS256 signature
   → If tampered, signature fails → reject

3. Check claims:
   iss  === "https://login.microsoft.../v2.0"
   aud  === "api://your-api-app-id"  ← critical!
   exp  >  now()
   tid  === your-tenant-id

4. Authorize:
   scp   contains required scope?
   roles contains required role?`,
      note: "The aud (audience) check is your #1 defense — a token minted for App A cannot be used against App B.",
    },
  },
];

const jwtParts = [
  {
    name: "Header",
    color: "#6366f1",
    bg: "#eef2ff",
    content: {
      typ: "JWT",
      alg: "RS256",
      kid: "abc123  ← key ID for verification",
    },
    note: "Tells the verifier which algorithm and which public key to use.",
  },
  {
    name: "Payload",
    color: "#ec4899",
    bg: "#fdf2f8",
    content: {
      iss: "https://login.microsoftonline.com/{tid}/v2.0",
      aud: "api://your-api-id  ← must match your API",
      sub: "user-object-id",
      oid: "user-object-id",
      tid: "tenant-id",
      exp: "1712700000  ← unix expiry",
      scp: "User.Read",
      roles: '["Admin"]',
      name: "Mrinal",
    },
    note: "Claims about the user and the token. Not encrypted — only signed.",
  },
  {
    name: "Signature",
    color: "#10b981",
    bg: "#ecfdf5",
    content: null,
    note: "RS256(Base64(header) + '.' + Base64(payload), privateKey). Only Entra ID has the private key. You verify with the public key.",
  },
];

export default function App() {
  const [activeStep, setActiveStep] = useState(null);
  const [view, setView] = useState("flow"); // flow | jwt | validation

  return (
    <div style={{ fontFamily: "'Segoe UI', sans-serif", background: "#0f172a", minHeight: "100vh", color: "#e2e8f0", padding: "24px" }}>
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "32px" }}>
        <h1 style={{ fontSize: "26px", fontWeight: 700, color: "#f8fafc", margin: 0 }}>
          Microsoft Entra ID — OAuth 2.0 + JWT
        </h1>
        <p style={{ color: "#94a3b8", marginTop: "8px", fontSize: "14px" }}>
          Interactive visual guide to the authentication flow
        </p>
        {/* Tab switcher */}
        <div style={{ display: "flex", gap: "12px", justifyContent: "center", marginTop: "20px" }}>
          {[["flow", "🔄 Auth Flow"], ["jwt", "🧩 JWT Structure"], ["validation", "✅ Server Validation"]].map(([id, label]) => (
            <button
              key={id}
              onClick={() => { setView(id); setActiveStep(null); }}
              style={{
                padding: "8px 20px", borderRadius: "9999px", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: 600,
                background: view === id ? "#6366f1" : "#1e293b",
                color: view === id ? "white" : "#94a3b8",
                transition: "all 0.2s",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* AUTH FLOW VIEW */}
      {view === "flow" && (
        <div>
          <p style={{ textAlign: "center", color: "#64748b", fontSize: "13px", marginBottom: "24px" }}>
            Click any step to see the details
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxWidth: "860px", margin: "0 auto" }}>
            {steps.map((step, i) => (
              <div key={step.id}>
                <div
                  onClick={() => setActiveStep(activeStep === step.id ? null : step.id)}
                  style={{
                    background: activeStep === step.id ? "#1e293b" : "#111827",
                    border: `2px solid ${activeStep === step.id ? step.color : "#1e293b"}`,
                    borderRadius: "12px", padding: "16px 20px", cursor: "pointer",
                    display: "flex", alignItems: "center", gap: "16px",
                    transition: "all 0.2s",
                  }}
                >
                  {/* Step number + icon */}
                  <div style={{
                    width: "48px", height: "48px", borderRadius: "50%", flexShrink: 0,
                    background: step.color + "22", border: `2px solid ${step.color}`,
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px"
                  }}>
                    {step.icon}
                  </div>
                  {/* Title + description */}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: "15px", color: "#f1f5f9" }}>{step.title}</div>
                    <div style={{ color: "#94a3b8", fontSize: "13px", marginTop: "3px" }}>{step.description}</div>
                  </div>
                  {/* Arrow badges */}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                    <span style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "6px", padding: "3px 10px", fontSize: "12px", color: "#94a3b8" }}>{step.from}</span>
                    <span style={{ color: step.color, fontSize: "18px" }}>→</span>
                    <span style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "6px", padding: "3px 10px", fontSize: "12px", color: "#94a3b8" }}>{step.to}</span>
                  </div>
                  <span style={{ color: "#475569", fontSize: "18px", marginLeft: "8px" }}>
                    {activeStep === step.id ? "▲" : "▼"}
                  </span>
                </div>

                {/* Expanded detail */}
                {activeStep === step.id && (
                  <div style={{
                    background: "#0f172a", border: `2px solid ${step.color}44`,
                    borderTop: "none", borderRadius: "0 0 12px 12px", padding: "20px 24px",
                    marginTop: "-2px",
                  }}>
                    <div style={{ fontSize: "12px", fontWeight: 600, color: step.color, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "10px" }}>
                      {step.detail.label}
                    </div>
                    <pre style={{
                      background: "#1e293b", borderRadius: "8px", padding: "16px",
                      fontSize: "12px", color: "#a5f3fc", overflow: "auto",
                      margin: 0, lineHeight: "1.6", whiteSpace: "pre-wrap",
                    }}>
                      {step.detail.code}
                    </pre>
                    <div style={{
                      marginTop: "12px", background: step.color + "15", borderLeft: `3px solid ${step.color}`,
                      padding: "10px 14px", borderRadius: "0 8px 8px 0", fontSize: "13px", color: "#cbd5e1"
                    }}>
                      💡 {step.detail.note}
                    </div>
                  </div>
                )}

                {/* Connector line */}
                {i < steps.length - 1 && (
                  <div style={{ display: "flex", justifyContent: "center", padding: "2px 0" }}>
                    <div style={{ width: "2px", height: "16px", background: "linear-gradient(" + step.color + ", " + steps[i + 1].color + ")", opacity: 0.4 }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* JWT STRUCTURE VIEW */}
      {view === "jwt" && (
        <div style={{ maxWidth: "860px", margin: "0 auto" }}>
          {/* Visual JWT string */}
          <div style={{
            background: "#111827", borderRadius: "12px", padding: "20px", marginBottom: "28px",
            fontFamily: "monospace", fontSize: "13px", wordBreak: "break-all", lineHeight: "1.8"
          }}>
            <div style={{ color: "#64748b", fontSize: "11px", marginBottom: "8px", fontFamily: "sans-serif" }}>
              WHAT A JWT LOOKS LIKE:
            </div>
            <span style={{ color: "#818cf8" }}>eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiIsImtpZCI6ImFiYzEyMyJ9</span>
            <span style={{ color: "#e2e8f0" }}>.</span>
            <span style={{ color: "#f472b6" }}>eyJpc3MiOiJodHRwczovL2xvZ2luLm1pY3Jvc29mdG9ubGluZS5jb20vdGVuYW50LWlkL3YyLjAiLCJhdWQiOiJhcGk6Ly95b3VyLWFwaS1pZCIsInN1YiI6InVzZXItb2JqZWN0LWlkIn0</span>
            <span style={{ color: "#e2e8f0" }}>.</span>
            <span style={{ color: "#34d399" }}>SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c</span>
            <div style={{ marginTop: "12px", display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <span style={{ color: "#818cf8", fontSize: "11px" }}>■ Header (Base64url)</span>
              <span style={{ color: "#f472b6", fontSize: "11px" }}>■ Payload (Base64url)</span>
              <span style={{ color: "#34d399", fontSize: "11px" }}>■ Signature (RS256)</span>
            </div>
          </div>

          {/* Three parts */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {jwtParts.map((part) => (
              <div key={part.name} style={{
                background: "#111827", borderRadius: "12px", padding: "20px",
                border: `2px solid ${part.color}44`
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
                  <div style={{
                    padding: "5px 16px", borderRadius: "9999px", fontSize: "13px", fontWeight: 700,
                    background: part.color + "22", color: part.color, border: `1px solid ${part.color}44`
                  }}>{part.name}</div>
                  <div style={{ color: "#64748b", fontSize: "13px" }}>{part.note}</div>
                </div>
                {part.content ? (
                  <div style={{
                    background: "#1e293b", borderRadius: "8px", padding: "14px 16px",
                    fontFamily: "monospace", fontSize: "13px", lineHeight: "1.8"
                  }}>
                    <span style={{ color: "#475569" }}>{"{"}</span>
                    {Object.entries(part.content).map(([k, v]) => (
                      <div key={k} style={{ paddingLeft: "20px" }}>
                        <span style={{ color: "#7dd3fc" }}>"{k}"</span>
                        <span style={{ color: "#e2e8f0" }}>: </span>
                        <span style={{ color: "#86efac" }}>"{v}"</span>
                        <span style={{ color: "#475569" }}>,</span>
                      </div>
                    ))}
                    <span style={{ color: "#475569" }}>{"}"}</span>
                  </div>
                ) : (
                  <div style={{
                    background: "#1e293b", borderRadius: "8px", padding: "14px 16px",
                    fontFamily: "monospace", fontSize: "13px", color: "#34d399"
                  }}>
                    RSASHA256(<br />
                    &nbsp;&nbsp;<span style={{ color: "#818cf8" }}>Base64Url(header)</span> + "." +<br />
                    &nbsp;&nbsp;<span style={{ color: "#f472b6" }}>Base64Url(payload)</span>,<br />
                    &nbsp;&nbsp;<span style={{ color: "#fbbf24" }}>entraId_private_key</span>  ← <span style={{ color: "#64748b" }}>never leaves Microsoft</span><br />
                    )
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Key insight */}
          <div style={{
            marginTop: "20px", background: "#0f172a", border: "2px solid #f59e0b44",
            borderRadius: "12px", padding: "16px 20px", fontSize: "13px"
          }}>
            <span style={{ color: "#fbbf24", fontWeight: 700 }}>🔑 Key insight: </span>
            <span style={{ color: "#94a3b8" }}>
              The payload is <strong style={{ color: "#f1f5f9" }}>NOT encrypted</strong> — anyone can decode it. But it IS
              <strong style={{ color: "#f1f5f9" }}> cryptographically signed</strong>. Tampering with even one byte
              invalidates the signature. Your API only needs the <strong style={{ color: "#34d399" }}>public key</strong> to verify — the private key never leaves Entra ID.
            </span>
          </div>
        </div>
      )}

      {/* SERVER VALIDATION VIEW */}
      {view === "validation" && (
        <div style={{ maxWidth: "860px", margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            {[
              {
                step: "Step 1",
                icon: "🔑",
                title: "Fetch Public Keys",
                color: "#6366f1",
                code: `GET https://login.microsoftonline.com
  /{tenant-id}/discovery/v2.0/keys

Returns JWKS (JSON Web Key Set):
{
  "keys": [{
    "kid": "abc123",
    "kty": "RSA",
    "n": "...",   ← modulus
    "e": "AQAB"  ← exponent
  }]
}

→ Cache these keys!
→ Match token's "kid" to find
  the correct public key`,
                warning: null,
                tip: "Keys rotate periodically. Cache with a TTL and re-fetch if kid not found.",
              },
              {
                step: "Step 2",
                icon: "🛡️",
                title: "Verify Signature",
                color: "#8b5cf6",
                code: `RS256 verification:
  recompute_sig = SHA256(
    header + "." + payload
  )

  verify(
    recompute_sig,
    token_signature,
    public_key         ← from JWKS
  )

  ✔ match   → token untampered
  ✘ no match → REJECT immediately`,
                warning: "If this fails, stop here. Don't check claims. Don't return a helpful error — just 401.",
                tip: null,
              },
              {
                step: "Step 3",
                icon: "📋",
                title: "Validate Claims",
                color: "#ec4899",
                code: `iss === expected_issuer?
  "https://login.microsoft.../v2.0"

aud === your_api_app_id?
  "api://your-api-id"   ← CRITICAL

exp > Date.now() / 1000?
  → token not expired

nbf <= Date.now() / 1000?
  → token already active

tid === your_tenant_id?
  → especially for multi-tenant`,
                warning: "aud mismatch is an attack vector. Always check it — even if signature is valid.",
                tip: null,
              },
              {
                step: "Step 4",
                icon: "🔒",
                title: "Authorize (RBAC)",
                color: "#10b981",
                code: `// Delegated permissions (user context)
if (!decoded.scp.includes("User.Read")) {
  return 403 Forbidden
}

// App roles
if (!decoded.roles.includes("Admin")) {
  return 403 Forbidden
}

// Tenant check (multi-tenant apps)
if (decoded.tid !== ALLOWED_TENANT) {
  return 403 Forbidden
}

// ✔ All checks passed — allow request`,
                warning: null,
                tip: "Authentication ≠ Authorization. A valid token only proves who they are, not what they can do.",
              },
            ].map((item) => (
              <div key={item.step} style={{
                background: "#111827", borderRadius: "12px", padding: "20px",
                border: `2px solid ${item.color}33`
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                  <span style={{ fontSize: "24px" }}>{item.icon}</span>
                  <div>
                    <div style={{ fontSize: "11px", color: item.color, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>{item.step}</div>
                    <div style={{ fontSize: "15px", fontWeight: 700, color: "#f1f5f9" }}>{item.title}</div>
                  </div>
                </div>
                <pre style={{
                  background: "#1e293b", borderRadius: "8px", padding: "14px",
                  fontSize: "11.5px", color: "#a5f3fc", overflow: "auto",
                  margin: 0, lineHeight: "1.7", whiteSpace: "pre-wrap",
                }}>
                  {item.code}
                </pre>
                {item.warning && (
                  <div style={{
                    marginTop: "10px", background: "#7f1d1d33", borderLeft: "3px solid #ef4444",
                    padding: "8px 12px", borderRadius: "0 6px 6px 0", fontSize: "12px", color: "#fca5a5"
                  }}>
                    ⚠️ {item.warning}
                  </div>
                )}
                {item.tip && (
                  <div style={{
                    marginTop: "10px", background: item.color + "15", borderLeft: `3px solid ${item.color}`,
                    padding: "8px 12px", borderRadius: "0 6px 6px 0", fontSize: "12px", color: "#cbd5e1"
                  }}>
                    💡 {item.tip}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Token flow summary */}
          <div style={{
            marginTop: "20px", background: "#111827", borderRadius: "12px", padding: "20px",
            border: "2px solid #33415533"
          }}>
            <div style={{ fontWeight: 700, color: "#f1f5f9", marginBottom: "14px", fontSize: "15px" }}>
              🗺️ Which token is used where?
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
              {[
                { token: "access_token", use: "Call APIs (Bearer header)", audience: "Your API / MS Graph", ttl: "~1 hour", color: "#6366f1" },
                { token: "id_token", use: "Know who the user is (UI only)", audience: "Your App (client_id)", ttl: "~1 hour", color: "#ec4899" },
                { token: "refresh_token", use: "Get new access tokens silently", audience: "Token endpoint", ttl: "Up to 90 days", color: "#10b981" },
              ].map((t) => (
                <div key={t.token} style={{
                  background: "#1e293b", borderRadius: "10px", padding: "14px",
                  border: `1px solid ${t.color}33`
                }}>
                  <div style={{ fontFamily: "monospace", fontSize: "12px", color: t.color, fontWeight: 700, marginBottom: "8px" }}>{t.token}</div>
                  <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.6" }}>
                    <div><span style={{ color: "#64748b" }}>Use: </span>{t.use}</div>
                    <div><span style={{ color: "#64748b" }}>Audience: </span>{t.audience}</div>
                    <div><span style={{ color: "#64748b" }}>TTL: </span>{t.ttl}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div style={{ textAlign: "center", marginTop: "36px", color: "#334155", fontSize: "12px" }}>
        Microsoft Entra ID (Azure AD) — OAuth 2.0 Authorization Code Flow + PKCE
      </div>
    </div>
  );
}
