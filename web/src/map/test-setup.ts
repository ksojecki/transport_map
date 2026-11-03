import '@testing-library/jest-dom/vitest';

// jsdom hides closed popover panels, which hides their content from role queries.
// Keep them visible; tests open a panel by dispatching the native toggle event.
const popoverStyle = document.createElement('style');
popoverStyle.textContent = '[popover] { display: block !important; }';
document.head.append(popoverStyle);
