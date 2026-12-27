import { BufferAttribute, CanvasTexture, CylinderGeometry, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Sprite, SpriteMaterial, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { clock } from "./moving-material";

const FONT = "700 64px 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif";

/** Cuts a long name, so it stays readable. */
function fitted(context: CanvasRenderingContext2D, name: string, width: number): string {
  if (context.measureText(name).width <= width) {
    return name;
  }
  const letters = [...name];
  while (letters.length > 1 && context.measureText(`${letters.join("")}…`).width > width) {
    letters.pop();
  }
  return `${letters.join("")}…`;
}

/** Null where the browser cannot draw text, for example in tests. */
function drawn(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): Texture | null {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  Object.assign(context, { font: FONT, textAlign: "center", textBaseline: "middle" });
  draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A pole with a waving cloth in the player's colour, readable from both sides. It stands on y = 0. */
export function createBanner(name: string, color: string) {
  const [width, height, top] = [2, 0.74, 2.5];
  const front = new PlaneGeometry(width, height, 14, 1);
  const back = front.clone();
  const uv = back.getAttribute("uv") as BufferAttribute;
  for (let index = 0; index < uv.count; index += 1) {
    uv.setX(index, 1 - uv.getX(index));
  }
  const corners = back.index!;
  for (let face = 0; face < corners.count; face += 3) {
    const second = corners.getX(face + 1);
    corners.setX(face + 1, corners.getX(face + 2));
    corners.setX(face + 2, second);
  }
  back.getAttribute("normal").array.fill(0);
  for (let index = 0; index < uv.count; index += 1) {
    back.getAttribute("normal").setZ(index, -1);
  }
  const sheet = mergeGeometries([front, back]);
  sheet.translate(width / 2, 0, 0);
  const texture = drawn(512, 190, (context) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 512, 190);
    context.fillStyle = "rgba(255, 255, 255, 0.85)";
    context.fillRect(0, 14, 512, 7);
    context.fillRect(0, 169, 512, 7);
    context.fillStyle = "#ffffff";
    context.font = FONT.replace("64px", "84px");
    context.fillText(fitted(context, name, 450), 256, 99);
  });
  const fabric = new MeshStandardMaterial({ map: texture, color: texture ? "#ffffff" : color, roughness: 1, side: FrontSide });
  fabric.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed.z += sin(position.x * 3.2 - uTime * 3.0) * 0.09 * position.x + sin(position.x * 1.3 - uTime * 1.1) * 0.05 * position.x;
      transformed.y -= position.x * position.x * 0.02;`)}`;
  };
  const cloth = new Mesh(sheet, fabric);
  cloth.position.set(0.05, top - height / 2 - 0.1, 0);
  cloth.castShadow = true;
  const wood = new MeshStandardMaterial({ color: "#6d4f35", roughness: 1, side: DoubleSide });
  const pole = new Mesh(new CylinderGeometry(0.04, 0.055, top, 8), wood);
  pole.position.y = top / 2;
  pole.castShadow = true;
  const banner = new Group();
  banner.name = "banner";
  banner.add(pole, cloth);
  return {
    banner,
    dispose() {
      for (const geometry of [front, back, sheet, pole.geometry]) {
        geometry.dispose();
      }
      texture?.dispose();
      fabric.dispose();
      wood.dispose();
    }
  };
}

/** The player's name, floating above an island and always the same size on the screen. */
export function createNameTag(name: string, color: string) {
  const texture = drawn(512, 112, (context) => {
    const text = fitted(context, name, 420);
    const width = context.measureText(text).width + 64;
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(256 - width / 2, 6, width, 88, 44);
    context.fill();
    context.fillStyle = "#ffffff";
    context.fillText(text, 256, 53);
  });
  const material = new SpriteMaterial({ map: texture, sizeAttenuation: false, depthTest: false, transparent: true, opacity: texture ? 1 : 0 });
  const tag = new Sprite(material);
  tag.name = "name-tag";
  tag.scale.set(0.2, 0.2 * (112 / 512), 1);
  tag.renderOrder = 10;
  return {
    tag,
    dispose() {
      texture?.dispose();
      material.dispose();
    }
  };
}
