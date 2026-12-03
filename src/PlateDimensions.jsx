import React from "react";
import { outlineBounds } from "./baseplate";
import { t } from "./i18n";

export default function PlateDimensions({ q }) {
  const b = outlineBounds(q),
    unit = Math.max(b.w, b.h) / 100,
    offset = Math.max(4, unit * 7),
    tick = unit;
  const right = b.x + b.w,
    bottom = b.y + b.h;
  return (
    <g
      className="plate-dimensions"
      pointerEvents="none"
      aria-label={t("Plate dimensions")}
      fill="none"
      stroke="#12576b"
      strokeWidth="1"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d={`M${b.x},${bottom}v${offset + tick}M${right},${bottom}v${offset + tick}M${b.x},${bottom + offset}H${right}M${right},${b.y}h${offset + tick}M${right},${bottom}h${offset + tick}M${right + offset},${b.y}V${bottom}`}
      />
      <g
        fill="#12576b"
        stroke="white"
        strokeWidth={unit * 0.7}
        paintOrder="stroke"
        textAnchor="middle"
        fontSize={unit * 3.2}
      >
        <text x={b.x + b.w / 2} y={bottom + offset - unit}>
          {b.w.toFixed(2)} mm
        </text>
        <text transform={`translate(${right + offset - unit} ${b.y + b.h / 2}) rotate(-90)`}>
          {b.h.toFixed(2)} mm
        </text>
      </g>
    </g>
  );
}
