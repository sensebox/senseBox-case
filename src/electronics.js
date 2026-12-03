export const boardModels = [
  {
    id: "mcu-s2",
    name: "MCU-S2",
    pattern: "MCU-S2-holes",
    file: "MCU-S2.stl",
    plane: "xz",
    center: [0, 0],
  },
  {
    id: "sensor-25",
    name: "25×25 sensor",
    pattern: "senseBox_25x25-holes",
    file: "sensor_25x25.stl",
    plane: "xy",
    center: [12.5, 12.5],
  },
  {
    id: "display-25x50",
    name: "25×50 display",
    pattern: "senseBox_25x50-holes",
    file: "display_25x50.stl",
    plane: "xy",
    center: [22.5, 12.5],
  },
  {
    id: "matrix-25x50",
    name: "25×50 matrix",
    pattern: "senseBox_25x50-holes",
    file: "matrix_25x50.stl",
    plane: "xz",
    center: [0, 0],
  },
  {
    id: "mcu",
    name: "MCU",
    pattern: "MCU-holes",
    file: "mcu.stl",
    plane: "xy",
    center: [43, 33],
    warning:
      "MCU STL mounting holes could not be matched to the existing 60 × 58 mm pattern. Preview is centred on the PCB only; do not use it to verify screw alignment. The STL appears to contain mainly the PCB, so component clearance is incomplete.",
  },
  {
    id: "eye",
    name: "Eye",
    pattern: "Eye-holes",
    file: "Eye.stl",
    plane: "xy",
    center: [25.5, 15],
    warning:
      "Eye STL mounting centres appear about 51 × 24 mm apart; the existing pattern is about 49.17 × 24.09 mm. Preview alignment is approximate. The cutout pattern is unchanged.",
  },
];
export function boardModel(c) {
  return (
    boardModels.find((m) => m.pattern === c.type && m.id === c.model) ||
    boardModels.find((m) => m.pattern === c.type)
  );
}
export function prepareBoardGeometry(geometry, model) {
  const a = geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    a.setXYZ(
      i,
      x - model.center[0],
      -((model.plane === "xz" ? z : y) - model.center[1]),
      model.plane === "xz" ? y : z,
    );
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  // The "xz" mapping is a plain rotation; the "xy" mapping flips Y and so mirrors the board.
  geometry.userData.handedness = model.plane === "xz" ? 1 : -1;
  return geometry;
}
