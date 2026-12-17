import * as ort from 'onnxruntime-web/wasm';
import type { FaceCheckResult } from '../types';

const MODEL_URL = '/models/retinaface_mv2.onnx';
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const RETINA_FACE_INPUT_WIDTH = 640;
const RETINA_FACE_INPUT_HEIGHT = 640;
const RETINA_FACE_INPUT_CHANNELS = 3;
// Enrollment is a high-confidence single-face workflow, not a crowd detector.
const SCORE_THRESHOLD = 0.85;
const NMS_THRESHOLD = 0.4;
type Detection = { score: number; box: [number, number, number, number]; landmarks: number[] };
let sessionPromise: Promise<ort.InferenceSession> | undefined;
let inferenceQueue: Promise<unknown> = Promise.resolve();

function getSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const started = performance.now();
      // Use the deterministic CPU/WASM runtime in production. WebGPU probing
      // adds startup work and is not reliable across the supported devices.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      console.info('[RetinaFace] Initializing inference session', {
        model: MODEL_URL,
        executionProvider: 'wasm',
        wasmThreads: ort.env.wasm.numThreads,
      });
      const session = await ort.InferenceSession.create(MODEL_URL, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'basic',
      });
      console.info('[RetinaFace] Inference session ready', {
        provider: 'wasm',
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

type PreprocessResult = { data: Float32Array; scale: number; padX: number; padY: number };

function preprocess(image: HTMLImageElement): PreprocessResult {
  const width = RETINA_FACE_INPUT_WIDTH;
  const height = RETINA_FACE_INPUT_HEIGHT;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is unavailable.');
  // Preserve the source aspect ratio and pad with the model's mean color.
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawnWidth = image.naturalWidth * scale;
  const drawnHeight = image.naturalHeight * scale;
  const padX = (width - drawnWidth) / 2;
  const padY = (height - drawnHeight) / 2;
  context.fillStyle = 'rgb(123, 117, 104)';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, padX, padY, drawnWidth, drawnHeight);
  const pixels = context.getImageData(0, 0, width, height).data;
  const result = new Float32Array(3 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const source = (y * width + x) * 4; const target = y * width + x;
    result[target] = pixels[source + 2] - 104; result[width * height + target] = pixels[source + 1] - 117; result[2 * width * height + target] = pixels[source] - 123;
  }
  return { data: result, scale, padX, padY };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function makeAnchors(width: number, height: number) {
  const result: Array<[number, number, number, number]> = [];
  [[8, [16, 32]], [16, [64, 128]], [32, [256, 512]]].forEach(([stepValue, sizesValue]) => {
    const step = stepValue as number; const sizes = sizesValue as number[];
    for (let y = 0; y < Math.ceil(height / step); y++) for (let x = 0; x < Math.ceil(width / step); x++) for (const size of sizes) result.push([(x + 0.5) * step / width, (y + 0.5) * step / height, size / width, size / height]);
  });
  return result;
}

function decode(session: ort.InferenceSession, output: ort.InferenceSession.OnnxValueMapType, imageWidth: number, imageHeight: number, transform: Pick<PreprocessResult, 'scale' | 'padX' | 'padY'>) {
  const tensors = Object.values(output).filter((value): value is ort.Tensor => value instanceof ort.Tensor);
  const loc = tensors.find((tensor) => tensor.dims.at(-1) === 4); const land = tensors.find((tensor) => tensor.dims.at(-1) === 10); const conf = tensors.find((tensor) => tensor.dims.at(-1) === 2);
  if (!loc || !land || !conf) throw new Error('Unsupported RetinaFace output layout.');
  const width = RETINA_FACE_INPUT_WIDTH;
  const height = RETINA_FACE_INPUT_HEIGHT;
  const prior = makeAnchors(width, height);
  const boxes = loc.data as Float32Array; const scores = conf.data as Float32Array; const points = land.data as Float32Array; const count = Math.min(prior.length, boxes.length / 4, scores.length / 2); const found: Detection[] = [];
  for (let i = 0; i < count; i++) {
    const score = scores[i * 2 + 1]; if (score < SCORE_THRESHOLD) continue; const [cx, cy, aw, ah] = prior[i];
    const bx = cx + boxes[i * 4] * 0.1 * aw; const by = cy + boxes[i * 4 + 1] * 0.1 * ah; const bw = aw * Math.exp(boxes[i * 4 + 2] * 0.2); const bh = ah * Math.exp(boxes[i * 4 + 3] * 0.2);
    const toSourceX = (x: number) => (x * width - transform.padX) / transform.scale;
    const toSourceY = (y: number) => (y * height - transform.padY) / transform.scale;
    const box: [number, number, number, number] = [
      clamp(toSourceX(bx - bw / 2), 0, imageWidth),
      clamp(toSourceY(by - bh / 2), 0, imageHeight),
      clamp(toSourceX(bx + bw / 2), 0, imageWidth),
      clamp(toSourceY(by + bh / 2), 0, imageHeight),
    ];
    if (box[2] <= box[0] || box[3] <= box[1]) continue;
    const landmarks = Array.from({ length: 10 }, (_, point) => point % 2
      ? clamp(toSourceY(cy + points[i * 10 + point] * 0.1 * ah), 0, imageHeight)
      : clamp(toSourceX(cx + points[i * 10 + point] * 0.1 * aw), 0, imageWidth));
    found.push({ score, box, landmarks });
  }
  return found;
}

function intersectionOverUnion(a: Detection, b: Detection) { const x = Math.max(0, Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0])); const y = Math.max(0, Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])); const intersection = x * y; const union = (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) + (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) - intersection; return intersection / Math.max(union, 1); }
function nms(items: Detection[]) { const kept: Detection[] = []; for (const item of [...items].sort((a, b) => b.score - a.score)) if (kept.every((other) => intersectionOverUnion(item, other) < NMS_THRESHOLD)) kept.push(item); return kept; }

