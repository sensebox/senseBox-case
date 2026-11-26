import React, { useEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { selectionDimensions } from "./cutoutEditing";

// Keep rulers and labels readable at every zoom level and canvas size.
export default function CutoutDimensions({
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
