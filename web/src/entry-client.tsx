import './i18n/i18n';
import { startClient as startClientApp } from '@ksojecki/platform-web-platform';
import { AppRoutes } from './routes';

export function startClient() {
  startClientApp(AppRoutes);
}
