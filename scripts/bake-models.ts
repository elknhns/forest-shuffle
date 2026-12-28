import { mkdir, writeFile } from "node:fs/promises";

import { modelBuilders } from "../src/app/games/[inviteCode]/forest-3d/detailed/builders";
import { modelUrl, type Detail, type ModelName } from "../src/app/games/[inviteCode]/forest-3d/detailed/catalog";
import { encodeModel } from "../src/app/games/[inviteCode]/forest-3d/detailed/model-file";

// Bakes everything, or only the models named on the command line.
const wanted = process.argv.slice(2).filter((name) => name in modelBuilders);

await mkdir("public/models", { recursive: true });
for (const [name, build] of Object.entries(modelBuilders)) {
  if (wanted.length > 0 && !wanted.includes(name)) {
    continue;
  }
  for (const detail of ["near", "far"] satisfies Detail[]) {
    const geometry = await build(detail);
    const file = await encodeModel(geometry);
    await writeFile(`public${modelUrl(name as ModelName, detail)}`, file);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const size = [max.x - min.x, max.y - min.y, max.z - min.z].map((value) => value.toFixed(2)).join(" × ");
    console.log(`${name} ${detail}: ${(geometry.getIndex()!.count / 3).toLocaleString("en")} triangles, ${Math.round(file.length / 1024)} kB, ${size}`);
  }
}
