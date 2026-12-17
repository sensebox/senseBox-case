import { t } from "../i18n.js";
import { NumberField, InsertOptions, MeasureField, Button, SelectField } from "./controls.jsx";
import { cornerDimensions } from "../model/dimensions.js";
import { useRef } from "react";
import { divPositions, dividerSegments } from "../model/geometry.js";
import { fitLevelMounts, supportDimensions } from "../model/levels.js";

/** Raises levels and the case height so every printed mounting boss fits. */
export function FitLevelsButton({ setP }) {
  return <Button onClick={() => setP(fitLevelMounts)}>{t("Fit levels and case to mounts")}</Button>;
}

export function DividerLayout({ p, setP }) {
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
      <Button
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
      </Button>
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
            <Button disabled={values(axis).length >= 12} onClick={() => add(axis)}>
              {t("+ Add")}
            </Button>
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
                <Button
                  aria-label={t(`Remove ${axis.toUpperCase()}${i + 1}`)}
                  onClick={() =>
                    put(
                      axis,
                      values(axis).filter((_, j) => j !== i),
                    )
                  }
                >
                  {t("×")}
                </Button>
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
            <Button
              className="equal-spacing"
              onClick={() =>
                setP((s) => ({
                  ...s,
                  [axis + "Positions"]: null,
                  [axis === "x" ? "nx" : "ny"]: values(axis).length,
                }))
              }
            >
              {t("Space evenly")}
            </Button>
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

export function LevelEditor({ p, setP }) {
  const update = (id, patch) =>
    setP((s) => ({
      ...s,
      levels: (s.levels || []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  return (
    <>
      <div className="section-label">{t("HORIZONTAL LEVELS")}</div>
      <p className="hint">
        {t(
          "Each level is parallel to the base. Height is measured from the inside floor to the underside of the level. Laser-cut levels follow sheet thickness; printed plates have their own thickness. Add openings and engravings by selecting the level in Components.",
        )}
      </p>
      <p className="hint">
        {t(
          "Small ledges are integrated into the corners at each level. Their slopes are designed for printing the corners lengthwise with the outer corner on the bed. Download the updated corners after changing levels. Shelf holes match the ledge pilot holes. Keep vertical dividers below the lowest level.",
        )}
      </p>
      <SelectField
        label={t("Shelf fastening")}
        value={p.levelInsert || "none"}
        onChange={(value) => setP((s) => ({ ...s, levelInsert: value }))}
      >
        <option value="none">{t("None — M3 pilot holes")}</option>
        <InsertOptions />
      </SelectField>
      {p.levelInsert?.startsWith("thread:") && (
        <MeasureField
          label="Shelf screw length"
          value={p.levelScrewLength ?? 10}
          min={4}
          max={40}
          step={1}
          onValueChange={(levelScrewLength) => setP((s) => ({ ...s, levelScrewLength }))}
        />
      )}
      <p className="hint">
        {t("Ledge pocket Ø ")}
        {(supportDimensions(p).radius * 2).toFixed(1)}
        {t(" mm × ")}
        {supportDimensions(p).depth.toFixed(1)}
        {t(
          " mm deep. Shelf screw holes follow the selected thread. Larger inserts enlarge only the local ledges.",
        )}
      </p>
      <Button
        className="add-cutout"
        disabled={p.laserOnly || (p.levels || []).length >= 12}
        onClick={() =>
          setP((s) => ({
            ...s,
            levels: [
              ...(s.levels || []),
              {
                id: crypto.randomUUID(),
                fabrication: s.printedPanels ? "printed" : "laser",
                name: `Level ${(s.levels || []).length + 1}`,
                height: Math.min(
                  s.height - s.thickness - 1,
                  Math.max(13, Math.round(s.height / 2), s.nx + s.ny ? s.divHeight + 2 : 0),
                ),
              },
            ],
          }))
        }
      >
        {t("+ Add level")}
      </Button>
      {!!p.levels?.length && (
        <>
          <FitLevelsButton setP={setP} />
          <p className="hint">
            {t(
              "Raises upper levels and increases case height as needed for mounting bosses and ledges. Existing level heights are kept when they already fit.",
            )}
          </p>
        </>
      )}
      {(p.levels || []).map((l) => (
        <div key={l.id} className="level-card">
          <label className="select-label">
            {t("Level name")}
            <input
              value={l.name}
              maxLength={80}
              onChange={(e) => update(l.id, { name: e.target.value })}
            />
          </label>
          <SelectField
            label={t("Plate fabrication")}
            value={l.fabrication || "laser"}
            onChange={(value) => update(l.id, { fabrication: value })}
          >
            <option value="laser">{t("Laser-cut plate")}</option>
            <option value="printed">{t("Separate 3D printed plate")}</option>
          </SelectField>
          {l.fabrication === "printed" && (
            <>
              <MeasureField
                label="Plate thickness"
                value={l.thickness ?? p.thickness}
                min={0.8}
                max={20}
                step={0.2}
                onValueChange={(thickness) => update(l.id, { thickness })}
              />
              <SelectField
                label={t("Plate structure")}
                value={l.grid || "solid"}
                onChange={(value) => update(l.id, { grid: value })}
              >
                <option value="solid">{t("Solid")}</option>
                <option value="square">{t("Square grid")}</option>
                <option value="honeycomb">{t("Honeycomb grid")}</option>
              </SelectField>
              {l.grid && l.grid !== "solid" && (
                <>
                  {[
                    ["cellSize", "Cell opening", 10, 6, 50],
                    ["ribWidth", "Rib width", 2, 1, 8],
                  ].map(([key, label, value, min, max]) => (
                    <MeasureField
                      key={key}
                      label={label}
                      value={l[key] ?? value}
                      min={min}
                      max={max}
                      step={0.5}
                      onValueChange={(v) => update(l.id, { [key]: v })}
                    />
                  ))}
                  <p className="hint">
                    {t(
                      "The grid continues through cutout areas. Solid borders and pads remain around mounting holes, supports and insert bosses.",
                    )}
                  </p>
                </>
              )}
            </>
          )}
          <MeasureField
            label="Height above floor"
            min={1}
            max={p.height - p.thickness}
            step={1}
            value={l.height}
            onValueChange={(height) => update(l.id, { height })}
          />
          <Button
            onClick={() =>
              setP((s) => ({
                ...s,
                levels: s.levels.filter((v) => v.id !== l.id),
                cutouts: (s.cutouts || []).filter((c) => c.panel !== "level-" + l.id),
              }))
            }
          >
            {t("Remove level")}
          </Button>
        </div>
      ))}
    </>
  );
}
