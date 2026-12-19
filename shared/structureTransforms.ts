import type { RuntimeMapTransform } from "./runtimeMap.js";
import type { StructuralComponent } from "./structures.js";

type Point = readonly [number, number, number];

export function transformUprightPoint([x, y, z]: Point, transform: RuntimeMapTransform): StructuralComponent["position"] {
  const [tx, ty, tz] = transform.position;
  const [sx, sy, sz] = transform.scale;
  const cos = Math.cos(transform.rotation[1]), sin = Math.sin(transform.rotation[1]);
  return [tx + x * sx * cos + z * sz * sin, ty + y * sy, tz - x * sx * sin + z * sz * cos];
}

export function transformStructureComponents(
  components: readonly StructuralComponent[], transform: RuntimeMapTransform,
): StructuralComponent[] {
  const [sx, sy, sz] = transform.scale;
  return components.map((component) => ({
    ...component,
    position: transformUprightPoint(component.position, transform),
    size: [component.size[0] * Math.abs(sx), component.size[1] * Math.abs(sy), component.size[2] * Math.abs(sz)],
    yaw: transform.rotation[1] + (component.yaw ?? 0) * Math.sign(sx * sz),
    ...(component.roll !== undefined ? { roll: component.roll * Math.sign(sx * sy) } : {}),
  }));
}
