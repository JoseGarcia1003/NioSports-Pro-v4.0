// Last summary of the signed-in member, kept in memory only, so returning to
// Hoy paints at once while a new one is requested. Never shown to another user.
let last = null;
export const keptDashboard = uid => (uid && last?.uid === uid ? last.data : null);
export const keepDashboard = (uid, data) => { last = uid ? { uid, data } : null; };
