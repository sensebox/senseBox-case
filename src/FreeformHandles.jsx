import React from "react";
import { localNodes } from "./freeform";
import { t } from "./i18n";
export default function FreeformHandles({ shape, index, size, onStart }) {
  return (
    <g
      transform={`translate(${shape.x} ${shape.y}) rotate(${shape.rotation})`}
      className="freeform-handles"
    >
      {localNodes(shape).map((n, i) => (
        <g key={i}>
          {i === index &&
            ["in", "out"].map((part) => (
              <g key={part}>
                <path
                  d={`M${n.x},${n.y}L${n[part]}`}
                  stroke="#a0529d"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                <circle
                  cx={n[part][0]}
                  cy={n[part][1]}
                  r={size * 0.7}
                  fill="white"
                  stroke="#a0529d"
                  vectorEffect="non-scaling-stroke"
                  onPointerDown={(e) => onStart(e, i, part)}
                >
                  <title>
                    {t(part === "in" ? "Incoming Bézier handle" : "Outgoing Bézier handle")}
                  </title>
                </circle>
              </g>
            ))}
          <rect
            x={n.x - size * 0.7}
            y={n.y - size * 0.7}
            width={size * 1.4}
            height={size * 1.4}
            fill={i === index ? "#187891" : "white"}
            stroke="#187891"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            onPointerDown={(e) => onStart(e, i, "anchor")}
          >
            <title>{`${t("Path point")} ${i + 1}`}</title>
          </rect>
        </g>
      ))}
    </g>
  );
}
