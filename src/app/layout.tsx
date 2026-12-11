import type { Metadata, Viewport } from 'next';

import { RouteProgress } from '@/components/layout/route-progress';
import { ThemeScript } from '@/components/layout/theme-script';
import { siteConfig } from '@/content/generated/site';
import { websiteJsonLd } from '@/lib/seo';
import { absoluteUrl } from '@/content/url';

import '@fontsource-variable/sora';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource/maple-mono/400.css';
import '@fontsource/maple-mono/700.css';
import '../styles/global.css';

function metadataBaseUrl(): URL {
    try {
        return new URL(absoluteUrl('/'));
    } catch {
        return new URL('https://hypothesis.example.com');
    }
}

export const metadata: Metadata = {
    metadataBase: metadataBaseUrl(),
    title: {
        default: `${siteConfig.title} · ${siteConfig.tagline ?? siteConfig.description}`,
        template: `%s`,
    },
    description: siteConfig.description,
    applicationName: siteConfig.title,
    authors: [{ name: siteConfig.author.name }],
    creator: siteConfig.author.name,
    publisher: siteConfig.author.name,
    alternates: {
        canonical: '/',
        types: { 'application/rss+xml': '/feed.xml' },
    },
    icons: {
        icon: [
            { url: '/favicon.ico', sizes: 'any' },
            { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        shortcut: '/favicon.ico',
        apple: [
            {
                url: '/icons/apple-touch-icon.png',
                sizes: '180x180',
                type: 'image/png',
            },
        ],
    },
    openGraph: {
        type: 'website',
        siteName: siteConfig.title,
        title: siteConfig.title,
        description: siteConfig.description,
        locale: siteConfig.locale.replace('-', '_'),
        images: [
            {
                url: '/images/og-default.png',
                width: 1200,
                height: 630,
                alt: siteConfig.title,
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: siteConfig.title,
        description: siteConfig.description,
    },
    robots: { index: true, follow: true },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    colorScheme: 'light dark',
    themeColor: [
        { media: '(prefers-color-scheme: light)', color: '#ffffff' },
        { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
    ],
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang={siteConfig.locale} suppressHydrationWarning>
            <head>
                <ThemeScript />
            </head>
            <body className="min-h-dvh antialiased">
                <RouteProgress />
                <a
                    href="#main"
                    className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:shadow-card-md"
                >
                    跳到正文
                </a>
                {children}
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: JSON.stringify(websiteJsonLd()),
                    }}
                />
            </body>
        </html>
    );
}
