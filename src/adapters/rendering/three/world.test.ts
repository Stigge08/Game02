import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import {
  applyAtmosphere,
  getRendererPixelRatio,
  resizeThreeViewport,
} from "./world";

describe("Three.js rendering adapter", () => {
  it("caps renderer pixel ratio", () => {
    expect(getRendererPixelRatio(1)).toBe(1);
    expect(getRendererPixelRatio(3)).toBe(1.75);
  });

  it("resizes the camera and renderer together", () => {
    const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 90);
    const setSize = vi.fn();
    const renderer = { setSize } as unknown as THREE.WebGLRenderer;

    resizeThreeViewport(camera, renderer, 1280, 720);

    expect(camera.aspect).toBe(1280 / 720);
    expect(setSize).toHaveBeenCalledWith(1280, 720, false);
  });
});


it("restores daylight fog and clipping after switching maps", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  applyAtmosphere(scene, camera, "clear");
  expect(camera.far).toBeGreaterThan(320);
  applyAtmosphere(scene, camera);
  expect(scene.fog).toMatchObject({ near: 60, far: 165 });
  expect(camera.far).toBe(175);
});
