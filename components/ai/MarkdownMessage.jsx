"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * Pure React Markdown renderer using explicit JSX nodes (immune to raw HTML injection).
 * Supports fenced code blocks (with copy button), headings, bullet/numbered lists,
 * bold, italic, inline code, and safe https/http links.
 */
function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard error */
    }
  };
  return (
    <div className="my-2 overflow-hidden rounded-xl border border-line bg-deep/90">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5 text-[11px] text-mist">
        <span className="font-mono uppercase tracking-wider">{lang || "code"}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-frost scrollbar-thin">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text, keyPrefix) {
  const tokens = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith("`")) {
      tokens.push(
        <code key={`${keyPrefix}-c-${idx++}`} className="rounded bg-deep/80 px-1.5 py-0.5 font-mono text-[12px] text-aqua">
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith("**")) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-frost">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith("*")) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith("[")) {
      tokens.push(
        <a
          key={`${keyPrefix}-a-${idx++}`}
          href={match[3]}
          target="_blank" rel="noopener noreferrer"
          className="text-aqua underline decoration-aqua/40 underline-offset-2 hover:text-frost"
        >
          {match[2]}
        </a>
      );
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function MarkdownMessage({ content }) {
  const text = String(content || "");
  const parts = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let last = 0;
  let m;
  let blockKey = 0;

  while ((m = fenceRegex.exec(text)) !== null) {
    if (m.index > last) {
      parts.push({ type: "text", value: text.slice(last, m.index) });
    }
    parts.push({ type: "code", lang: m[1], value: m[2].replace(/\n$/, "") });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parts.push({ type: "text", value: text.slice(last) });
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-frost/95">
      {parts.map((part) => {
        if (part.type === "code") {
          return <CodeBlock key={`blk-${blockKey++}`} lang={part.lang} code={part.value} />;
        }
        const lines = part.value.split("\n");
        const elements = [];
        let listItems = [];
        let listOrdered = false;

        const flushList = () => {
          if (!listItems.length) return;
          const Tag = listOrdered ? "ol" : "ul";
          elements.push(
            <Tag
              key={`lst-${blockKey++}`}
              className={listOrdered ? "ml-5 list-decimal space-y-1 text-frost/90" : "ml-5 list-disc space-y-1 text-frost/90"}
            >
              {listItems.map((li, i) => (
                <li key={i}>{renderInline(li, `li-${blockKey}-${i}`)}</li>
              ))}
            </Tag>
          );
          listItems = [];
        };

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const trimmed = line.trim();
          if (!trimmed) {
            flushList();
            continue;
          }
          const ulMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
          const olMatch = /^\d+\.\s+(.*)$/.exec(trimmed);
          const hMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);

          if (ulMatch) {
            if (listItems.length && listOrdered) flushList();
            listOrdered = false;
            listItems.push(ulMatch[1]);
          } else if (olMatch) {
            if (listItems.length && !listOrdered) flushList();
            listOrdered = true;
            listItems.push(olMatch[1]);
          } else if (hMatch) {
            flushList();
            elements.push(
              <p key={`h-${blockKey++}`} className="pt-1 font-display text-sm font-semibold text-aqua">
                {renderInline(hMatch[2], `h-${blockKey}`)}
              </p>
            );
          } else {
            flushList();
            elements.push(
              <p key={`p-${blockKey++}`} className="whitespace-pre-wrap break-words">
                {renderInline(line, `p-${blockKey}`)}
              </p>
            );
          }
        }
        flushList();
        return <div key={`sec-${blockKey++}`} className="space-y-1.5">{elements}</div>;
      })}
    </div>
  );
}
