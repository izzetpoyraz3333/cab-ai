import type { Group } from "three";

/*
 * Augmented reality for 3D Lab scenes, without any external viewer:
 *  - iOS / iPadOS Safari: AR Quick Look opens a USDZ file through an <a rel="ar"> link.
 *  - Android Chrome: a WebXR "immersive-ar" session with hit-testing; tap to place the model.
 * Both are feature-detected; the button only appears where one of them works.
 */

export type ArSupport = "quicklook" | "webxr" | null;

export async function detectAr(): Promise<ArSupport> {
  if (typeof document === "undefined") return null;
  const a = document.createElement("a");
  if (a.relList?.supports?.("ar")) return "quicklook";
  const xr = (navigator as Navigator & { xr?: { isSessionSupported(mode: string): Promise<boolean> } }).xr;
  try {
    if (xr && (await xr.isSessionSupported("immersive-ar"))) return "webxr";
  } catch {
    /* not supported */
  }
  return null;
}

/** A copy of the scene without ground planes, scaled so its largest side is `size` metres. */
export async function arModel(group: Group, size = 0.5): Promise<Group> {
  const THREE = await import("three");
  const copy = group.clone(true);
  // Ground planes would dwarf the model and float in mid-air in AR.
  for (const child of [...copy.children]) if (child.userData.ground) copy.remove(child);
  const box = new THREE.Box3().setFromObject(copy);
  const dims = box.getSize(new THREE.Vector3());
  const scale = size / Math.max(dims.x, dims.y, dims.z, 0.001);
  copy.scale.setScalar(scale);
  // Sit the model on the floor, centred on the placement point.
  const centre = box.getCenter(new THREE.Vector3());
  copy.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
  const wrapper = new THREE.Group();
  wrapper.add(copy);
  return wrapper;
}

export async function exportUsdz(group: Group): Promise<Blob> {
  const { USDZExporter } = await import("three/examples/jsm/exporters/USDZExporter.js");
  const model = await arModel(group, 0.5);
  const data = await new USDZExporter().parseAsync(model);
  return new Blob([data as BlobPart], { type: "model/vnd.usdz+zip" });
}

/** iOS: hand the USDZ to AR Quick Look. */
export async function openQuickLook(group: Group) {
  const url = URL.createObjectURL(await exportUsdz(group));
  const a = document.createElement("a");
  a.rel = "ar";
  a.href = url;
  // Quick Look requires the link to wrap an image.
  a.appendChild(document.createElement("img"));
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Android: run a WebXR AR session. Resolves when the session ends. */
export async function startWebXr(group: Group, labels: { close: string; hint: string }): Promise<void> {
  const THREE = await import("three");
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!xr) return;

  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed;inset:0;pointer-events:none;font:14px system-ui;color:#fff";
  const hint = document.createElement("p");
  hint.textContent = labels.hint;
  hint.style.cssText = "position:absolute;left:0;right:0;bottom:32px;text-align:center;text-shadow:0 1px 3px #000";
  const close = document.createElement("button");
  close.textContent = labels.close;
  close.style.cssText = "position:absolute;top:16px;right:16px;pointer-events:auto;padding:8px 14px;border-radius:999px;border:0;background:#000a;color:#fff";
  overlay.append(hint, close);
  document.body.appendChild(overlay);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20);

  const model = await arModel(group, 0.5);
  model.visible = false;
  scene.add(model);
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  let session: XRSession;
  try {
    session = await xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay"],
      domOverlay: { root: overlay },
    } as XRSessionInit);
  } catch {
    overlay.remove();
    renderer.dispose();
    return;
  }

  await renderer.xr.setSession(session);
  const viewer = await session.requestReferenceSpace("viewer");
  const hitSource = await session.requestHitTestSource?.({ space: viewer });

  session.addEventListener("select", () => {
    if (!reticle.visible) return;
    model.position.setFromMatrixPosition(reticle.matrix);
    model.visible = true;
    hint.textContent = "";
  });
  close.addEventListener("click", () => void session.end());

  renderer.setAnimationLoop((_time, frame) => {
    if (frame && hitSource) {
      const space = renderer.xr.getReferenceSpace();
      const hit = space ? frame.getHitTestResults(hitSource)[0] : undefined;
      const pose = hit && space ? hit.getPose(space) : undefined;
      reticle.visible = Boolean(pose);
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    }
    renderer.render(scene, camera);
  });

  await new Promise<void>((resolve) => session.addEventListener("end", () => resolve(), { once: true }));
  renderer.setAnimationLoop(null);
  hitSource?.cancel();
  // The model shares geometry and materials with the page's viewer: only free the reticle.
  reticle.geometry.dispose();
  reticle.material.dispose();
  renderer.dispose();
  overlay.remove();
}
