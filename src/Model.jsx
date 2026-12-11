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

function pouchGeometry() {
  const geo = new THREE.BoxGeometry(0.44, 0.86, 0.055, 10, 12, 1);
  const points = geo.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const fullness =
      Math.max(0, 1 - (x / 0.22) ** 2) * Math.max(0, 1 - (y / 0.43) ** 4);
    points.setZ(
      i,
      z + Math.sign(z) * fullness * (0.055 + 0.008 * Math.sin(x * 38 + y * 10)),
    );
  }
  geo.computeVertexNormals();
  return geo;
}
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
    const ctx = document.createElement("canvas");
    ctx.width = ctx.height = 128;
    const ink = ctx.getContext("2d"),
      gradient = ink.createRadialGradient(64, 64, 0, 64, 64, 62);
    gradient.addColorStop(0, "rgba(48,36,20,.30)");
    gradient.addColorStop(0.46, "rgba(64,50,31,.15)");
    gradient.addColorStop(1, "rgba(64,50,31,0)");
    ink.fillStyle = gradient;
    ink.fillRect(0, 0, 128, 128);
    const shadowMap = new THREE.CanvasTexture(ctx);
    const geometry = {
      body: new THREE.CylinderGeometry(0.57, 0.568, 2.15, 64, 1, true, Math.PI),
      inner: new THREE.CylinderGeometry(0.549, 0.549, 2.14, 64, 1, true),
      rim: new THREE.RingGeometry(0.548, 0.57, 64),
      base: new THREE.CylinderGeometry(0.565, 0.56, 0.025, 64),
      lid: new THREE.CylinderGeometry(0.582, 0.582, 0.34, 64),
      lip: new THREE.TorusGeometry(0.567, 0.015, 7, 64),
      top: new THREE.CircleGeometry(0.55, 64),
      pouch: pouchGeometry(),
      seal: new THREE.BoxGeometry(0.435, 0.026, 0.07),
      shadow: new THREE.PlaneGeometry(2.35, 0.32),
    };
    const materials = {
      body: mat(print, 0xffffff),
      paper: mat(stock, 0xf7ecde),
      edge: mat(stock, 0xe2c7a7),
      inside: mat(stock, 0x927458),
      packet: mat(stock, 0xffebcc),
      shade: new THREE.MeshBasicMaterial({
        map: shadowMap,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    };
    materials.inside.side = THREE.BackSide;
    return { geometry, materials, shadowMap, print };
  }, [stock, imprint]);
  useEffect(
    () => () => {
      Object.values(kit.geometry).forEach((v) => v.dispose());
      Object.values(kit.materials).forEach((v) => v.dispose());
      kit.shadowMap.dispose();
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
  lidOpenProgress,
  interactionState,
  kit,
  visible,
  shadowY,
  index,
}) {
  const root = useRef(),
    lid = useRef(),
    pack = useRef(),
    shadow = useRef();
  const invalidate = useThree((s) => s.invalidate);
  const { geometry: g, materials: m } = kit;
  const initialized = useRef(false);
  const [x, y, z] = position,
    [rx, ry, rz] = rotation;
  useLayoutEffect(() => {
    const obj = root.current,
      sh = shadow.current;
    if (!initialized.current) {
      obj.position.set(0, 0, index === 1 ? 0.6 : -1.2);
      obj.scale.setScalar(index === 1 ? scale * 1.15 : scale * 0.48);
      obj.rotation.set(0.12, -0.5, index === 1 ? -0.12 : 0);
      initialized.current = true;
    }
    if (!visible) return;
    const intro = interactionState === "INTRO";
    const duration = intro ? 0.98 : interactionState === "HOVER" ? 0.42 : 0.64;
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
      .to(obj.scale, { x: scale, y: scale, z: scale }, 0)
      .to(sh.position, { x, y: shadowY, z: -0.85 }, 0)
      .to(sh.scale, { x: scale, y: scale, z: 1 }, 0);
    invalidate();
    return () => tl.kill();
  }, [
    x,
    y,
    z,
    rx,
    ry,
    rz,
    scale,
    visible,
    shadowY,
    interactionState,
    index,
    invalidate,
  ]);
  useLayoutEffect(() => {
    if (!visible) return;
    const k = lidOpenProgress,
      tl = gsap.timeline({
        defaults: { duration: 0.6, ease: "power3.inOut" },
        onUpdate: invalidate,
      });
    tl.to(
      lid.current.position,
      { x: k * 0.88, y: 0.995 + k * 0.85, z: -k * 0.14 },
      0,
    )
      .to(lid.current.rotation, { z: -k * 0.5, x: -k * 0.28 }, 0)
      .to(pack.current.position, { y: k * 0.49 }, 0.05);
    return () => tl.kill();
  }, [lidOpenProgress, visible, invalidate]);
  return (
    <group dispose={null}>
      <mesh ref={shadow} geometry={g.shadow} material={m.shade} />
      <group ref={root} name={productId}>
        <mesh geometry={g.body} material={m.body} position-y={-0.11} />
        <mesh geometry={g.inner} material={m.inside} position-y={-0.11} />
        <mesh
          geometry={g.rim}
          material={m.edge}
          rotation-x={-Math.PI / 2}
          position-y={0.965}
        />
        <mesh geometry={g.base} material={m.edge} position-y={-1.187} />
        <group ref={pack}>
          {[-1, 0, 1].map((n) => (
            <group
              key={n}
              position={[
                n * 0.2,
                0.52 + Math.cos(n) * 0.08,
                n === 0 ? 0.17 : -0.13,
              ]}
              rotation={[-0.05, n * 0.24, -n * 0.14]}
            >
              <mesh geometry={g.pouch} material={m.packet} />
              <mesh geometry={g.seal} material={m.edge} position-y={0.35} />
            </group>
          ))}
        </group>
        <group ref={lid} position-y={0.995}>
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
    </group>
  );
}
function SceneReady({ onReady }) {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => onReady(true));
    const lost = (e) => {
      e.preventDefault();
      onReady(false);
    };
    const restored = () => onReady(true);
    gl.domElement.addEventListener("webglcontextlost", lost);
    gl.domElement.addEventListener("webglcontextrestored", restored);
    return () => {
      cancelAnimationFrame(frame);
      gl.domElement.removeEventListener("webglcontextlost", lost);
      gl.domElement.removeEventListener("webglcontextrestored", restored);
    };
  }, [onReady, gl]);
  return null;
}
function Objects({ products, selected, hover, phase, visible }) {
  const kit = useMaterials(),
    viewport = useThree((s) => s.viewport),
    camera = useThree((s) => s.camera);
  const narrow = window.innerWidth < 720;
  return (
    <>
      {!selected && <DogiLogo3D visible={visible} />}
      {products.map((p, i) => {
        const active = selected === p.id,
          over = hover === p.id && !selected;
        const z = active
          ? 0.65
          : selected
            ? -2
            : over
              ? 0.55
              : [-0.45, 0.08, 0.38][i];
        const { width, height } = viewport.getCurrentViewport(
          camera,
          new THREE.Vector3(0, 0, z),
        );
        const spread = [-0.29, 0, 0.29][i];
        const x = selected
          ? active
            ? (narrow ? -0.025 : -0.22) * width
            : Math.sign(spread || 1) * width
          : spread * width;
        const y = selected
          ? active
            ? -0.085 * height
            : -height
          : ([-0.04, -0.095, -0.022][i] + (over ? 0.035 : 0)) * height;
        const fit = Math.min(
          height * (active ? 0.245 : [0.226, 0.268, 0.305][i]),
          width * (active ? 0.37 : [0.125, 0.146, 0.163][i]),
        );
        const scale =
          selected && !active
            ? 0.25
            : fit * (hover && !over && !selected ? 0.95 : 1);
        return (
          <Tube3D
            key={p.id}
            productId={p.id}
            index={i}
            position={[x, y, z]}
            rotation={[
              active ? 0.13 : [0.22, 0.11, 0.19][i],
              over ? 0.27 : [-0.12, 0.08, 0.15][i],
              active ? -0.07 : [0.26, -0.115, -0.27][i],
            ]}
            scale={scale}
            lidOpenProgress={
              active && ["UNBOXING", "CONTENT"].includes(phase) ? 1 : 0
            }
            interactionState={phase}
            kit={kit}
            visible={visible}
            shadowY={
              selected ? (active ? -0.43 * height : -height) : -0.45 * height
            }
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
  return (
    <div className="webgl" ref={host} aria-hidden="true">
      <Canvas
        frameloop={visible ? "demand" : "never"}
        dpr={[1, window.innerWidth < 720 ? 1.25 : 1.6]}
        camera={{ position: [0, 0, 9], fov: 29, near: 0.1, far: 40 }}
        gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
        onCreated={({ gl }) => gl.setClearColor(0, 0)}
      >
        <SceneReady onReady={props.onReady} />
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
