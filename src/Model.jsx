import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DogiLogo3D } from "./DogiLogo3D";
import gsap from "gsap";

function useMaterials() {
  const [stock, imprint] = useLoader(THREE.TextureLoader, [
    "/media/kraft.webp",
    "/media/dogi.svg",
  ]);
  const kit = useMemo(() => {
    const surface = document.createElement("canvas");
    surface.width = 1536;
    surface.height = 922;
    const paint = surface.getContext("2d");
    paint.fillStyle = paint.createPattern(stock.image, "repeat");
    paint.fillRect(0, 0, 1536, 922);
    paint.drawImage(imprint.image, 626, 414, 284, (284 * 310) / 596);
    const print = new THREE.CanvasTexture(surface);
    for (const tex of [stock, print]) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 2;
    }
    const mat = (map, color) =>
      new THREE.MeshStandardMaterial({
        map,
        color,
        roughness: 0.94,
        metalness: 0,
      });
    const geometry = {
      body: new THREE.CylinderGeometry(0.57, 0.568, 2.15, 64, 1, true, Math.PI),
      base: new THREE.CylinderGeometry(0.565, 0.56, 0.025, 64),
      lid: new THREE.CylinderGeometry(0.582, 0.582, 0.34, 64),
      lip: new THREE.TorusGeometry(0.567, 0.015, 7, 64),
      top: new THREE.CircleGeometry(0.55, 64),
    };
    const materials = {
      body: mat(print, 0xffffff),
      paper: mat(stock, 0xf7ecde),
      edge: mat(stock, 0xe2c7a7),
    };
    return { geometry, materials, print };
  }, [stock, imprint]);
  useEffect(
    () => () => {
      Object.values(kit.geometry).forEach((v) => v.dispose());
      Object.values(kit.materials).forEach((v) => v.dispose());

      kit.print.dispose();
    },
    [kit],
  );
  return kit;
}
function Tube3D({
  productId,
  scale,
  position,
  rotation,
  hover,
  kit,
  visible,
  index,
}) {
  const root = useRef();
  const invalidate = useThree((s) => s.invalidate);
  const { geometry: g, materials: m } = kit;
  const initialized = useRef(false);
  const [x, y, z] = position,
    [rx, ry, rz] = rotation;
  useLayoutEffect(() => {
    if (!visible) return;
    const obj = root.current,
      intro = !initialized.current;
    if (intro) {
      obj.position.set(0, 0, index === 1 ? 0.6 : -1.2);
      obj.scale.setScalar(index === 1 ? scale * 1.15 : scale * 0.48);
      obj.rotation.set(0.12, -0.5, index === 1 ? -0.12 : 0);
      initialized.current = true;
    }
    const duration = intro ? 0.98 : hover ? 0.42 : 0.64;
    const tl = gsap.timeline({
      delay: intro ? index * 0.065 : 0,
      defaults: { ease: "power3.out", duration },
      onUpdate: invalidate,
    });
    if (intro) {
      tl.to(
        obj.position,
        { y: y + 0.32, duration: 0.44, ease: "power2.out" },
        0,
      ).to(obj.position, { y, duration: 0.54, ease: "sine.inOut" }, 0.44);
    } else tl.to(obj.position, { y }, 0);
    tl.to(
      obj.position,
      { x, z, ease: intro ? "power3.inOut" : "power3.out" },
      0,
    )
      .to(obj.rotation, { x: rx, y: ry, z: rz }, 0)
      .to(obj.scale, { x: scale, y: scale, z: scale }, 0);
    invalidate();
    return () => tl.kill();
  }, [x, y, z, rx, ry, rz, scale, visible, hover, index, invalidate]);
  return (
    <group ref={root} name={productId} dispose={null}>
      <mesh geometry={g.body} material={m.body} position-y={-0.11} />
      <mesh geometry={g.base} material={m.edge} position-y={-1.187} />
      <group position-y={0.995}>
        <mesh geometry={g.lid} material={m.paper} />
        <mesh
          geometry={g.top}
          material={m.paper}
          rotation-x={-Math.PI / 2}
          position-y={0.171}
        />
        <mesh
          geometry={g.lip}
          material={m.edge}
          rotation-x={Math.PI / 2}
          position-y={0.176}
        />
      </group>
    </group>
  );
}
function SceneReady({ onReady, onLost }) {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => onReady(true));
    const lost = (e) => {
      e.preventDefault();
      onReady(false);
      onLost(true);
    };

    gl.domElement.addEventListener("webglcontextlost", lost);

    return () => {
      cancelAnimationFrame(frame);
      gl.domElement.removeEventListener("webglcontextlost", lost);
    };
  }, [onReady, onLost, gl]);
  return null;
}
function Objects({ products, hover, visible }) {
  const kit = useMaterials(),
    viewport = useThree((s) => s.viewport),
    camera = useThree((s) => s.camera);
  return (
    <>
      <DogiLogo3D visible={visible} />
      {products.map((p, i) => {
        const over = hover === p.id;
        const z = over ? 0.55 : [-0.45, 0.08, 0.38][i];
        const { width, height } = viewport.getCurrentViewport(
          camera,
          new THREE.Vector3(0, 0, z),
        );
        const fit = Math.min(
          height * [0.226, 0.268, 0.305][i],
          width * [0.125, 0.146, 0.163][i],
        );
        return (
          <Tube3D
            key={p.id}
            productId={p.id}
            index={i}
            kit={kit}
            visible={visible}
            hover={!!hover}
            position={[
              (i - 1) * 0.29 * width,
              ([-0.04, -0.095, -0.022][i] + (over ? 0.035 : 0)) * height,
              z,
            ]}
            rotation={[
              [0.22, 0.11, 0.19][i],
              over ? 0.27 : [-0.12, 0.08, 0.15][i],
              [0.26, -0.115, -0.27][i],
            ]}
            scale={fit * (hover && !over ? 0.95 : 1)}
          />
        );
      })}
    </>
  );
}
export default function Studio(props) {
  const host = useRef(),
    [visible, setVisible] = useState(true);
  useEffect(() => {
    const ob = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    ob.observe(host.current);
    return () => ob.disconnect();
  }, []);
  const [unavailable, fail] = useState(false);
  if (unavailable) return null;
  return (
    <div className="webgl" ref={host} aria-hidden="true">
      <Canvas
        frameloop={visible ? "demand" : "never"}
        dpr={[1, window.innerWidth < 720 ? 1.25 : 1.6]}
        camera={{ position: [0, 0, 9], fov: 29, near: 0.1, far: 40 }}
        gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
        onCreated={({ gl }) => gl.setClearColor(0, 0)}
      >
        <SceneReady onLost={fail} onReady={props.onReady} />
        <hemisphereLight args={[0xfff7eb, 0xb8a899, 1.48]} />
        <directionalLight position={[-4, 5, 5]} intensity={2.1} />
        <directionalLight position={[4, 2, -3]} intensity={1.05} />
        {props.footer ? (
          <DogiLogo3D footer visible={visible} />
        ) : (
          <Objects {...props} visible={visible} />
        )}
      </Canvas>
    </div>
  );
}
