import { ShaderChunk } from "three";

/** How much thicker the haze is on the ground than in the air, and how fast it thins out above it. */
const [THICKER, THINS] = [0.55, 0.32];

/** The haze of three.js is the same everywhere. This one gathers between the trunks, and the crowns stand out of it. */
if (!ShaderChunk.fog_vertex.includes("vFogHeight")) {
  ShaderChunk.fog_pars_vertex = ShaderChunk.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying float vFogHeight;");
  ShaderChunk.fog_vertex = ShaderChunk.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z;\n\tvFogHeight = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );");
  ShaderChunk.fog_pars_fragment = ShaderChunk.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying float vFogHeight;");
  ShaderChunk.fog_fragment = ShaderChunk.fog_fragment.replace(
    "float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );",
    `float fogThick = fogDensity * ( 1.0 + ${THICKER} * exp( - max( 0.0, vFogHeight ) * ${THINS} ) );\n\t\tfloat fogFactor = 1.0 - exp( - fogThick * fogThick * vFogDepth * vFogDepth );`
  );
}
