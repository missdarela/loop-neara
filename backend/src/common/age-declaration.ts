/**
 * Versioned identifier of the 18+ self-declaration wording, stored on
 * the user next to the server-stamped confirmation time so we can prove
 * which wording was accepted. Bump when the declaration text changes.
 * Shared by auth registration and the users module (re-confirmation).
 */
export const AGE_DECLARATION_VERSION = '18-plus-v1';
