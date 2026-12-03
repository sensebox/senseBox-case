import { t } from "./i18n";
import NumberField from "./NumberField";
import { cornerDimensions } from "./corner";
import React, { useRef } from "react";
import { divPositions, dividerSegments } from "./geometry";
export default function DividerLayout({ p, setP }) {
  const svg = useRef(null),
    drag = useRef(null);
  const inside = cornerDimensions(p).interior;
  const size = (axis) => p[axis === "x" ? "width" : "depth"] - 2 * inside;
  const values = (axis) => divPositions(p, axis).map((v) => (v - inside) / size(axis));
  function put(axis, list) {
    setP((s) => ({
      ...s,
      ...(list.length !== values(axis).length ? { xSpans: [], ySpans: [] } : {}),
      [axis + "Positions"]: list,
      [axis === "x" ? "nx" : "ny"]: list.length,
    }));
  }
  function move(axis, index, mm) {
    let list = values(axis),
      v = mm / size(axis);
    list[index] = Math.min(
      (list[index + 1] ?? 1) - 0.001,
      Math.max((list[index - 1] ?? 0) + 0.001, v),
    );
    put(axis, list);
  }
  function add(axis) {
    let list = values(axis),
      edges = [0, ...list, 1],
      i = 0;
    for (let j = 1; j < edges.length - 1; j++)
      if (edges[j + 1] - edges[j] > edges[i + 1] - edges[i]) i = j;
    list.push((edges[i] + edges[i + 1]) / 2);
    put(
      axis,
      list.sort((a, b) => a - b),
    );
  }
  function pointer(e) {
    if (!drag.current) return;
    let pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    pt = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    const { axis, index } = drag.current;
    move(axis, index, (axis === "x" ? pt.x : pt.y) - inside);
  }
  const xs = divPositions(p, "x"),
    ys = divPositions(p, "y");
  return (
    <div className="divider-editor">
      <button
        type="button"
        onClick={() =>
          setP((s) => ({
            ...s,
            nx: 1,
            ny: 1,
            xPositions: [0.5],
            yPositions: [0.5],
            xSpans: [{ side: "start", target: 0 }],
            ySpans: [],
          }))
        }
      >
        {t("2 small + 1 large compartment")}
      </button>
      <p className="hint">
        {t(
          "Drag a divider in the top view, or enter its centre distance from the inside left / front wall. Positions scale proportionally when you resize the case.",
        )}
      </p>
      <svg
        ref={svg}
        className="divider-plan"
        viewBox={`-4 -4 ${p.width + 8} ${p.depth + 8}`}
        aria-label={t("Top view of custom divider positions")}
        onPointerMove={pointer}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <rect width={p.width} height={p.depth} fill="#62a044" stroke="#46752f" strokeWidth=".5" />
        <rect x={inside} y={inside} width={size("x")} height={size("y")} fill="#ffffff" />
        {dividerSegments(p).map(({ axis, at: v, index: i, start, end }) => (
          <g
            key={axis + i}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { axis, index: i };
            }}
            style={{ cursor: axis === "x" ? "ew-resize" : "ns-resize" }}
          >
            <line
              x1={axis === "x" ? v : start}
              x2={axis === "x" ? v : end}
              y1={axis === "y" ? v : start}
              y2={axis === "y" ? v : end}
              stroke="#c29e00"
              strokeWidth={p.divThickness}
            />
            <line
              x1={axis === "x" ? v : start}
              x2={axis === "x" ? v : end}
              y1={axis === "y" ? v : start}
              y2={axis === "y" ? v : end}
              stroke="transparent"
              strokeWidth={Math.max(p.divThickness, 6)}
            />
          </g>
        ))}
      </svg>
      <div className="plan-axis">{t("LEFT → WIDTH · FRONT ↓ DEPTH")}</div>
      {["x", "y"].map((axis) => (
        <section className="divider-axis" key={axis}>
          <div className="divider-axis-title">
            <strong>{t(axis === "x" ? "Across width" : "Across depth")}</strong>
            <button type="button" disabled={values(axis).length >= 12} onClick={() => add(axis)}>
              {t("+ Add")}
            </button>
          </div>
          {values(axis).length === 0 && (
            <p className="hint">{t("No dividers in this direction.")}</p>
          )}
          {values(axis).map((v, i) => (
            <div className="divider-row" key={i}>
              <div className="divider-position">
                <label>
                  {t(axis.toUpperCase())}
                  {t(i + 1)}
                  <NumberField
                    aria-label={t(`${axis.toUpperCase()}${i + 1} centre distance in millimetres`)}
                    min="0"
                    max={size(axis)}
                    step=".1"
                    value={+(v * size(axis)).toFixed(2)}
                    onValueChange={(value) => move(axis, i, value)}
                  />
                  <span>{t("mm")}</span>
                </label>
                <button
                  type="button"
                  aria-label={t(`Remove ${axis.toUpperCase()}${i + 1}`)}
                  onClick={() =>
                    put(
                      axis,
                      values(axis).filter((_, j) => j !== i),
                    )
                  }
                >
                  {t("×")}
                </button>
              </div>
              <label className="select-label">
                {t(axis.toUpperCase())}
                {t(i + 1)}
                {t(" extent")}
                <select
                  value={
                    p[axis + "Spans"]?.[i]
                      ? `${p[axis + "Spans"][i].side}:${p[axis + "Spans"][i].target}`
                      : "full"
                  }
                  onChange={(e) => {
                    const [side, target] = e.target.value.split(":");
                    setP((s) => {
                      const spans = [...(s[axis + "Spans"] || [])];
                      spans[i] = side === "full" ? null : { side, target: Number(target) };
                      return { ...s, [axis + "Spans"]: spans };
                    });
                  }}
                >
                  <option value="full">{t("Full length")}</option>
                  {(p[(axis === "x" ? "y" : "x") + "Spans"] || []).some(
                    (span) => span?.target === i,
                  )
                    ? null
                    : divPositions(p, axis === "x" ? "y" : "x").flatMap((_, j) =>
                        p[(axis === "x" ? "y" : "x") + "Spans"]?.[j]
                          ? []
                          : ["start", "end"].map((side) => (
                              <option key={side + j} value={`${side}:${j}`}>
                                {t(
                                  side === "start"
                                    ? axis === "x"
                                      ? "Front"
                                      : "Left"
                                    : axis === "x"
                                      ? "Back"
                                      : "Right",
                                )}
                                {t(" wall to ")}
                                {t(axis === "x" ? "Y" : "X")}
                                {t(j + 1)}
                              </option>
                            )),
                      )}
                </select>
              </label>
            </div>
          ))}
          {values(axis).length > 0 && (
            <button
              className="equal-spacing"
              type="button"
              onClick={() =>
                setP((s) => ({
                  ...s,
                  [axis + "Positions"]: null,
                  [axis === "x" ? "nx" : "ny"]: values(axis).length,
                }))
              }
            >
              {t("Space evenly")}
            </button>
          )}
        </section>
      ))}
      {!dividerSegments(p).some((s) => s.span) && (
        <p className="hint">
          {t("Clear compartment sizes (mm):")}
          <br />
          {t("Width: ")}
          {t(clearSizes(xs, p.width, p).join(" / "))}
          <br />
          {t("Depth: ")}
          {t(clearSizes(ys, p.depth, p).join(" / "))}
        </p>
      )}
      <p className="hint">
        {t(
          "Partial dividers stop at a full perpendicular divider. Adding or removing dividers resets all extents to full length. Internal ends have two tabs that fit matching slots in the supporting divider.",
        )}
      </p>
    </div>
  );
}
function clearSizes(pos, length, p) {
  let edges = [cornerDimensions(p).interior, ...pos, length - cornerDimensions(p).interior];
  return edges
    .slice(1)
    .map((v, i) =>
      Math.max(
        0,
        v - edges[i] - (i > 0 ? p.divThickness / 2 : 0) - (i < pos.length ? p.divThickness / 2 : 0),
      ).toFixed(1),
    );
}
