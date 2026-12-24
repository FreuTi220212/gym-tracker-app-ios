/** Browser version, only for checking the app on the laptop. */
export const readCode = () => localStorage.getItem('gym-sync-code') ?? undefined;
export const writeCode = (code: string) => localStorage.setItem('gym-sync-code', code);
export const removeCode = async () => localStorage.removeItem('gym-sync-code');
