'use client';

import { useMemo } from 'react';

interface SolidityCodeBlockProps {
  code: string;
  language?: 'solidity' | 'json';
}

interface Token {
  type: 'comment' | 'string' | 'keyword' | 'type' | 'number' | 'key' | 'plain';
  text: string;
}

const SOL_KEYWORDS = new Set([
  'pragma',
  'solidity',
  'interface',
  'contract',
  'enum',
  'struct',
  'event',
  'modifier',
  'constructor',
  'function',
  'returns',
  'return',
  'require',
  'emit',
  'if',
  'else',
  'for',
  'public',
  'external',
  'internal',
  'private',
  'view',
  'pure',
  'payable',
  'immutable',
  'constant',
  'indexed',
  'memory',
  'storage',
  'calldata',
  'mapping',
]);

const SOL_TYPES = new Set([
  'address',
  'uint256',
  'uint64',
  'uint16',
  'uint8',
  'bool',
  'bytes',
  'string',
  'State',
  'IERC20',
]);

function tokenizeSolidityLine(line: string): Token[] {
  const trimmed = line.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('*/')) {
    return [{ type: 'comment', text: line }];
  }

  // Handle inline // comment
  let codePart = line;
  let commentPart = '';
  const commentIdx = line.indexOf('//');
  if (commentIdx >= 0) {
    codePart = line.slice(0, commentIdx);
    commentPart = line.slice(commentIdx);
  }

  const tokens: Token[] = [];
  const regex = /("[^"]*"|\b0x[0-9a-fA-F]+\b|\b\d+\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(codePart)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', text: codePart.slice(lastIndex, match.index) });
    }
    const word = match[0];
    if (word.startsWith('"')) {
      tokens.push({ type: 'string', text: word });
    } else if (/^(0x[0-9a-fA-F]+|\d+)$/.test(word)) {
      tokens.push({ type: 'number', text: word });
    } else if (SOL_KEYWORDS.has(word)) {
      tokens.push({ type: 'keyword', text: word });
    } else if (SOL_TYPES.has(word)) {
      tokens.push({ type: 'type', text: word });
    } else {
      tokens.push({ type: 'plain', text: word });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < codePart.length) {
    tokens.push({ type: 'plain', text: codePart.slice(lastIndex) });
  }
  if (commentPart) {
    tokens.push({ type: 'comment', text: commentPart });
  }
  return tokens;
}

function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  const regex = /("[^"]*")(\s*:)?|\b(true|false|null)\b|\b-?\d+(\.\d+)?\b/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', text: line.slice(lastIndex, match.index) });
    }
    if (match[1] && match[2]) {
      tokens.push({ type: 'key', text: match[1] });
      tokens.push({ type: 'plain', text: match[2] });
    } else if (match[1]) {
      tokens.push({ type: 'string', text: match[1] });
    } else if (match[3]) {
      tokens.push({ type: 'keyword', text: match[3] });
    } else {
      tokens.push({ type: 'number', text: match[0] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', text: line.slice(lastIndex) });
  }
  return tokens;
}

const TOKEN_CLASSES: Record<Token['type'], string> = {
  comment: 'text-[#71717A] italic',
  string: 'text-[#C6F432]',
  keyword: 'text-[#A78BFA]',
  type: 'text-[#60A5FA]',
  number: 'text-[#F59E0B]',
  key: 'text-[#A78BFA]',
  plain: 'text-[#E4E4E7]',
};

export function SolidityCodeBlock({ code, language = 'solidity' }: SolidityCodeBlockProps) {
  const lines = useMemo(() => {
    return code.split('\n').map((line) =>
      language === 'json' ? tokenizeJsonLine(line) : tokenizeSolidityLine(line)
    );
  }, [code, language]);

  return (
    <pre className="font-mono text-[13px] leading-[1.65] overflow-x-auto">
      <code>
        {lines.map((tokens, lineIdx) => (
          <div key={lineIdx} className="table-row">
            <span className="table-cell select-none pr-4 text-right text-[#52525B] tabular-nums w-9">
              {lineIdx + 1}
            </span>
            <span className="table-cell whitespace-pre">
              {tokens.map((tok, i) => (
                <span key={i} className={TOKEN_CLASSES[tok.type]}>
                  {tok.text}
                </span>
              ))}
            </span>
          </div>
        ))}
      </code>
    </pre>
  );
}
