import { Mesh, type Material, type Object3D } from "three";

type Look = { transparent: boolean; alphaTest: number };

/** Lets everything in `root` fade: 1 is how it always looks, and at 0 it is not drawn at all. */
export function fadeTo(root: Object3D, share: number) {
  root.visible = share > 0;
  root.traverse((child) => {
    if (child instanceof Mesh) {
      [child.material as Material | Material[]].flat().forEach((material) => fadeMaterial(material, share));
    }
  });
}

/** `isPrepared` materials show their opacity at any time; all others need another shader for it. */
export function fadeMaterial(material: Material, share: number, isPrepared = false) {
  const look: Look = (material.userData.look ??= { transparent: material.transparent, alphaTest: material.alphaTest } satisfies Look);
  const transparent = look.transparent || share < 1;
  if (material.transparent !== transparent) {
    material.transparent = transparent;
    material.needsUpdate ||= !isPrepared;
  }
  // Once is enough for both sides of a leaf.
  material.forceSinglePass = true;
  material.opacity = share;
  if (look.alphaTest > 0) {
    // Whatever is cut out of a picture stays cut out, however faint the picture is.
    material.alphaTest = Math.max(0.01, look.alphaTest * share);
  }
}
