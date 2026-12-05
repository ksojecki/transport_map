# Observability

The app reports to Dynatrace on two paths: the server exports traces, metrics and logs over OTLP, and the browser loads the Dynatrace JS agent after the visitor agrees to usage statistics. Both stay off until they are configured, so a fork or a local checkout sends nothing anywhere.

No Dynatrace environment host, environment ID or token belongs in this repository. Tests and examples use `example.live.dynatrace.com`.

## Server: traces, metrics and logs

`server/src/platform/registerTelemetry.ts` is loaded with `node --import` before the app, so the OpenTelemetry HTTP instrumentation attaches before anything loads `http`. With `OTEL_ENABLED=true` it starts the Node SDK and sends to `${DT_OTLP_ENDPOINT}/v1/traces` and `/v1/metrics`. The pino logger adds an OTLP transport for `/v1/logs` and puts the trace and span IDs in every log record, so logs join their request traces.

| Variable            | Meaning                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `OTEL_ENABLED`      | `true` turns export on. Anything else leaves it off.                                                                                    |
| `DT_OTLP_ENDPOINT`  | `https://<environment>/api/v2/otlp`. If you copy the address from the Dynatrace web UI, remove `.apps` from the host.                   |
| `DT_PLATFORM_TOKEN` | Platform token with `openpipeline:traces:ingest`, `openpipeline:metrics:ingest` and `openpipeline:logs:ingest`. Sent as a Bearer token. |
| `DT_API_TOKEN`      | Alternative to the platform token; set exactly one of the two.                                                                          |

Every span, metric and log carries `service.name` `transport-heat-map` and `service.version` from `server/package.json`. Before export, spans lose their URL, headers, client address and events; only the HTTP method and status code stay as attributes. Request metrics keep the same two attributes.

For local testing, put the variables in the ignored `.env.local` at the repository root. Never commit a token.

## Browser: the Dynatrace JS agent

`VITE_DYNATRACE_JSAGENT_URL` is read at build time. When set, `web/dynatraceJsAgentPlugin.ts` adds the agent script to the HTML head; the URL must use HTTPS on `js-cdn.dynatrace.com` or `js-cdn.dynatracelabs.com`. Without it the page has no agent tag.

The agent runs in opt-in mode and records nothing until the app calls `dtrum.enable()`. `web/src/consent/useConsent.ts` does that when the visitor accepts usage statistics in the consent banner or the privacy settings, and calls `dtrum.disable()` when they withdraw. The choice is stored under `transport-heat-map-consent` as `{ v: 1, rum: boolean, at: <ISO date> }`.

The production Content Security Policy blocks the agent unless its origins are allowed. `server/src/platform/contentSecurityPolicy.ts` reads them at runtime:

| Variable               | Added to      | Example                        |
| ---------------------- | ------------- | ------------------------------ |
| `DT_RUM_SCRIPT_ORIGIN` | `script-src`  | `https://js-cdn.dynatrace.com` |
| `DT_RUM_BEACON_ORIGIN` | `connect-src` | `https://*.bf.dynatrace.com`   |

Each must be one HTTPS origin, optionally with a `*.` wildcard host; anything else stops the server at startup. Without them the policy allows only `'self'`.

## What the browser stores

| Data                                                   | Key                                                                | Purpose                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------- |
| Theme                                                  | `transport-heat-map-theme`                                         | Necessary: the visitor's light or dark choice |
| Language                                               | `transport-heat-map-language`                                      | Necessary: the visitor's language choice      |
| Consent                                                | `transport-heat-map-consent`                                       | Necessary: the consent choice itself          |
| Saved addresses                                        | `gdansk-transit-addresses` (`web/src/map/hooks/addressHistory.ts`) | Necessary: addresses the visitor picked       |
| Dynatrace cookies (`rxVisitor`, `dtCookie` and others) | set by the agent                                                   | Only after consent: usage statistics          |

Keep the privacy policy (`web/src/i18n/privacy/`, `web/src/pages/PrivacyPolicyPage.tsx`) in step with this table.

## Production settings

The [Deploy to Cloud Run](../.github/workflows/deploy-cloud-run.yml) workflow sets `OTEL_ENABLED=true` and passes these repository variables to the service:

- `DT_OTLP_ENDPOINT`; the deploy fails when it is empty.
- `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`; the deploy fails when `DT_JSAGENT_URL_TRANSPORT_HEAT_MAP` is set and either is empty.

`DT_PLATFORM_TOKEN` comes from the Google Secret Manager secret `dt-platform-token`; GitHub never holds it. The [Release](../.github/workflows/release.yml) workflow passes the repository variable `DT_JSAGENT_URL_TRANSPORT_HEAT_MAP` to the image build as `VITE_DYNATRACE_JSAGENT_URL`. The agent URL is public anyway, since every visitor's browser downloads it.
