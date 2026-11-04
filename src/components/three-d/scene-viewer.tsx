"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Glasses, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { downloadBlob, slugify } from "@/lib/export";
import type { SceneOutput } from "@/lib/validation/scene3d";
import { detectAr, exportUsdz, openQuickLook, startWebXr, type ArSupport } from "./ar-session";

type ViewerApi = {
  reset: () => void;
  setAutoRotate: (on: boolean) => void;
  exportGlb: () => Promise<Blob>;
  group: import("three").Group;
};

/** Sky / ground tints per environment for the hemisphere fill light. */
const ENV: Record<SceneOutput["environment"], { sky: string; ground: string; fog: number }> = {
  studio: { sky: "#ffffff", ground: "#444455", fog: 0 },
  sunset: { sky: "#ffb37a", ground: "#3a2a3f", fog: 0.02 },
  night: { sky: "#5566aa", ground: "#0a0a14", fog: 0.03 },
  forest: { sky: "#cfe8c4", ground: "#2e3b24", fog: 0.025 },
  city: { sky: "#d8dde8", ground: "#3b3f48", fog: 0.015 },
  space: { sky: "#8899ff", ground: "#000000", fog: 0 },
};

/**
 * Interactive WebGL view of a composed scene. three.js loads only when this mounts, so the
 * rest of the app doesn't pay for it. Input is the validated scene description; nothing in
 * it is executed or used as markup.
 */
/**
 * `lazy`: wait until the viewer is near the viewport before loading three.js (used on the home
 * page, where the scene sits below the fold).
 */
