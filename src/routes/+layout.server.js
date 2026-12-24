// Must not read url/params: it runs once per visit, not on every navigation.
export const load = ({ locals }) => ({ i18n: locals.i18n });
