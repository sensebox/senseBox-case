import { useEffect, useRef, useState } from "react";
import { panelMarkup } from "../model/geometry.js";
import { assemblyObstacles, engravingMarkup } from "../cutouts/cutouts.js";
import { cornerDimensions } from "../model/dimensions.js";
import { mountingBosses } from "../cutouts/mountingBosses.js";
import { t } from "../i18n.js";
import { localNodes } from "../cutouts/freeform.js";
import { selectionDimensions } from "../cutouts/shapeEditing.js";
import { outlineBounds } from "../model/polygons.js";

export function PanelBackdrop({ p, q }) {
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

export function FreeformHandles({ shape, index, size, onStart }) {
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

// Keep rulers and labels readable at every zoom level and canvas size.
export function CutoutDimensions({
  shapes,
  selected,
  view,
  canvas,
  reference = "centres",
  onCommit,
  disabled = false,
}) {
  const [pixel, setPixel] = useState(view.width / 800);
  useEffect(() => {
    const element = canvas?.current;
    if (!element) return;
    const measure = () => {
      const matrix = element.getScreenCTM();
      if (matrix) setPixel(1 / Math.hypot(matrix.a, matrix.b));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [canvas, view.width, view.height]);
  const [editing, setEditing] = useState(null),
    [draft, setDraft] = useState("");
  const input = useRef(null),
    cancelled = useRef(false);
  const selectionKey = selected.join("|") + reference;
  useEffect(() => {
    setEditing(null);
  }, [selectionKey, disabled]);
  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);
  function begin(d) {
    if (disabled || !onCommit) return;
    cancelled.current = false;
    setDraft(String(+d.value.toFixed(6)));
    setEditing(d.axis);
  }
  function commit(axis) {
    if (cancelled.current) return;
    try {
      if (!draft.trim()) throw new Error("Enter a valid measurement.");
      onCommit(axis, Number(draft));
      setEditing(null);
    } catch (error) {
      input.current?.setCustomValidity(t(error.message));
      input.current?.reportValidity();
    }
  }
  const dimensions = selectionDimensions(shapes, selected, 28 * pixel, reference);
  if (!dimensions.length) return null;
  return (
    <g className="cutout-dimensions" pointerEvents="none" aria-label={t("Selection dimensions")}>
      {dimensions.map((d) => {
        const [a, b] = d.points,
          [ea, eb] = d.extensions;
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
          nx = -Math.sin(angle),
          ny = Math.cos(angle),
          tick = 4 * pixel;
        let degrees = (angle * 180) / Math.PI;
        if (degrees > 90) degrees -= 180;
        if (degrees < -90) degrees += 180;
        const label = `${t(d.label)} ${d.value.toFixed(2)} mm`,
          width = (label.length * 7 + 14) * pixel;
        return (
          <g key={d.axis}>
            <path
              className="dimension-extension"
              d={`M${ea}L${a}M${eb}L${b}`}
              fill="none"
              stroke="#187891"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={`M${a}L${b}M${a[0] - nx * tick},${a[1] - ny * tick}L${a[0] + nx * tick},${a[1] + ny * tick}M${b[0] - nx * tick},${b[1] - ny * tick}L${b[0] + nx * tick},${b[1] + ny * tick}`}
              fill="none"
              stroke="#187891"
              strokeWidth="1.25"
              vectorEffect="non-scaling-stroke"
            />
            <g
              transform={`translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${degrees})`}
            >
              {editing === d.axis ? (
                <foreignObject
                  x={-60 * pixel}
                  y={-15 * pixel}
                  width={120 * pixel}
                  height={30 * pixel}
                  transform={`rotate(${-degrees})`}
                  pointerEvents="all"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="dimension-input-wrap"
                    style={{
                      width: 120,
                      height: 30,
                      transform: `scale(${pixel})`,
                      transformOrigin: "0 0",
                    }}
                  >
                    <input
                      ref={input}
                      aria-label={`${t("Edit")} ${t(d.label)} (mm)`}
                      type="number"
                      step="any"
                      value={draft}
                      disabled={disabled}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        e.target.setCustomValidity("");
                      }}
                      onBlur={() => commit(d.axis)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Escape") {
                          e.preventDefault();
                          cancelled.current = true;
                          setEditing(null);
                          canvas?.current?.focus();
                        }
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commit(d.axis);
                        }
                      }}
                    />
                    <span>mm</span>
                  </div>
                </foreignObject>
              ) : (
                <g
                  className={onCommit && !disabled ? "dimension-editable" : undefined}
                  role={onCommit ? "button" : undefined}
                  tabIndex={onCommit && !disabled ? 0 : undefined}
                  aria-label={`${t("Edit")} ${label}`}
                  aria-disabled={disabled || undefined}
                  pointerEvents={onCommit && !disabled ? "all" : "none"}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    begin(d);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      begin(d);
                    }
                  }}
                >
                  {onCommit && <title>{t("Click to edit. Enter applies; Escape cancels.")}</title>}
                  <rect
                    x={-width / 2}
                    y={-10 * pixel}
                    width={width}
                    height={20 * pixel}
                    rx={4 * pixel}
                    fill="white"
                    stroke="#a6ccd6"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={12 * pixel}
                    fill="#12576b"
                  >
                    {label}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

export function PlateDimensions({ q }) {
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