function isPlausibleHumanFace(detection: Detection): boolean {
  const [x1, y1, x2, y2] = detection.box;
  const width = x2 - x1;
  const height = y2 - y1;
  if (width < 80 || height < 80) return false;
  const aspect = width / Math.max(height, 1);
  if (aspect < 0.6 || aspect > 1.1) return false;

  const points = detection.landmarks;
  for (let i = 0; i < 10; i += 2) {
    if (points[i] < x1 || points[i] > x2 || points[i + 1] < y1 || points[i + 1] > y2) return false;
  }
  const [lex, ley, rex, rey, nx, ny, lmx, lmy, rmx, rmy] = points;
  const eyeY = (ley + rey) / 2;
  const mouthY = (lmy + rmy) / 2;
  const eyeDistance = Math.hypot(rex - lex, rey - ley);
  if (eyeDistance / width < 0.3 || eyeDistance / width > 0.6) return false;
  if (Math.abs(Math.atan2(rey - ley, rex - lex) * 180 / Math.PI) > 30) return false;
  if (!(eyeY < ny && ny < mouthY)) return false;
  if (nx < Math.min(lex, rex) || nx > Math.max(lex, rex)) return false;
  const verticalRatio = (ny - eyeY) / Math.max(mouthY - ny, 1);
  return verticalRatio >= 0.5 && verticalRatio <= 3;
}

export async function validateFaceInBrowser(file: File): Promise<FaceCheckResult> {
  if (!file.type.startsWith('image/')) return { accepted: false, faceCount: 0, message: 'Please upload an image file.' };
  if (file.size > MAX_FILE_SIZE) return { accepted: false, faceCount: 0, message: 'The image must be smaller than 15 MB.' };
  const runInference = async (): Promise<FaceCheckResult> => {
   const validationStarted = performance.now();
   try {
    const [session, image] = await Promise.all([getSession(), loadImage(file)]);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image has no usable dimensions.');
    const height = RETINA_FACE_INPUT_HEIGHT;
    const width = RETINA_FACE_INPUT_WIDTH;
    const preprocessStarted = performance.now();
    // Keep the original upload unchanged; RetinaFace receives only this letterboxed copy.
    const preprocessed = preprocess(image);
    const input = new ort.Tensor('float32', preprocessed.data, [1, RETINA_FACE_INPUT_CHANNELS, height, width]);
    const preprocessMs = performance.now() - preprocessStarted;
    const inferenceStarted = performance.now();
    const output = await session.run({ [session.inputNames[0]]: input });
    const inferenceMs = performance.now() - inferenceStarted;
    const decodeStarted = performance.now();
    const detections = nms(decode(session, output, image.naturalWidth, image.naturalHeight, preprocessed)).filter(isPlausibleHumanFace);
    const decodeMs = performance.now() - decodeStarted;
    console.info('[RetinaFace] Validation timings', {
      preprocessMs: Number(preprocessMs.toFixed(1)),
      inferenceMs: Number(inferenceMs.toFixed(1)),
      decodeMs: Number(decodeMs.toFixed(1)),
      totalMs: Number((performance.now() - validationStarted).toFixed(1)),
      image: `${image.naturalWidth}x${image.naturalHeight}`,
      modelInput: `${width}x${height}x${RETINA_FACE_INPUT_CHANNELS}`,
      letterboxed: true,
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
