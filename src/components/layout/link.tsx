import NextLink from 'next/link';
import type { ComponentProps } from 'react';

/** Keep client-side navigation without requesting routes before activation. */
export default function Link({
    prefetch = false,
    ...props
}: ComponentProps<typeof NextLink>) {
    return <NextLink {...props} prefetch={prefetch} />;
}
