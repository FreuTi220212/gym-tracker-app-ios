import * as SecureStore from 'expo-secure-store';

/** The sync code, in the iPhone's keychain. */
export const readCode = () => SecureStore.getItem('gym-sync-code') ?? undefined;
export const writeCode = (code: string) => SecureStore.setItem('gym-sync-code', code);
export const removeCode = () => SecureStore.deleteItemAsync('gym-sync-code');
