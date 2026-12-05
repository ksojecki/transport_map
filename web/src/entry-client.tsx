import './i18n/i18n';
import { startClient as startClientApp } from './entry/startClient';
import { AppRoutes } from './routes';

export function startClient() {
  startClientApp(AppRoutes);
}
