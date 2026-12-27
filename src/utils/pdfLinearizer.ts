import { checkPdfLinearization } from './brochurePdfHelper';

export const MAX_AUTO_LINEARIZE_BYTES = 150 * 1024 * 1024; // 150 MB
const QPDF_SCRIPT_URL = '/wasm/qpdf.js';
const QPDF_WASM_URL = '/wasm/qpdf.wasm';

interface QpdfRuntimeFS {
  writeFile: (path: string, data: Uint8Array) => void;
  readFile: (path: string) => Uint8Array;
  unlink: (path: string) => void;
}

interface QpdfRuntimeInstance {
  callMain: (args: string[]) => number;
  FS: QpdfRuntimeFS;
}

type QpdfModuleFactory = (opts: {
  locateFile: () => string;
  noInitialRun?: boolean;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
}) => Promise<QpdfRuntimeInstance>;

declare global {
  interface Window {
    Module?: QpdfModuleFactory;
  }
}

let qpdfScriptPromise: Promise<QpdfModuleFactory> | null = null;

function loadQpdfFactory(): Promise<QpdfModuleFactory> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required for PDF linearization.'));
  }
  if (typeof window.Module === 'function') {
    return Promise.resolve(window.Module);
  }
  if (qpdfScriptPromise) {
    return qpdfScriptPromise;
  }

  qpdfScriptPromise = new Promise<QpdfModuleFactory>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-qpdf-wasm-loader="true"]`
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (typeof window.Module === 'function') {
          resolve(window.Module);
        } else {
          reject(new Error('qpdf-wasm loader did not expose Module factory.'));
        }
      });
      existing.addEventListener('error', () => {
        qpdfScriptPromise = null;
        reject(new Error('Failed to load PDF linearization engine (/wasm/qpdf.js).'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = QPDF_SCRIPT_URL;
    script.async = true;
    script.dataset.qpdfWasmLoader = 'true';
    script.onload = () => {
      if (typeof window.Module === 'function') {
        resolve(window.Module);
      } else {
        qpdfScriptPromise = null;
        reject(new Error('qpdf-wasm script loaded without initializing Module.'));
      }
    };
    script.onerror = () => {
      qpdfScriptPromise = null;
      reject(new Error('Failed to load /wasm/qpdf.js. Verify static assets are served.'));
    };
    document.head.appendChild(script);
  });

  return qpdfScriptPromise;
}

export type AutoLinearizeResult =
  | {
      ok: true;
      file: File;
      verifiedLinearized: boolean;
      originalBytes: number;
      optimizedBytes: number;
      warnings: boolean;
    }
  | {
      ok: false;
      reason: 'too-large' | 'failed';
      error: string;
    };

/**
 * Runs `qpdf --linearize` inside the browser via @neslinesli93/qpdf-wasm
 * for PDFs <= 150 MB and re-verifies the `/Linearized` header flag.
 */
export async function autoLinearizePdfFile(
  file: File,
  onStatus?: (message: string) => void
): Promise<AutoLinearizeResult> {
  if (file.size > MAX_AUTO_LINEARIZE_BYTES) {
    return {
      ok: false,
      reason: 'too-large',
      error: 'File exceeds the 150 MB in-browser optimization limit.',
    };
  }

  try {
    onStatus?.('Loading Fast Web View optimizer…');
    const createModule = await loadQpdfFactory();

    // Create a clean runtime instance per file so Emscripten state never leaks between uploads.
    // Note: qpdf-wasm's minified loader binds stderr directly to console.error and ignores printErr,
    // so we temporarily capture console.error during module init and callMain (always restored in finally).
    const stderrLines: string[] = [];
    const originalConsoleError = console.error;
    let inCallMain = false;
    let qpdf: QpdfRuntimeInstance;
    let exitCode: number;
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const inputPath = `/in_${stamp}.pdf`;
    const outputPath = `/out_${stamp}.pdf`;

    const captureStderr = (...args: unknown[]) => {
      const line = args.map((arg) => (typeof arg === 'string' ? arg : String(arg))).join(' ').trim();
      if (line && stderrLines.length < 12) stderrLines.push(line);
    };

    // qpdf-wasm's minified Emscripten loader binds `r = console.error.bind(console)` at init time
    // and ignores `printErr`. Gating on `inCallMain` keeps async errors forwarded untouched while
    // capturing benign qpdf warnings emitted during synchronous callMain execution.
    const gatedConsoleError = (...args: unknown[]) => {
      if (inCallMain) {
        captureStderr(...args);
        return;
      }
      originalConsoleError.apply(console, args);
    };

    try {
      console.error = gatedConsoleError;
      qpdf = await createModule({
        locateFile: () => QPDF_WASM_URL,
        noInitialRun: true,
        print: () => {
          // suppress stdout noise
        },
        printErr: captureStderr,
      });
    } catch (initErr) {
      return {
        ok: false,
        reason: 'failed',
        error: initErr instanceof Error ? initErr.message : 'Unable to initialize PDF optimizer.',
      };
    } finally {
      console.error = originalConsoleError;
    }

    onStatus?.('Optimizing PDF for Fast Web View…');
    // Yield a frame so the progress indicator renders smoothly before synchronous WASM execution
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

    const buffer = await file.arrayBuffer();
    const inputBytes = new Uint8Array(buffer);

    try {
      qpdf.FS.writeFile(inputPath, inputBytes);
      inCallMain = true;
      try {
        // --no-warn suppresses benign offset/stream notices while still returning exit code 3 on warnings
        exitCode = qpdf.callMain(['--no-warn', '--linearize', inputPath, outputPath]);
      } finally {
        inCallMain = false;
      }

      // qpdf exit codes: 0 = success, 3 = success with non-fatal warnings
      if (exitCode !== 0 && exitCode !== 3) {
        const detail = stderrLines.join(' ').trim();
        return {
          ok: false,
          reason: 'failed',
          error: detail || `qpdf returned exit code ${exitCode}.`,
        };
      }

      const rawOutput = qpdf.FS.readFile(outputPath);
      if (!rawOutput || rawOutput.byteLength === 0) {
        return {
          ok: false,
          reason: 'failed',
          error: 'Linearizer produced an empty output file.',
        };
      }

      // Copy into an independent ArrayBuffer backed Uint8Array for clean Blob/File wrapping
      const outputCopy = new Uint8Array(rawOutput.byteLength);
      outputCopy.set(rawOutput);
      const linearizedFile = new File([outputCopy], file.name, {
        type: 'application/pdf',
        lastModified: Date.now(),
      });

      onStatus?.('Verifying /Linearized Fast Web View header…');
      const verifiedLinearized = await checkPdfLinearization(linearizedFile);
      if (!verifiedLinearized) {
        return {
          ok: false,
          reason: 'failed',
          error: 'Output PDF did not contain the /Linearized header flag after optimization.',
        };
      }

      return {
        ok: true,
        file: linearizedFile,
        verifiedLinearized: true,
        originalBytes: file.size,
        optimizedBytes: linearizedFile.size,
        warnings: exitCode === 3,
      };
    } finally {
      try {
        qpdf.FS.unlink(inputPath);
      } catch {
        // ignore cleanup error
      }
      try {
        qpdf.FS.unlink(outputPath);
      } catch {
        // ignore cleanup error
      }
    }
  } catch (err) {
    return {
      ok: false,
      reason: 'failed',
      error: err instanceof Error ? err.message : 'Unable to optimize PDF in browser.',
    };
  }
}
