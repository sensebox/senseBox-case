import { t } from "../i18n.js";
import { useRef } from "react";
import { NumberField, Button } from "./controls.jsx";
import { baseSides, outlineBounds } from "../model/polygons.js";

export default function BaseplateEditor({ p, setP, q }) {
  const ref = useRef(),
    drag = useRef(),
    b = outlineBounds(q);
  const change = (side, value) =>
    setP((s) => ({ ...s, ["base" + side[0].toUpperCase() + side.slice(1)]: value }));
  function move(e) {
    if (!drag.current) return;
    const { side, index } = drag.current,
      pt = ref.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const v = pt.matrixTransform(ref.current.getScreenCTM().inverse());
    const extent = p["base" + side[0].toUpperCase() + side.slice(1)];
    const depth = { front: -v.y, right: v.x - p.width, back: v.y - p.depth, left: -v.x }[side];
    setP((s) => {
      const values = [...(s.baseProfiles?.[side] || [1, 1, 1, 1, 1])];
      values[index] = Math.max(0, Math.min(1, depth / extent));
      return { ...s, baseProfiles: { ...s.baseProfiles, [side]: values } };
    });
  }
  return (
    <div>
      <div className="section-label">{t("BASEPLATE EXTENSIONS")}</div>
      {baseSides.map((side) => (
        <label className="field" key={side}>
          <span>
            {t(side[0].toUpperCase() + side.slice(1))}
            {t(" extension")}
          </span>
          <div>
            <NumberField
              value={p["base" + side[0].toUpperCase() + side.slice(1)] || 0}
              min={0}
              max={200}
              step={1}
              onValueChange={(v) => change(side, v)}
            />
            <span>{t("mm")}</span>
          </div>
        </label>
      ))}
      <svg
        ref={ref}
        className="cutout-face"
        viewBox={`${b.x - 8} ${b.y - 8} ${b.w + 16} ${b.h + 16}`}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        aria-label={t("Baseplate extension vector editor")}
      >
        <path d={q.path} fill="#d9eccf" stroke="#46752f" strokeWidth=".5" />
        <polygon
          points={q.coreOutline.map((v) => v.join(",")).join(" ")}
          fill="#ddd"
          stroke="#777"
          strokeWidth=".4"
        />
        {baseSides.flatMap((side, i) => {
          const extent = p["base" + side[0].toUpperCase() + side.slice(1)] || 0;
          if (!extent) return [];
          const a = q.coreOutline[i * 2],
            b = q.coreOutline[(i * 2 + 1) % 8],
            n = [
              [0, -1],
              [1, 0],
              [0, 1],
              [-1, 0],
            ][i];
          return (p.baseProfiles?.[side] || [1, 1, 1, 1, 1]).map((v, j) => (
            <circle
              key={side + j}
              cx={a[0] + ((b[0] - a[0]) * (j + 1)) / 6 + n[0] * extent * v}
              cy={a[1] + ((b[1] - a[1]) * (j + 1)) / 6 + n[1] * extent * v}
              r="2"
              fill="#007a9c"
              style={{ cursor: "grab", touchAction: "none" }}
              onPointerDown={(e) => {
                drag.current = { side, index: j };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
            />
          ));
        })}
      </svg>
      <p className="hint">
        {t(
          "Drag the blue vertices inward or outward to shape each extension. Grey is the protected case footprint. Vertices stay between the case edge and the chosen extension limit. Place mounting holes in the panel editor below; negative X / Y positions are outside the left / front edges.",
        )}
      </p>
      <Button onClick={() => setP((s) => ({ ...s, baseProfiles: {} }))}>
        {t("Reset extension shape")}
      </Button>
    </div>
  );
}
