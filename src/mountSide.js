// Components with a body (board models, the display enclosure, printed mounting
// bosses) sit either inside the case or on the outside of their panel. Only the
// outer panels have an outside; dividers and levels are inside on both faces.

/** Component types of the magnet-mounted enclosures, which mount outside by default. */
export const ENCLOSURE_TYPES = [
  "oled-magnet-enclosure",
  "sensor-magnet-enclosure",
  "fan-magnet-clip",
];
export const OUTER_PANELS = ["base", "lid", "front", "back", "left", "right"];

export const canMountOutside = (c) => OUTER_PANELS.includes(c.panel);

/** Whether `c` sits on the outside of its panel (`c.mountSide`: "inside" | "outside"). */
export const mountsOutside = (c) =>
  canMountOutside(c) &&
  (c.mountSide ? c.mountSide === "outside" : ENCLOSURE_TYPES.includes(c.type));

/** +1 where the 3D panel frame's local +Z points into the case, -1 where it points out. */
export const interiorSide = (panelId) => (["lid", "back", "right"].includes(panelId) ? -1 : 1);

/** Direction along the 3D panel frame's local Z from the panel towards the component. */
export const mountDirection = (c) => interiorSide(c.panel) * (mountsOutside(c) ? -1 : 1);
