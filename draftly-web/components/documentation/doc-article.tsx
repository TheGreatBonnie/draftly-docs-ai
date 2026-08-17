"use client";

import type { DocDetail } from "./doc-detail-data";

export function DocArticle({ doc }: { doc: DocDetail }) {
  return (
    <div className="flex-1 overflow-y-auto bg-white px-12 py-10 dark:bg-slate-900">
      <article className="mx-auto max-w-4xl">
        {/* Header */}
        <header className="mb-10 border-b border-slate-200 pb-6 dark:border-slate-800">
          <div className="mb-4 flex items-center gap-3">
            <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              {doc.version}
            </span>
            <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-medium text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              {doc.category}
            </span>
          </div>
          <h1 className="mb-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {doc.title}
          </h1>
          <p className="text-sm text-slate-500">{doc.description}</p>
        </header>

        {/* Body — simulated markdown content */}
        <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <section>
            <h2 className="mb-3 mt-8 text-lg font-semibold text-slate-900 dark:text-slate-100">
              Overview
            </h2>
            <p className="mb-4">
              The Draftly API supports two primary authentication methods:{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                Bearer Token
              </code>{" "}
              (API Keys) for server-to-server integration, and{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                OAuth 2.0
              </code>{" "}
              for delegating user access. All requests must be made over HTTPS.
            </p>

            {/* Info callout */}
            <div className="mb-6 rounded-r border-l-4 border-l-sky-500 bg-sky-50 p-4 dark:bg-sky-950/30">
              <div className="flex items-start gap-3">
                <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-sky-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
                </svg>
                <div>
                  <h4 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Security Update Notice
                  </h4>
                  <p className="m-0 text-sm text-slate-600 dark:text-slate-400">
                    As of v2.1, support for Basic Auth has been fully deprecated.
                    Ensure all legacy systems are migrated to API Keys before the
                    end of the quarter.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-3 mt-8 text-lg font-semibold text-slate-900 dark:text-slate-100">
              OAuth 2.0 Flow
            </h2>
            <p className="mb-4">
              When integrating Draftly into a third-party application, use the
              authorization code grant type. This flow is optimized for security by
              ensuring that sensitive credentials like the{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                client_secret
              </code>{" "}
              are never exposed to the client-side environment.
            </p>

            <h3 className="mb-2 mt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
              1. Requesting Authorization
            </h3>
            <p className="mb-3">
              Redirect the user to our authorization endpoint to initiate the flow:
            </p>
            <CodeBlock
              filename=""
              code={`GET https://api.draftly.dev/v2/oauth/authorize
  ?client_id=YOUR_CLIENT_ID
  &redirect_uri=https://your-app.com/callback
  &response_type=code
  &scope=read:workflows write:documents`}
            />

            <h3 className="mb-2 mt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
              2. Handling the Callback
            </h3>
            <p className="mb-3">
              Once the user approves, they will be redirected back to your{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                redirect_uri
              </code>{" "}
              with a temporary{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                code
              </code>
              . Exchange this code immediately for an access token.
            </p>
            <CodeBlock
              filename="token_exchange.ts"
              code={`async function exchangeCodeForToken(code: string) {
  const response = await fetch('https://api.draftly.dev/v2/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: process.env.DRAFTLY_CLIENT_ID,
      client_secret: process.env.DRAFTLY_CLIENT_SECRET,
      code,
      redirect_uri: 'https://your-app.com/callback'
    })
  });

  if (!response.ok) throw new Error('Token exchange failed');
  return response.json();
}`}
            />

            <h3 className="mb-2 mt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
              3. Refreshing Tokens
            </h3>
            <p className="mb-3">
              Access tokens are short-lived for security. Use the{" "}
              <code className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">
                refresh_token
              </code>{" "}
              provided in the initial exchange to obtain a new access token.
            </p>
            <CodeBlock
              filename="refresh_token.ts"
              code={`async function refreshAccessToken(refreshToken: string) {
  const response = await fetch('https://api.draftly.dev/v2/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'refresh_token',
      client_id: process.env.DRAFTLY_CLIENT_ID,
      client_secret: process.env.DRAFTLY_CLIENT_SECRET,
      refresh_token: refreshToken
    })
  });

  return response.json();
}`}
            />
          </section>
        </div>
      </article>
    </div>
  );
}

function CodeBlock({ filename, code }: { filename: string; code: string }) {
  return (
    <div className="mb-6 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      {filename && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/50">
          <span className="font-mono text-[11px] font-medium text-slate-500">
            {filename}
          </span>
          <button className="flex items-center gap-1 text-slate-400 transition-colors hover:text-blue-500">
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0 0 13.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 0 1-.75.75H9.75a.75.75 0 0 1-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 0 1-2.25 2.25H6.75A2.25 2.25 0 0 1 4.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 0 1 1.927-.184" />
            </svg>
            <span className="font-mono text-[10px]">Copy</span>
          </button>
        </div>
      )}
      <div className="overflow-x-auto bg-slate-50 p-4 dark:bg-slate-900">
        <pre className="border-0 bg-transparent p-0 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
