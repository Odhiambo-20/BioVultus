import * as ort from 'onnxruntime-web';
import type { FaceCheckResult } from '../types';

const MODEL_URL = '/models/retinaface_mv2.onnx';
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const SCORE_THRESHOLD = 0.6;
const NMS_THRESHOLD = 0.4;
type Detection = { score: number; box: [number, number, number, number]; landmarks: number[] };
let sessionPromise: Promise<ort.InferenceSession> | undefined;
let inferenceQueue: Promise<unknown> = Promise.resolve();

async function selectExecutionProviders(): Promise<{ providers: string[]; label: string }> {
  const gpu = (globalThis as { navigator?: { gpu?: { requestAdapter?: () => Promise<unknown> } } }).navigator?.gpu;
  if (gpu?.requestAdapter) {
    try {
      const adapter = await gpu.requestAdapter();
      if (adapter) return { providers: ['webgpu'], label: 'webgpu' };
    } catch (error) {
      console.warn('[RetinaFace] WebGPU adapter check failed; using WASM', error);
    }
  }
  return { providers: ['wasm'], label: 'wasm' };
}

function getSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const started = performance.now();
      const selected = await selectExecutionProviders();
      if (selected.label === 'wasm') {
        // Keep the runtime stable with the current Vite bundle. ORT's WASM
        // pthread worker evaluates browser-only `document` code in production.
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;
        ort.env.wasm.simd = true;
      }
      console.info('[RetinaFace] Initializing inference session', {
        model: MODEL_URL,
        executionProvider: selected.label,
        wasmThreads: selected.label === 'wasm' ? ort.env.wasm.numThreads : undefined,
      });
      const session = await ort.InferenceSession.create(MODEL_URL, {
        executionProviders: selected.providers,
        graphOptimizationLevel: 'all',
      });
      console.info('[RetinaFace] Inference session ready', {
        provider: selected.label,
        elapsedMs: Number((performance.now() - started).toFixed(1)),
        input: session.inputNames,
        outputs: session.outputNames,
      });
      return session;
    })().catch((error) => {
      sessionPromise = undefined;
      console.error('[RetinaFace] Inference session initialization failed', error);
      throw error;
    });
  }
  return sessionPromise;
}

/** Start downloading/compiling the model before the user selects an image. */
export function preloadRetinaFace(): void {
  void getSession().catch(() => undefined);
}

async function loadImage(file: File) {
  const url = URL.createObjectURL(file);
  try { const image = new Image(); image.decoding = 'async'; image.src = url; await image.decode(); return image; }
  finally { URL.revokeObjectURL(url); }
}

function preprocess(image: HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is unavailable.');
  context.drawImage(image, 0, 0, width, height); const pixels = context.getImageData(0, 0, width, height).data;
  const result = new Float32Array(3 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const source = (y * width + x) * 4; const target = y * width + x;
    result[target] = pixels[source + 2] - 104; result[width * height + target] = pixels[source + 1] - 117; result[2 * width * height + target] = pixels[source] - 123;
  }
  return result;
}

function makeAnchors(width: number, height: number) {
  const result: Array<[number, number, number, number]> = [];
  [[8, [16, 32]], [16, [64, 128]], [32, [256, 512]]].forEach(([stepValue, sizesValue]) => {
    const step = stepValue as number; const sizes = sizesValue as number[];
    for (let y = 0; y < Math.ceil(height / step); y++) for (let x = 0; x < Math.ceil(width / step); x++) for (const size of sizes) result.push([(x + 0.5) * step / width, (y + 0.5) * step / height, size / width, size / height]);
  });
  return result;
}

function decode(session: ort.InferenceSession, output: ort.InferenceSession.OnnxValueMapType, imageWidth: number, imageHeight: number) {
  const tensors = Object.values(output).filter((value): value is ort.Tensor => value instanceof ort.Tensor);
  const loc = tensors.find((tensor) => tensor.dims.at(-1) === 4); const land = tensors.find((tensor) => tensor.dims.at(-1) === 10); const conf = tensors.find((tensor) => tensor.dims.at(-1) === 2);
  if (!loc || !land || !conf) throw new Error('Unsupported RetinaFace output layout.');
  const dimensions = (session.inputMetadata[0] as unknown as { dimensions?: unknown[] } | undefined)?.dimensions; const height = Number(dimensions ? dimensions[dimensions.length - 2] : undefined) || 640; const width = Number(dimensions ? dimensions[dimensions.length - 1] : undefined) || 640; const prior = makeAnchors(width, height);
  const boxes = loc.data as Float32Array; const scores = conf.data as Float32Array; const points = land.data as Float32Array; const count = Math.min(prior.length, boxes.length / 4, scores.length / 2); const found: Detection[] = [];
  for (let i = 0; i < count; i++) {
    const score = scores[i * 2 + 1]; if (score < SCORE_THRESHOLD) continue; const [cx, cy, aw, ah] = prior[i];
    const bx = cx + boxes[i * 4] * 0.1 * aw; const by = cy + boxes[i * 4 + 1] * 0.1 * ah; const bw = aw * Math.exp(boxes[i * 4 + 2] * 0.2); const bh = ah * Math.exp(boxes[i * 4 + 3] * 0.2);
    const box: [number, number, number, number] = [Math.max(0, (bx - bw / 2) * imageWidth), Math.max(0, (by - bh / 2) * imageHeight), Math.min(imageWidth, (bx + bw / 2) * imageWidth), Math.min(imageHeight, (by + bh / 2) * imageHeight)];
    const landmarks = Array.from({ length: 10 }, (_, point) => ((point % 2 ? cy : cx) + points[i * 10 + point] * 0.1 * (point % 2 ? ah : aw)) * (point % 2 ? imageHeight : imageWidth));
    found.push({ score, box, landmarks });
  }
  return found;
}

