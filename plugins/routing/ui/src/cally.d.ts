import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type CallyElement<T = object> = React.DetailedHTMLProps<
  React.HTMLAttributes<HTMLElement>,
  HTMLElement
> &
  T;

interface CalendarDateElement extends HTMLElement {
  value: string;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'calendar-date': CallyElement<{
        class?: string;
        locale?: string;
        min?: string;
        max?: string;
        onchange?: (event: Event & { target: CalendarDateElement }) => void;
        value?: string;
      }>;
      'calendar-month': CallyElement;
    }
  }
}
