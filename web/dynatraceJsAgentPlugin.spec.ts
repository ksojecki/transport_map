import { describe, expect, it } from 'vitest';
import type { IndexHtmlTransformHook } from 'vite';
import { dynatraceJsAgentPlugin } from './dynatraceJsAgentPlugin';

function tags(src: string | undefined) {
  const hook = dynatraceJsAgentPlugin(src).transformIndexHtml as IndexHtmlTransformHook;
  return hook.call({} as ThisParameterType<IndexHtmlTransformHook>, '', {
    path: '/',
    filename: 'index.html',
  });
}

describe('dynatraceJsAgentPlugin', () => {
  it('injects nothing without an agent URL', () => {
    expect(tags(undefined)).toEqual([]);
    expect(tags('')).toEqual([]);
  });

  it('injects the agent script from the Dynatrace CDN', () => {
    expect(tags('https://js-cdn.dynatrace.com/jstag/example/ruxitagent.js')).toEqual([
      {
        tag: 'script',
        attrs: {
          type: 'text/javascript',
          src: 'https://js-cdn.dynatrace.com/jstag/example/ruxitagent.js',
          crossorigin: 'anonymous',
        },
        injectTo: 'head',
      },
    ]);
  });

  it('rejects other hosts and plain HTTP', () => {
    expect(() => tags('https://cdn.example.com/agent.js')).toThrow('Dynatrace CDN');
    expect(() => tags('http://js-cdn.dynatrace.com/agent.js')).toThrow('Dynatrace CDN');
  });
});
