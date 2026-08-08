import { memo } from "react";

import { cn } from "@/lib/utils";
import type { Card } from "@/lib/game/types";

const SUIT_VAR: Record<string, string> = {
  red: "var(--suit-red)",
  yellow: "var(--suit-yellow)",
  green: "var(--suit-green)",
  blue: "var(--suit-blue)",
  wild: "var(--suit-wild)",
};

export function glyph(card: Card): string {
  switch (card.kind) {
    case "number":
      return String(card.value);
    case "skip":
      return "⊘";
    case "reverse":
      return "⇄";
    case "draw2":
      return "+2";
    case "wild4":
      return "+4";
    default:
      return "★";
  }
}

export function cardLabel(card: Card): string {
  const color = card.color === "wild" ? "Wild" : card.color;
  switch (card.kind) {
    case "number":
      return `${color} ${card.value}`;
    case "skip":
      return `${color} skip`;
    case "reverse":
      return `${color} reverse`;
    case "draw2":
      return `${color} draw two`;
    case "wild4":
      return "Wild draw four";
    default:
      return "Wild colour";
  }
}

type Props = {
  card: Card;
  className?: string | undefined;
  faceDown?: boolean | undefined;
  dim?: boolean | undefined;
};

/** Original FLIPLINE card face rendered as scalable SVG (no flat text rectangles). */
export const PlayingCard = memo(function PlayingCard({ card, className, faceDown, dim }: Props) {
  const fill = SUIT_VAR[card.color] ?? "var(--suit-wild)";
  const isWild = card.color === "wild";
  const symbol = glyph(card);
  const long = symbol.length > 1;

  return (
    <svg
      viewBox="0 0 120 180"
      className={cn(
        "h-full w-full select-none drop-shadow-[var(--shadow-card)]",
        dim && "opacity-55 saturate-50",
        className,
      )}
      role="img"
      aria-label={faceDown ? "Face down card" : cardLabel(card)}
    >
      <defs>
        <linearGradient id={`sheen-${card.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.42" />
          <stop offset="45%" stopColor="white" stopOpacity="0.06" />
          <stop offset="100%" stopColor="black" stopOpacity="0.18" />
        </linearGradient>
        <clipPath id={`clip-${card.id}`}>
          <rect x="0" y="0" width="120" height="180" rx="16" />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="120" height="180" rx="16" fill="oklch(0.99 0.01 90)" />
      <rect x="7" y="7" width="106" height="166" rx="11" fill={faceDown ? "var(--suit-wild)" : fill} />

      {faceDown ? (
        <g clipPath={`url(#clip-${card.id})`}>
          <ellipse cx="60" cy="90" rx="34" ry="62" transform="rotate(-24 60 90)" fill="oklch(0.99 0.01 90)" />
          <text
            x="60"
            y="90"
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-display)"
            fontSize="20"
            fontWeight="800"
            fill="var(--suit-red)"
            transform="rotate(-24 60 90)"
            letterSpacing="1"
          >
            FL
          </text>
        </g>
      ) : (
        <g clipPath={`url(#clip-${card.id})`}>
          <ellipse
            cx="60"
            cy="90"
            rx="36"
            ry="64"
            transform="rotate(-24 60 90)"
            fill="oklch(0.99 0.01 90)"
            opacity="0.95"
          />
          {isWild ? (
            <g transform="rotate(-24 60 90)">
              <path d="M60 30 A36 64 0 0 1 96 90 L60 90 Z" fill="var(--suit-red)" />
              <path d="M96 90 A36 64 0 0 1 60 150 L60 90 Z" fill="var(--suit-blue)" />
              <path d="M60 150 A36 64 0 0 1 24 90 L60 90 Z" fill="var(--suit-green)" />
              <path d="M24 90 A36 64 0 0 1 60 30 L60 90 Z" fill="var(--suit-yellow)" />
              <circle cx="60" cy="90" r="17" fill="oklch(0.99 0.01 90)" opacity="0.92" />
            </g>
          ) : null}
          <text
            x="60"
            y="92"
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-display)"
            fontSize={long ? 46 : 62}
            fontWeight="800"
            fill={isWild ? "var(--suit-wild)" : fill}
            stroke="oklch(0.15 0.03 280)"
            strokeWidth="1.2"
            paintOrder="stroke"
          >
            {symbol}
          </text>
          <rect
            x="7"
            y="7"
            width="106"
            height="166"
            rx="11"
            fill={`url(#sheen-${card.id})`}
            pointerEvents="none"
          />
          <text
            x="18"
            y="26"
            fontFamily="var(--font-display)"
            fontSize="19"
            fontWeight="800"
            fill="oklch(0.99 0.01 90)"
          >
            {symbol}
          </text>
          <text
            x="102"
            y="162"
            textAnchor="end"
            fontFamily="var(--font-display)"
            fontSize="19"
            fontWeight="800"
            fill="oklch(0.99 0.01 90)"
            transform="rotate(180 102 156)"
          >
            {symbol}
          </text>
        </g>
      )}
    </svg>
  );
});

export const FACE_DOWN: Card = { id: "back", color: "wild", kind: "wild", value: null };
