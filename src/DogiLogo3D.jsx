import React, { useRef, useLayoutEffect, useMemo } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import gsap from "gsap";

const cache = new WeakMap();
function logoGeometry(svg) {
  if (!cache.has(svg)) {
    const outlines = svg.paths.flatMap((path) => SVGLoader.createShapes(path));
    const solid = new THREE.ExtrudeGeometry(outlines, {
      depth: 17,
      bevelEnabled: true,
      bevelSize: 0.68,
      bevelThickness: 1.35,
      bevelSegments: 3,
      curveSegments: 5,
    });
    solid.center();
    // SVG's Y axis points down. Rotate around X to preserve the winding of holes.
    solid.rotateX(Math.PI);
    solid.scale(1 / 596, 1 / 596, 1 / 596);
    cache.set(svg, solid);
  }
  return cache.get(svg);
}
export function DogiLogo3D({ footer = false, visible }) {
  const svg = useLoader(SVGLoader, "/media/dogi.svg");
  const geometry = useMemo(() => logoGeometry(svg), [svg]);
  const { camera, viewport, gl, invalidate } = useThree();
  const logo = useRef(),
    key = useRef();
  const z = footer ? 0 : -2.6;
  const view = viewport.getCurrentViewport(camera, new THREE.Vector3(0, 0, z));
  const width = Math.min(
    view.width * (footer ? 0.91 : 0.96),
    view.height * (footer ? 1.7 : 1.74),
  );
  useLayoutEffect(() => {
    if (!visible) return;
    const host = gl.domElement.closest(footer ? ".signature" : ".studio");
    const mesh = logo.current,
      light = key.current;
    const tilt = { pointer: 0, scroll: 0 };
    function draw() {
      mesh.rotation.y =
        (footer ? -0.12 : 0.085) +
        tilt.pointer +
        tilt.scroll * (footer ? 0.14 : -0.17);
      mesh.rotation.x = footer ? 0.04 : -0.05 + tilt.scroll * 0.13;
      if (footer) {
        mesh.position.z = -2.8 * (1 - tilt.scroll);
        light.position.set(-5 + tilt.scroll * 7.5, 1.25, 4);
      }
      invalidate();
    }
    // Animate a continuous proxy on GSAP's ticker. Only draw writes to the mesh.
    const animation = gsap.to(tilt, {
      scroll: 1,
      ease: "none",
      onUpdate: draw,
      scrollTrigger: {
        trigger: host,
        start: footer ? "top bottom" : "top top",
        end: footer ? "clamp(bottom 87%)" : "bottom top",
        scrub: footer ? 0.48 : 0.25,
      },
    });
    animation.progress(animation.scrollTrigger.progress);
    draw();
    const move = gsap.quickTo(tilt, "pointer", {
      duration: 0.64,
      ease: "power3.out",
      onUpdate: draw,
    });
    const point = (e) => {
      if (e.pointerType === "mouse")
        move((e.clientX / innerWidth - 0.5) * 0.19);
    };
    const reset = () => move(0);
    host.addEventListener("pointermove", point);
    host.addEventListener("pointerleave", reset);
    return () => {
      host.removeEventListener("pointermove", point);
      host.removeEventListener("pointerleave", reset);
      move.tween.kill();
      animation.scrollTrigger.kill();
      animation.kill();
    };
  }, [visible, gl, invalidate, footer]);
  return (
    <>
      <directionalLight
        ref={key}
        position={[-3, 4, 3]}
        intensity={footer ? 1.12 : 0.55}
      />
      <mesh
        ref={logo}
        position={[0, footer ? 0 : view.height * 0.026, z]}
        scale={width}
      >
        <primitive object={geometry} attach="geometry" />
        <meshPhysicalMaterial
          color={footer ? "#202022" : "#151515"}
          roughness={footer ? 0.33 : 0.46}
          metalness={0.11}
          clearcoat={footer ? 0.28 : 0.13}
          clearcoatRoughness={0.37}
        />
      </mesh>
    </>
  );
}
