import React from "react";
import { panelMarkup } from "./geometry";
import { assemblyObstacles, engravingMarkup } from "./cutouts";
import { cornerDimensions } from "./corner";
import { mountingBosses } from "./mountingBosses";
import { t } from "./i18n";

export default function PanelBackdrop({ p, q }) {
  return (
    <g pointerEvents="none" className="panel-backdrop">
      <g
        fill="#91ad82"
        fillOpacity=".18"
        stroke="#46752f"
        strokeWidth=".3"
        dangerouslySetInnerHTML={{ __html: panelMarkup(q, { ...p, kerf: 0 }) }}
      />
      <g
        fill="none"
        stroke="#0000ff"
        strokeWidth=".3"
        dangerouslySetInnerHTML={{ __html: engravingMarkup(q, p) }}
      />
      <polygon
        points={q.outline.map((pt) => pt.join(",")).join(" ")}
        fill="none"
        stroke="#b95822"
        strokeWidth="2"
        opacity=".2"
      >
        <title>{t("Panel edge · 1 mm clearance")}</title>
      </polygon>
      {assemblyObstacles(q, p, cornerDimensions(p)).map((r, i) => (
        <g key={i}>
          <rect
            x={r.x - 1}
            y={r.y - 1}
            width={r.w + 2}
            height={r.h + 2}
            rx="1"
            fill="#b95822"
            opacity=".12"
          />
          <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="#b95822" opacity=".25">
            <title>{t("Reserved for") + " " + t(r.label) + t("; leave 1 mm clearance")}</title>
          </rect>
        </g>
      ))}
      <g fill="#b95822" fillOpacity=".2" stroke="#b95822" strokeOpacity=".2" strokeWidth="1">
        {q.holes.map((h, i) => (
          <circle key={i} cx={h.x} cy={h.y} r={h.r} />
        ))}
        {q.rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} />
        ))}
      </g>
      {mountingBosses(p, q).map((boss, i) => (
        <g key={i} fill="none" stroke="#a18200" strokeWidth=".35">
          <circle cx={boss.x} cy={boss.y} r={boss.radius + boss.flare} strokeDasharray="1.5 1" />
          <circle cx={boss.x} cy={boss.y} r={boss.insert.d3 / 2} />
        </g>
      ))}
    </g>
  );
}
