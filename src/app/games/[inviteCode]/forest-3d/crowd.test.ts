import { BoxGeometry, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { TREE_SPACING } from "../../../../game/engine/forest-layout";
import { createCrowd, salamanderAt, type Strayed } from "./crowd";
import { arrivalAt, arrivalTime, motions, type Place } from "./motion";

const place: Place = { room: { out: 0.76, aside: 0.8 }, height: 0, seed: 0.37 };
const home: Strayed = { out: 0, up: 0, aside: 0, turn: 0, tilt: 0, since: 0, coming: 1, place };

describe("a group of salamanders", () => {
  it("wanders around beside the first one, each on its own, and stays at its tree", () => {
    const paths = [0, 1, 2, 3].map((index) => Array.from({ length: 600 }, (_, step) => salamanderAt(index, step / 5, 1, place)));
    for (const path of paths) {
      expect(path.some(({ stride = 0 }) => stride > 0.5)).toBe(true);
      expect(path.some(({ stride = 0 }) => stride === 0)).toBe(true);
      path.forEach(({ x, z, y }) => {
        expect(1.05 + x).toBeLessThan(TREE_SPACING / 2);
        expect(Math.hypot(1.05 + x, z)).toBeGreaterThan(0.4);
        expect(y).toBeGreaterThanOrEqual(0);
      });
    }
    expect(paths[0].some(({ stride }, step) => (stride ?? 0) > 0.5 && paths[1][step].stride === 0)).toBe(true);
  });

  it("arrives one by one, and nobody swings around with the first one when it turns", () => {
    const motion = motions["fire-salamander"];
    const time = arrivalTime(motion);
    const owner = new Object3D();
    owner.rotation.order = "YZX";
    const crowd = createCrowd("fire-salamander", owner, 0.37)!;
    const film = Array.from({ length: 121 }, (_, step) => {
      const { pose, done } = arrivalAt(motion, place, (step / 120) * time);
      owner.position.set(pose.out, pose.up, pose.aside);
      owner.rotation.set(0, pose.turn, pose.tilt);
      owner.scale.setScalar(0.4);
      crowd.update(new BoxGeometry(), 0.4, 0, true, { out: pose.out, up: pose.up, aside: pose.aside, turn: pose.turn, tilt: pose.tilt, since: done ? 0 : null, coming: step / 120, place });
      owner.updateMatrixWorld(true);
      return Array.from({ length: crowd.mesh.count }, (_, index) => {
        const matrix = new Matrix4();
        crowd.mesh.getMatrixAt(index, matrix);
        const [at, facing] = [new Vector3(), new Quaternion()];
        matrix.premultiply(crowd.mesh.matrixWorld).decompose(at, facing, new Vector3());
        return { at, heading: new Euler().setFromQuaternion(facing, "YZX").y };
      });
    });
    for (let index = 0; index < crowd.mesh.count; index += 1) {
      // A small animal takes small steps, also in the moment when the arrival is over.
      film.slice(1).forEach((picture, step) => expect(picture[index].at.distanceTo(film[step][index].at)).toBeLessThan(0.03));
      const settles = film.findIndex((picture) => picture[index].at.distanceTo(film[120][index].at) < 0.001);
      expect(settles).toBeGreaterThan(60);
    }
    // While the first one turns, each of the others is somewhere else in its own turn.
    const spins = Array.from({ length: crowd.mesh.count }, (_, index) => Math.sin((film[108][index].heading - film[96][index].heading) / 2));
    expect(Math.max(...spins) - Math.min(...spins)).toBeGreaterThan(0.3);
  });

  it("does not throw away the model that the whole forest shares", () => {
    const model = new BoxGeometry();
    let thrownAway = 0;
    model.addEventListener("dispose", () => (thrownAway += 1));
    const crowd = createCrowd("fire-salamander", new Object3D(), 0.37)!;
    crowd.update(model, 1, 0, true, home);
    const { mesh } = crowd;
    expect(mesh).toBeInstanceOf(InstancedMesh);
    expect(mesh.count).toBeGreaterThanOrEqual(3);
    expect(mesh.geometry.getAttribute("position")).toBe(model.getAttribute("position"));
    const own = mesh.geometry;
    crowd.dispose();
    expect(Object.keys(own.attributes)).toEqual(["aGait"]);
    expect(thrownAway).toBe(0);
    expect(model.getAttribute("position")).toBeTruthy();
  });
});
