import type { CSSProperties, ReactElement } from 'react';

/**
 * A single code block with the same chrome the build-time Shiki pipeline emits
 * for articles (traffic lights, language label, copy button), for the few
 * blocks that are not written in MDX.
 *
 * The article pipeline highlights MDX fences at build time; pulling Shiki into
 * a page component would ship the whole highlighter to the Worker. JSON is
 * therefore tokenised here with the same palette the article blocks use, and
 * rendered as React elements — no HTML injection.
 */

type TokenKind = 'key' | 'string' | 'number' | 'literal' | 'punct' | 'plain';

type Token = { text: string; kind: TokenKind };

/** github-light / github-dark, matching the Shiki themes used for articles. */
const PALETTE: Record<TokenKind, { light: string; dark: string }> = {
    key: { light: '#005CC5', dark: '#79B8FF' },
    string: { light: '#032F62', dark: '#9ECBFF' },
    number: { light: '#005CC5', dark: '#79B8FF' },
    literal: { light: '#005CC5', dark: '#79B8FF' },
    punct: { light: '#24292E', dark: '#E1E4E8' },
    plain: { light: '#24292E', dark: '#E1E4E8' },
};

const JSON_TOKEN =
    /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])|(\s+)/g;

export function tokenizeJson(code: string): Token[] {
    const tokens: Token[] = [];
    let last = 0;
    let match: RegExpExecArray | null;

    JSON_TOKEN.lastIndex = 0;
    while ((match = JSON_TOKEN.exec(code)) !== null) {
        if (match.index > last)
            tokens.push({ text: code.slice(last, match.index), kind: 'plain' });

        const [, string, colon, number, literal, punct, whitespace] = match;
        if (string !== undefined) {
            tokens.push({
                text: string,
                kind: colon === undefined ? 'string' : 'key',
            });
            if (colon !== undefined)
                tokens.push({ text: colon, kind: 'punct' });
        } else if (number !== undefined) {
            tokens.push({ text: number, kind: 'number' });
        } else if (literal !== undefined) {
            tokens.push({ text: literal, kind: 'literal' });
        } else if (punct !== undefined) {
            tokens.push({ text: punct, kind: 'punct' });
        } else if (whitespace !== undefined) {
            tokens.push({ text: whitespace, kind: 'plain' });
        }

        last = match.index + match[0].length;
    }
    if (last < code.length)
        tokens.push({ text: code.slice(last), kind: 'plain' });

    return tokens;
}

export type CodeBlockProps = {
    code: string;
    /** Shown in the header; `json` is the only language with colours for now. */
    language?: string;
};

export function CodeBlock({
    code,
    language = 'json',
}: CodeBlockProps): ReactElement {
    const tokens: Token[] =
        language === 'json'
            ? tokenizeJson(code)
            : [{ text: code, kind: 'plain' }];

    return (
        <figure className="code-block" data-language={language}>
            <div className="code-block__header">
                <span className="code-block__meta">
                    <span className="code-block__dots" aria-hidden="true">
                        <span className="code-block__dot code-block__dot--red" />
                        <span className="code-block__dot code-block__dot--yellow" />
                        <span className="code-block__dot code-block__dot--green" />
                    </span>
                    <span className="code-block__lang">{language}</span>
                </span>
                <button
                    type="button"
                    className="code-block__copy"
                    data-copy-code=""
                    aria-label="复制代码"
                >
                    复制
                </button>
            </div>
            <pre
                className="shiki shiki-themes github-light github-dark"
                tabIndex={0}
                style={
                    {
                        '--shiki-light-bg': '#ffffff',
                        '--shiki-dark-bg': '#24292e',
                    } as CSSProperties
                }
            >
                <code className={`language-${language}`}>
                    <span className="line">
                        {tokens.map((token, index) => (
                            <span
                                key={index}
                                style={
                                    {
                                        '--shiki-light':
                                            PALETTE[token.kind].light,
                                        '--shiki-dark':
                                            PALETTE[token.kind].dark,
                                    } as CSSProperties
                                }
                            >
                                {token.text}
                            </span>
                        ))}
                    </span>
                </code>
            </pre>
        </figure>
    );
}
