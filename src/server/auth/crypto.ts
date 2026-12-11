/**
 * Web Crypto helpers (no Node built-ins: these run in the Workers runtime).
 *
 * `crypto.subtle` is asynchronous in Workers, so every helper that signs or
 * hashes returns a Promise. Randomness uses `crypto.getRandomValues`, which is
 * available synchronously in both Workers and Node 22+.
 */

const encoder = new TextEncoder();

/** Lowercase hex encoding of a byte buffer. */
export function toHex(buffer: ArrayBuffer | ArrayBufferView): string {
    const bytes =
        buffer instanceof ArrayBuffer
            ? new Uint8Array(buffer)
            : new Uint8Array(
                  buffer.buffer,
                  buffer.byteOffset,
                  buffer.byteLength,
              );
    let output = '';
    for (const byte of bytes) {
        output += byte.toString(16).padStart(2, '0');
    }
    return output;
}

/** `length` cryptographically random bytes, hex encoded (default 32 bytes). */
export function randomHex(length = 32): string {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return toHex(bytes);
}

export async function sha256Hex(value: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
    return toHex(digest);
}

/** HMAC-SHA256 of `message` under `secret`, hex encoded. */
export async function hmacSha256Hex(
    secret: string,
    message: string,
): Promise<string> {
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const signature = await crypto.subtle.sign(
        'HMAC',
        key,
        encoder.encode(message),
    );
    return toHex(signature);
}

/**
 * Length-constant string comparison.
 *
 * Comparing equal-length hex digests byte by byte avoids leaking where the
 * first differing character is (the only unavoidable leak is the length, which
 * is fixed for our tokens).
 */
export function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let difference = 0;
    for (let index = 0; index < a.length; index += 1) {
        difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
    }
    return difference === 0;
}

/** URL-safe base64 without padding (used for the OAuth state cookie payload). */
export function base64UrlEncode(value: string): string {
    let binary = '';
    for (const byte of encoder.encode(value)) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary)
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '');
}

export function base64UrlDecode(value: string): string | null {
    try {
        const normalised = value.replaceAll('-', '+').replaceAll('_', '/');
        const padded =
            normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (character) =>
            character.charCodeAt(0),
        );
        return new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
}
