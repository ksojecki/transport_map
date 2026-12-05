import type { Plugin } from 'vite';

const AGENT_HOSTS = new Set(['js-cdn.dynatrace.com', 'js-cdn.dynatracelabs.com']);

/** Injects the Dynatrace browser agent tag when `src` is set; without it the page has no agent. */
export function dynatraceJsAgentPlugin(src: string | undefined): Plugin {
  return {
    name: 'dynatrace-jsagent',
    transformIndexHtml() {
      if (!src) {
        return [];
      }
      const url = new URL(src);
      if (url.protocol !== 'https:' || !AGENT_HOSTS.has(url.hostname)) {
        throw new Error('VITE_DYNATRACE_JSAGENT_URL must be an HTTPS URL on the Dynatrace CDN');
      }
      return [
        {
          tag: 'script',
          attrs: { type: 'text/javascript', src, crossorigin: 'anonymous' },
          injectTo: 'head',
        },
      ];
    },
  };
}