export function SceneViewer({ scene, title, className, lazy = false }: { scene: SceneOutput; title: string; className?: string; lazy?: boolean }) {
  const { t, fmt } = useI18n();
  const s = t.scene;
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<ViewerApi | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unsupported">("loading");
  const [autoRotate, setAutoRotate] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [ar, setAr] = useState<ArSupport>(null);
  const [arBusy, setArBusy] = useState(false);
  const [visible, setVisible] = useState(!lazy);

  useEffect(() => {
    const el = host.current;
    if (visible || !el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setVisible(true);
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    let live = true;
    void detectAr().then((support) => live && setAr(support));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el || !visible) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
      } catch {
        setStatus("unsupported");
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.domElement.setAttribute("aria-hidden", "true");
      el.appendChild(renderer.domElement);

      const root = new THREE.Scene();
      root.background = new THREE.Color(scene.background);
      const env = ENV[scene.environment];
      if (env.fog) root.fog = new THREE.FogExp2(scene.background, env.fog);
      root.add(new THREE.HemisphereLight(env.sky, env.ground, 0.6));

      const camera = new THREE.PerspectiveCamera(scene.camera.fov, 1, 0.05, 500);
      camera.position.set(...scene.camera.position);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...scene.camera.target);
      controls.enableDamping = true;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.2;
      controls.maxDistance = 120;
      controls.update();
      const home = { position: camera.position.clone(), target: controls.target.clone() };

      for (const l of scene.lights) {
        const color = new THREE.Color(l.color);
        if (l.type === "ambient") {
          root.add(new THREE.AmbientLight(color, l.intensity));
          continue;
        }
        const light =
          l.type === "directional"
            ? new THREE.DirectionalLight(color, l.intensity)
            : l.type === "spot"
              ? new THREE.SpotLight(color, l.intensity * 20, 0, Math.PI / 5, 0.4)
              : new THREE.PointLight(color, l.intensity * 20, 0, 2);
        light.position.set(...l.position);
        light.castShadow = true;
        light.shadow.mapSize.set(1024, 1024);
        root.add(light);
      }

      const geometry = (shape: SceneOutput["objects"][number]["shape"]) => {
        switch (shape) {
          case "box":
            return new THREE.BoxGeometry(1, 1, 1);
          case "sphere":
            return new THREE.SphereGeometry(0.5, 48, 24);
          case "cylinder":
            return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
          case "cone":
            return new THREE.ConeGeometry(0.5, 1, 48);
          case "torus":
            return new THREE.TorusGeometry(0.4, 0.15, 24, 64);
          case "torusKnot":
            return new THREE.TorusKnotGeometry(0.35, 0.12, 128, 16);
          case "plane":
            return new THREE.PlaneGeometry(1, 1);
          case "capsule":
            return new THREE.CapsuleGeometry(0.3, 0.6, 8, 24);
          case "dodecahedron":
            return new THREE.DodecahedronGeometry(0.5);
          case "icosahedron":
            return new THREE.IcosahedronGeometry(0.5);
        }
      };
      const deg = THREE.MathUtils.degToRad;
      const group = new THREE.Group();
      group.name = title.slice(0, 60);
      for (const o of scene.objects) {
        const material = new THREE.MeshStandardMaterial({
          color: o.color,
          metalness: o.metalness,
          roughness: o.roughness,
          emissive: o.emissive,
          emissiveIntensity: o.emissiveIntensity,
          transparent: o.opacity < 1,
          opacity: o.opacity,
          side: o.shape === "plane" ? THREE.DoubleSide : THREE.FrontSide,
        });
        const mesh = new THREE.Mesh(geometry(o.shape), material);
        mesh.name = o.name;
        mesh.position.set(...o.position);
        mesh.rotation.set(deg(o.rotation[0]), deg(o.rotation[1]), deg(o.rotation[2]));
        mesh.scale.set(...o.scale);
        mesh.castShadow = o.shape !== "plane";
        mesh.receiveShadow = true;
        // Large planes are floors: left out of AR and USDZ, where the real floor takes over.
        mesh.userData.ground = o.shape === "plane" && Math.max(o.scale[0], o.scale[1]) > 4;
        group.add(mesh);
      }
      root.add(group);

      const resize = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(el);

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      controls.autoRotate = !reduceMotion;
      if (reduceMotion) setAutoRotate(false);
      renderer.setAnimationLoop(() => {
        controls.update();
        renderer.render(root, camera);
      });

      api.current = {
        reset() {
          camera.position.copy(home.position);
          controls.target.copy(home.target);
          controls.update();
        },
        setAutoRotate(on) {
          controls.autoRotate = on;
        },
        group,
        async exportGlb() {
          const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
          const result = await new GLTFExporter().parseAsync(group, { binary: true });
          return new Blob([result as ArrayBuffer], { type: "model/gltf-binary" });
        },
      };
      setStatus("ready");

      cleanup = () => {
        observer.disconnect();
        renderer.setAnimationLoop(null);
        controls.dispose();
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as import("three").Material).dispose();
          }
        });
        renderer.dispose();
        renderer.domElement.remove();
        api.current = null;
      };
    })().catch(() => setStatus("unsupported"));

    return () => {
      disposed = true;
      cleanup();
    };
  }, [scene, title, visible]);

  async function download() {
    if (!api.current) return;
    setExporting(true);
    try {
      downloadBlob(await api.current.exportGlb(), `${slugify(title) || "scene"}.glb`);
    } finally {
      setExporting(false);
    }
  }

  async function downloadUsdz() {
    if (!api.current) return;
    setExporting(true);
    try {
      downloadBlob(await exportUsdz(api.current.group), `${slugify(title) || "scene"}.usdz`);
    } finally {
      setExporting(false);
    }
  }

  async function viewInAr() {
    if (!api.current || !ar) return;
    setArBusy(true);
    try {
      if (ar === "quicklook") await openQuickLook(api.current.group);
      else await startWebXr(api.current.group, { close: s.arClose, hint: s.arHint });
    } finally {
      setArBusy(false);
    }
  }

  return (
    <div className={className}>
      <div
        ref={host}
        role="img"
        aria-label={fmt(s.viewerLabel, { title })}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-bg-subtle"
        data-testid="scene-viewer"
        data-status={status}
      >
        {status === "loading" && <p className="absolute inset-0 grid place-items-center text-sm text-subtle">{s.viewerLoading}</p>}
        {status === "unsupported" && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">{s.viewerUnsupported}</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => api.current?.reset()} disabled={status !== "ready"}>
          <RotateCcw /> {s.resetView}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={autoRotate}
          disabled={status !== "ready"}
          onClick={() => {
            const next = !autoRotate;
            setAutoRotate(next);
            api.current?.setAutoRotate(next);
          }}
        >
          {autoRotate ? <Pause /> : <Play />} {s.autoRotate}
        </Button>
        <Button size="sm" onClick={download} loading={exporting} disabled={status !== "ready"}>
          <Download /> {s.downloadGlb}
        </Button>
        <Button size="sm" variant="secondary" onClick={downloadUsdz} disabled={status !== "ready" || exporting}>
          <Download /> {s.downloadUsdz}
        </Button>
        {ar && (
          <Button size="sm" variant="secondary" onClick={viewInAr} loading={arBusy} disabled={status !== "ready"}>
            <Glasses /> {s.viewInAr}
          </Button>
        )}
        <span className="ml-auto text-xs text-subtle">{fmt(s.objects, { n: scene.objects.length })}</span>
      </div>
    </div>
  );
}