function intersectionOverUnion(a: Detection, b: Detection) { const x = Math.max(0, Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0])); const y = Math.max(0, Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])); const intersection = x * y; const union = (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) + (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) - intersection; return intersection / Math.max(union, 1); }
function nms(items: Detection[]) { const kept: Detection[] = []; for (const item of [...items].sort((a, b) => b.score - a.score)) if (kept.every((other) => intersectionOverUnion(item, other) < NMS_THRESHOLD)) kept.push(item); return kept; }

export async function validateFaceInBrowser(file: File): Promise<FaceCheckResult> {
  if (!file.type.startsWith('image/')) return { accepted: false, faceCount: 0, message: 'Please upload an image file.' };
  if (file.size > MAX_FILE_SIZE) return { accepted: false, faceCount: 0, message: 'The image must be smaller than 15 MB.' };
  const runInference = async (): Promise<FaceCheckResult> => {
   const validationStarted = performance.now();
   try {
    const [session, image] = await Promise.all([getSession(), loadImage(file)]);
    const dimensions = (session.inputMetadata[0] as unknown as { dimensions?: unknown[] } | undefined)?.dimensions;
    const height = Number(dimensions ? dimensions[dimensions.length - 2] : undefined) || 640;
    const width = Number(dimensions ? dimensions[dimensions.length - 1] : undefined) || 640;
    const preprocessStarted = performance.now();
    const input = new ort.Tensor('float32', preprocess(image, width, height), [1, 3, height, width]);
    const preprocessMs = performance.now() - preprocessStarted;
    const inferenceStarted = performance.now();
    const output = await session.run({ [session.inputNames[0]]: input });
    const inferenceMs = performance.now() - inferenceStarted;
    const decodeStarted = performance.now();
    const detections = nms(decode(session, output, image.naturalWidth, image.naturalHeight));
    const decodeMs = performance.now() - decodeStarted;
    console.info('[RetinaFace] Validation timings', {
      preprocessMs: Number(preprocessMs.toFixed(1)),
      inferenceMs: Number(inferenceMs.toFixed(1)),
      decodeMs: Number(decodeMs.toFixed(1)),
      totalMs: Number((performance.now() - validationStarted).toFixed(1)),
      image: `${image.naturalWidth}x${image.naturalHeight}`,
      modelInput: `${width}x${height}`,
    });
    console.groupCollapsed(`[RetinaFace] ${detections.length} face(s) detected`);
    detections.forEach((detection, faceIndex) => {
      const landmarkNames = ['left eye', 'right eye', 'nose', 'left mouth corner', 'right mouth corner'];
      console.info(`Face ${faceIndex + 1}: confidence=${detection.score.toFixed(4)}`);
      console.info(`Face ${faceIndex + 1}: bounding box`, detection.box);
      for (let point = 0; point < 5; point += 1) {
        console.info(`Face ${faceIndex + 1} landmark ${point + 1} (${landmarkNames[point]})`, {
          x: Number(detection.landmarks[point * 2].toFixed(2)),
          y: Number(detection.landmarks[point * 2 + 1].toFixed(2)),
        });
      }
    });
    console.groupEnd();
    if (!detections.length) return { accepted: false, faceCount: 0, message: 'No face was detected. Please upload another file.' };
    if (detections.length > 1) return { accepted: false, faceCount: detections.length, message: 'More than one face was detected. Please upload one face.' };
    return { accepted: true, faceCount: 1, landmarks: [
      [detections[0].landmarks[0], detections[0].landmarks[1]],
      [detections[0].landmarks[2], detections[0].landmarks[3]],
      [detections[0].landmarks[4], detections[0].landmarks[5]],
      [detections[0].landmarks[6], detections[0].landmarks[7]],
      [detections[0].landmarks[8], detections[0].landmarks[9]],
    ] };
   } catch (error) { console.error('RetinaFace inference failed:', error); return { accepted: false, faceCount: 0, message: 'Face verification could not be completed. Please try another image.' }; }
  };
  const result = inferenceQueue.then(runInference, runInference);
  inferenceQueue = result.then(() => undefined, () => undefined);
  return result;
}
