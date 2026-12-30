/**
 * [INPUT]: 依赖 three 与 ./deconstructLayout 的图板/DEM 尺寸常量（DEM_COLS/DEM_ROWS/PLATE_W/PLATE_H）
 * [OUTPUT]: 对外提供 createEnhancedPlateShaderMaterial（支持全部 10 种 3D 展示模式的统一图板 GLSL 着色器材质）
 * [POS]: lib 的 3D 城市剖面图板着色器层，由 deconstructEffects 再导出并被 sceneSetup 实例化
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import { DEM_COLS, DEM_ROWS, PLATE_H, PLATE_W } from './deconstructLayout';

/**
 * Unified high-performance Three.js GLSL ShaderMaterial supporting all 10 3D modes:
 *  - Smooth HD <-> Gaussian bokeh blur on hover
 *  - Cutaway peeling (diagonal / radial / step) with glowing cut rim
 *  - Lossless 16-bit DEM real-scale 3D elevation displacement + physical NW/SE lighting + basin AO + contour micro-lines (Diorama)
 *  - Hardcover Art-Book REAL 100% OPAQUE 200gsm archival cotton paper + flexible 19,200-vertex diagonal corner-peel S-curve page-turn + dynamic surface lighting & cast shadow (Fan)
 *  - Paper-cut Lightbox ON/OFF backlit golden lantern vs unlit matte shadowbox transition (Lightbox)
 *  - Spherical orbital curvature + horizon atmosphere glow (Dome)
 */
