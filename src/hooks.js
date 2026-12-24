// /en/… addresses show the same pages as their Spanish counterpart.
import { appPath } from '$lib/i18n/locale.js';
export const reroute = ({ url }) => appPath(url.pathname);