export function createEnhancedPlateShaderMaterial(
  blankTex: THREE.Texture,
  heightTex: THREE.Texture,
  isBaseOpaque: boolean,
  isDarkTheme: boolean
): THREE.ShaderMaterial {
  const cutEdgeColor = isDarkTheme
    ? new THREE.Color('#38bdf8')
    : new THREE.Color('#0f172a');
  const backlightColor = isDarkTheme
    ? new THREE.Color('#fbbf24')
    : new THREE.Color('#f59e0b');
  const atmosphereColor = isDarkTheme
    ? new THREE.Color('#38bdf8')
    : new THREE.Color('#60a5fa');
  const paperColor = isDarkTheme
    ? new THREE.Color('#19202e')
    : new THREE.Color('#faf6ee');
  const paperBackColor = isDarkTheme
    ? new THREE.Color('#141a26')
    : new THREE.Color('#f2ece0');

  return new THREE.ShaderMaterial({
    uniforms: {
      uSharpMap: { value: blankTex },
      uBlurMap: { value: blankTex },
      uHeightMap: { value: heightTex },
      uDemSize: { value: new THREE.Vector2(DEM_COLS, DEM_ROWS) },
      uBlurAmount: { value: 0 },
      uOpacity: { value: 1 },
      uDesaturate: { value: 0 },
      uCutMode: { value: 0 },
      uCutThreshold: { value: 1.5 },
      uCutEdgeColor: { value: cutEdgeColor },
      uReliefAmp: { value: 0 },
      uIsBaseLayer: { value: isBaseOpaque ? 1.0 : 0.0 },
      uDomeCurvature: { value: 0 },
      uBookMode: { value: 0 },
      uTurnProgress: { value: 0 },
      uTurnVelocity: { value: 0 },
      uPageStackZ: { value: 0 },
      uPageCastShadow: { value: 0 },
      uPaperColor: { value: paperColor },
      uPaperBackColor: { value: paperBackColor },
      uLightboxGlow: { value: 0 },
      uLightPower: { value: 1.0 },
      uBacklightColor: { value: backlightColor },
      uAtmosphereColor: { value: atmosphereColor },
      uPlateSize: { value: new THREE.Vector2(PLATE_W, PLATE_H) },
      uIsDark: { value: isDarkTheme ? 1.0 : 0.0 },
    },
    vertexShader: `
      uniform sampler2D uHeightMap;
      uniform vec2 uDemSize;
      uniform float uReliefAmp;
      uniform float uDomeCurvature;
      uniform float uBookMode;
      uniform float uTurnProgress;
      uniform float uTurnVelocity;
      uniform float uPageStackZ;
      uniform vec2 uPlateSize;

      varying vec2 vUv;
      varying float vSunLight;
      varying float vSkyFill;
      varying float vElev;
      varying float vCurvature;
      varying float vDomeEdge;
      varying float vBookLight;
      varying float vBookCrest;

      // Exact texel-center lossless 16-bit RG elevation decoder (65,535 smooth height levels!)
      float sampleDemHeight(vec2 uvCoord) {
        vec2 tc = (clamp(uvCoord, 0.0, 1.0) * (uDemSize - 1.0) + 0.5) / uDemSize;
        vec4 s = texture2D(uHeightMap, tc);
        return (s.r * 65280.0 + s.g * 255.0) / 65535.0;
      }

      float sampleDemCurvature(vec2 uvCoord) {
        vec2 tc = (clamp(uvCoord, 0.0, 1.0) * (uDemSize - 1.0) + 0.5) / uDemSize;
        return (texture2D(uHeightMap, tc).b - 0.5) * 2.0;
      }

      // True flexible 200gsm paper S-curve diagonal corner-peel deformation for Hardcover Art-Book!
      vec3 evalBookPagePos(vec2 uvc) {
        float u = clamp(uvc.x, 0.0, 1.0); // 0 = spine binding, 1 = outer fore-edge
        float v = clamp(uvc.y, 0.0, 1.0); // 0 = bottom, 1 = top
        float p = clamp(uTurnProgress, 0.0, 1.0);
        float mid = sin(p * 3.14159265);

        // Organic open-book convex page swell (tucked into spine at u=0, gentle arch around u=0.28, flush at fore-edge)
        float spineArch = sin(pow(u, 0.62) * 3.14159265) * 0.115 * (1.0 - mid * 0.42);

        // Bottom-right corner leads the turn by a sweeping diagonal phase + air-resistance outer whip-curl!
        float cornerPeel = (0.58 - v) * 0.42 * mid * pow(u, 0.82);
        float whipLag = clamp(-uTurnVelocity * 0.28, -0.46, 0.46) * (u * u) * mid;

        // Glued spine binding bend near u=0 before sweeping smoothly from right (0 rad) to left (~178 deg)
        float spineFlex = 1.0 - exp(-u * 6.8);
        float baseAngle = p * 3.105;
        float theta = clamp(baseAngle * (0.14 + 0.86 * spineFlex) + cornerPeel + whipLag, 0.0, 3.118);

        // Inextensible radial arc preserves exact physical page width (no rubber stretching!)
        float radius = u * uPlateSize.x;
        float px = radius * cos(theta);
        float pz = radius * sin(theta) + uPageStackZ;

        // Dramatic mid-air paper arch lifting cleanly over both page stacks
        pz += sin(u * 3.14159265) * mid * 0.42;
        pz += spineArch * (1.0 - mid * 0.35);

        // Subtle diagonal perspective shear so peeling lower corner pulls organically inward during flip
        float py = (v - 0.5) * uPlateSize.y + sin(u * 3.14159265) * mid * (0.5 - v) * 0.11;
        return vec3(px, py, pz);
      }

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Hardcover Art-Book flexible 3D paper bending + exact analytical curved-paper lighting normal!
        vBookLight = 0.85;
        vBookCrest = 0.0;
        if (uBookMode > 0.005) {
          vec3 bp = evalBookPagePos(uv);
          vec3 bpU = evalBookPagePos(uv + vec2(0.012, 0.0));
          vec3 bpV = evalBookPagePos(uv + vec2(0.0, 0.012));
          vec3 bNrm = normalize(cross(bpU - bp, bpV - bp));
          vec3 keyLight = normalize(vec3(-0.32, 0.38, 0.87));
          vBookLight = dot(bNrm, keyLight);
          vBookCrest = sin(clamp(uTurnProgress, 0.0, 1.0) * 3.14159265) * sin(uv.x * 3.14159265);
          pos = mix(pos, bp, uBookMode);
        }

        // True-to-Scale 3D DEM Relief displacement along local +Z (world +Y when horizontal)
        vSunLight = 0.0;
        vSkyFill = 0.0;
        vElev = 0.0;
        vCurvature = 0.0;
        if (uReliefAmp > 0.001) {
          float h = sampleDemHeight(uv);
          vElev = h;
          vCurvature = sampleDemCurvature(uv);
          pos.z += h * uReliefAmp;

          vec2 stepUv = 1.0 / max(vec2(1.0), uDemSize - 1.0);
          float hL = sampleDemHeight(uv - vec2(stepUv.x, 0.0));
          float hR = sampleDemHeight(uv + vec2(stepUv.x, 0.0));
          float hD = sampleDemHeight(uv - vec2(0.0, stepUv.y));
          float hU = sampleDemHeight(uv + vec2(0.0, stepUv.y));

          float dxW = 2.0 * uPlateSize.x * stepUv.x;
          float dyW = 2.0 * uPlateSize.y * stepUv.y;
          float dhdx = ((hR - hL) * uReliefAmp) / max(0.0001, dxW);
          float dhdy = ((hU - hD) * uReliefAmp) / max(0.0001, dyW);
          vec3 nrm = normalize(vec3(-dhdx, -dhdy, 1.0));

          vec3 keyDir = normalize(vec3(-0.52, 0.58, 0.63));
          vec3 fillDir = normalize(vec3(0.55, -0.45, 0.70));
          float keyBase = dot(vec3(0.0, 0.0, 1.0), keyDir);
          float fillBase = dot(vec3(0.0, 0.0, 1.0), fillDir);
          vSunLight = clamp((dot(nrm, keyDir) - keyBase) * 1.45, -0.55, 0.55);
          vSkyFill = clamp((dot(nrm, fillDir) - fillBase) * 0.65, -0.25, 0.25);
        }

        // Orbital Spherical-Cap Dome bending
        vDomeEdge = 0.0;
        if (uDomeCurvature > 0.001) {
          vec2 normP = vec2(pos.x / (uPlateSize.x * 0.5), pos.y / (uPlateSize.y * 0.5));
          float r2 = dot(normP, normP);
          float drop = r2 * 0.48 * uDomeCurvature;
          pos.z += (0.34 * uDomeCurvature) - drop;
          vDomeEdge = clamp(r2 * 0.65, 0.0, 1.0);
        }

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSharpMap;
      uniform sampler2D uBlurMap;
      uniform float uBlurAmount;
      uniform float uOpacity;
      uniform float uDesaturate;
      uniform float uCutMode;
      uniform float uCutThreshold;
      uniform vec3 uCutEdgeColor;
      uniform float uReliefAmp;
      uniform float uIsBaseLayer;
      uniform float uDomeCurvature;
      uniform float uBookMode;
      uniform float uPageCastShadow;
      uniform vec3 uPaperColor;
      uniform vec3 uPaperBackColor;
      uniform float uLightboxGlow;
      uniform float uLightPower;
      uniform vec3 uBacklightColor;
      uniform vec3 uAtmosphereColor;
      uniform float uIsDark;

      varying vec2 vUv;
      varying float vSunLight;
      varying float vSkyFill;
      varying float vElev;
      varying float vCurvature;
      varying float vDomeEdge;
      varying float vBookLight;
      varying float vBookCrest;

      void main() {
        vec4 sharpCol = texture2D(uSharpMap, vUv);
        vec4 blurCol = texture2D(uBlurMap, vUv);
        vec4 col = mix(sharpCol, blurCol, uBlurAmount);

        float luma = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        col.rgb = mix(col.rgb, vec3(luma), uDesaturate);

        // 1. Cutaway Peel Masking + Crisp Laser-Cut Edge Bevel
        float cutAlpha = 1.0;
        if (uCutMode > 0.5 && uCutThreshold < 1.2) {
          float coord = 0.0;
          if (uCutMode < 1.5) {
            coord = (vUv.x * 0.52 + (1.0 - vUv.y) * 0.48);
          } else if (uCutMode < 2.5) {
            coord = length((vUv - vec2(0.5)) * vec2(1.48, 1.22));
          } else {
            coord = vUv.x;
          }
          float edgeDist = uCutThreshold - coord;
          if (edgeDist < -0.004) discard;
          cutAlpha = smoothstep(-0.004, 0.006, edgeDist);

          float seam = 1.0 - smoothstep(0.0, 0.016, abs(edgeDist));
          float shadowBand = (1.0 - smoothstep(0.010, 0.048, edgeDist)) * smoothstep(0.0, 0.014, edgeDist);
          col.rgb = mix(col.rgb, col.rgb * (uIsDark > 0.5 ? 0.64 : 0.80), shadowBand * 0.85);
          col.rgb = mix(col.rgb, uCutEdgeColor, seam * (uIsDark > 0.5 ? 0.92 : 0.72));
        }

        // 2. True-to-Scale 3D Sand-Table Lighting, Valley/Basin AO, Ridge Highlights & Contour Lines
        if (uReliefAmp > 0.001) {
          if (uIsBaseLayer < 0.5 && (vUv.x < 0.006 || vUv.x > 0.994 || vUv.y < 0.006 || vUv.y > 0.994)) {
            discard;
          }
          float reliefVis = clamp(uReliefAmp * 2.1, 0.0, 1.0);
          vec3 keyTint = vSunLight > 0.0 ? vec3(1.04, 1.01, 0.95) : vec3(0.84, 0.90, 1.02);
          col.rgb += keyTint * vSunLight * (uIsDark > 0.5 ? 0.36 : 0.28);
          col.rgb += vec3(0.88, 0.94, 1.05) * vSkyFill * 0.10;

          float valleyAo = clamp(-vCurvature, 0.0, 1.0) * reliefVis;
          float ridgeCrest = clamp(vCurvature, 0.0, 1.0) * reliefVis;
          col.rgb *= (1.0 - valleyAo * (uIsDark > 0.5 ? 0.18 : 0.13));
          col.rgb += vec3(0.06, 0.055, 0.045) * ridgeCrest * (uIsDark > 0.5 ? 1.1 : 0.8);
          col.rgb = mix(col.rgb, col.rgb * 1.08 + vec3(0.025), vElev * reliefVis * 0.26);

          if (uIsBaseLayer > 0.5 && uReliefAmp > 0.075) {
            float band = abs(fract(vElev * 14.0 + 0.5) - 0.5);
            float contourLine = (1.0 - smoothstep(0.0, 0.036, band)) * reliefVis * 0.11;
            vec3 contourCol = uIsDark > 0.5 ? vec3(0.75, 0.85, 1.0) : vec3(0.28, 0.24, 0.18);
            col.rgb = mix(col.rgb, contourCol, contourLine);
          }
        }

        // 3. Hardcover Art-Book REAL 100% OPAQUE 200gsm Cotton Art Paper (ZERO Ghost Transparency!)
        float finalAlpha = col.a;
        if (uBookMode > 0.5) {
          // Fine cotton rag paper fiber texture
          float grain = (fract(sin(dot(floor(vUv * vec2(440.0, 330.0)), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.020;
          float bx = min(vUv.x, 1.0 - vUv.x);
          float by = min(vUv.y, 1.0 - vUv.y);
          float innerArea = step(0.028, bx) * step(0.034, by);
          float marginRule = (1.0 - step(0.030, bx) * step(0.036, by)) * step(0.026, bx) * step(0.032, by);
          vec3 ruleCol = uIsDark > 0.5 ? vec3(0.32, 0.38, 0.48) : vec3(0.74, 0.70, 0.63);
          float gutterShade = 1.0 - smoothstep(0.0, 0.14, vUv.x);
          float edgeRim = 1.0 - smoothstep(0.0, 0.008, min(bx, by));

          if (gl_FrontFacing) {
            // Front gallery plate: solid archival cream/obsidian paper + crisp map ink composited directly on paper!
            vec3 paperBase = uPaperColor + vec3(grain);
            vec3 inked = mix(paperBase, col.rgb, clamp(col.a * (innerArea > 0.5 ? 1.0 : 0.18), 0.0, 1.0));
            inked = mix(inked, ruleCol, marginRule * 0.65);

            // Real curved-paper directional studio light + sunlit crest sheen during page-turn!
            float nDotL = clamp(vBookLight, -1.0, 1.0);
            float paperLit = clamp(0.76 + abs(nDotL) * 0.28 + vBookCrest * 0.12, 0.54, 1.12);
            inked *= paperLit * (1.0 - gutterShade * (uIsDark > 0.5 ? 0.36 : 0.22));
            // Subtle moving shadow cast onto the open right page when upper sheets arc overhead
            float castDark = uPageCastShadow * smoothstep(0.0, 0.62, 1.0 - vUv.x);
            inked *= (1.0 - castDark * 0.26);
            inked = mix(inked, uPaperColor * (uIsDark > 0.5 ? 1.48 : 0.84), edgeRim * 0.6);

            col.rgb = inked;
            finalAlpha = 1.0; // 100% REAL OPAQUE PAPER!
          } else {
            // Back verso of turned page resting on LEFT hardcover:
            // 100% OPAQUE thick verso museum paper with refined architectural duotone plate imprint!
            vec3 versoBase = uPaperBackColor + vec3(grain);
            float mono = dot(col.rgb, vec3(0.299, 0.587, 0.114));
            vec3 duoInk = uIsDark > 0.5
              ? mix(vec3(0.24, 0.30, 0.40), vec3(0.46, 0.56, 0.72), mono)
              : mix(vec3(0.50, 0.46, 0.40), vec3(0.78, 0.74, 0.68), mono);
            vec3 verso = mix(versoBase, duoInk, col.a * innerArea * 0.36);
            verso = mix(verso, ruleCol, marginRule * 0.52);

            float backLit = clamp(0.72 + abs(vBookLight) * 0.30 + vBookCrest * 0.10, 0.50, 1.10);
            verso *= backLit * (1.0 - gutterShade * (uIsDark > 0.5 ? 0.36 : 0.24));
            verso = mix(verso, uPaperBackColor * (uIsDark > 0.5 ? 1.42 : 0.84), edgeRim * 0.55);

            col.rgb = verso;
            finalAlpha = 1.0; // 100% REAL OPAQUE PAPER!
          }
        }

        // 4. Museum Overhead Gallery Spotlight (ZERO Center Glare / Blowout, Crisp CRI-97 Exhibition Lighting!)
        if (uLightboxGlow > 0.001) {
          float pwr = clamp(uLightPower, 0.0, 1.0);

          // Top-down museum track spotlight beam pouring from ABOVE onto the framed shadowbox!
          float beamHalfW = mix(0.74, 0.42, vUv.y);
          float xDist = abs(vUv.x - 0.5) / beamHalfW;
          float beamPool = smoothstep(1.22, 0.12, xDist) * smoothstep(-0.14, 0.72, vUv.y);
          // Subtle top wooden frame overhang shadow on deeper recessed layers (authentic 3D shadowbox parallax!)
          float topLipShadow = mix(1.0, smoothstep(0.995, 0.86, vUv.y), uLightboxGlow * 0.65);
          // Front layers catch slightly brighter overhead light; deep interior layers recede naturally
          float layerAtten = mix(1.05, 0.76, uLightboxGlow);

          // LIT state (pwr = 1): Crisp museum exhibition spotlight — NO additive white glare, 100% legible streets & map details!
          vec3 crispMap = clamp((col.rgb - vec3(0.5)) * 1.08 + vec3(0.5), 0.0, 1.0);
          vec3 museumCRI = mix(vec3(0.92, 0.86, 0.78), vec3(1.04, 0.99, 0.91), beamPool);
          float litGain = mix(0.42, 1.04, beamPool) * topLipShadow * layerAtten;
          vec3 litCol = crispMap * museumCRI * litGain;
          // Gentle tone-mapped highlight shoulder guarantees zero clipped glare on light themes!
          litCol = litCol / (vec3(1.0) + max(vec3(0.0), litCol - vec3(0.86)) * 0.55);

          // UNLIT state (pwr = 0): Quiet dark unlit gallery cabinet under soft cool ambient room light
          float unlitDepth = mix(0.84, 0.36, uLightboxGlow);
          float unlitVig = smoothstep(0.25, 1.15, length((vUv - vec2(0.5)) * vec2(1.3, 1.2)));
          vec3 unlitCol = mix(col.rgb, vec3(luma * 0.90), 0.38) * unlitDepth * (1.0 - unlitVig * 0.34);
          unlitCol *= vec3(0.90, 0.94, 1.03);

          col.rgb = mix(unlitCol, litCol, pwr);
        }

        // 5. Orbital Dome Horizon Rim Halo
        if (uDomeCurvature > 0.001) {
          float rim = pow(vDomeEdge, 2.2) * uDomeCurvature;
          col.rgb = mix(col.rgb, uAtmosphereColor, rim * (uIsDark > 0.5 ? 0.35 : 0.16));
        }

        float a = finalAlpha * uOpacity * cutAlpha;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col.rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: isBaseOpaque,
    depthTest: true,
  });
}
