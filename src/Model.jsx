import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";

function paperTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d"),
    im = ctx.createImageData(c.width, c.height);
  for (let i = 0; i < im.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    im.data[i] = 192 + n;
    im.data[i + 1] = 147 + n;
    im.data[i + 2] = 98 + n;
    im.data[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}
// Curve the faces of a sealed pouch so a packet has volume at its centre and thin seams.
function pouchGeometry() {
  const geometry = new THREE.BoxGeometry(0.54, 1.06, 0.055, 12, 18, 1);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const fullness =
      Math.max(0, 1 - (x / 0.27) ** 2) * Math.max(0, 1 - (y / 0.53) ** 4);
    const crease = 0.012 * Math.cos(x * 30 + y * 9) * fullness;
    pos.setXYZ(
      i,
      x * (0.93 + 0.07 * Math.abs(y / 0.53)),
      y,
      z + Math.sign(z) * (0.085 * fullness + crease),
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}
export default function Model() {
  const host = useRef(null);
  useEffect(() => {
    const container = host.current,
      stage = container.parentElement;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 2, 11);
    camera.lookAt(0, 0.55, 0);
    scene.add(new THREE.HemisphereLight(0xfff8ec, 0xb39b81, 2.15));
    const key = new THREE.DirectionalLight(0xfffaf2, 2.6);
    key.position.set(-4, 5, 5);
    scene.add(key);
    const root = new THREE.Group();
    root.rotation.y = -0.2;
    scene.add(root);
    const sheet = paperTexture(),
      texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    const paper = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const plain = new THREE.MeshStandardMaterial({
      color: 0xc29a6b,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    const dark = new THREE.MeshStandardMaterial({
      color: 0x725338,
      roughness: 1,
      side: THREE.DoubleSide,
    });
    const puts = (parent, geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    puts(
      root,
      new THREE.CylinderGeometry(0.8, 0.8, 2.6, 80, 1, true, Math.PI),
      paper,
      0,
      -0.36,
      0,
    );
    puts(
      root,
      new THREE.CylinderGeometry(0.778, 0.778, 2.55, 80, 1, true),
      dark,
      0,
      -0.38,
      0,
    );
    const ring = puts(
      root,
      new THREE.RingGeometry(0.777, 0.8, 80),
      plain,
      0,
      0.94,
      0,
    );
    ring.rotation.x = -Math.PI / 2;
    const cap = new THREE.Group();
    root.add(cap);
    cap.position.y = 1.08;
    puts(
      cap,
      new THREE.CylinderGeometry(0.818, 0.818, 0.39, 80),
      plain,
      0,
      0,
      0,
    );
    const rim = puts(
      cap,
      new THREE.TorusGeometry(0.793, 0.022, 10, 80),
      plain,
      0,
      0.195,
      0,
    );
    rim.rotation.x = Math.PI / 2;
    const packs = new THREE.Group();
    root.add(packs);
    const stockTex = new THREE.CanvasTexture(paperTexture());
    stockTex.colorSpace = THREE.SRGBColorSpace;
    const kraft = new THREE.MeshStandardMaterial({
      map: stockTex,
      roughness: 0.94,
    });
    for (let i = 0; i < 4; i++) {
      const pouch = new THREE.Group();
      pouch.position.set(
        (i - 1.5) * 0.235,
        0.62 + Math.sin(i) * 0.08,
        ((i % 2) - 0.5) * 0.35,
      );
      pouch.rotation.set(-0.08 + i * 0.03, 0.13 * i, (i - 1.5) * -0.12);
      packs.add(pouch);
      puts(pouch, pouchGeometry(), kraft, 0, 0, 0);
      puts(pouch, new THREE.BoxGeometry(0.53, 0.035, 0.07), plain, 0, 0.445, 0);
    }
    const img = new Image();
    let alive = true;
    img.onload = () => {
      if (!alive) return;
      sheet.getContext("2d").drawImage(img, 427, 230, 170, 88);
      texture.needsUpdate = true;
      render();
    };
    img.src = "/media/print.webp";
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const cx = shadowCanvas.getContext("2d"),
      g = cx.createRadialGradient(128, 128, 10, 128, 128, 120);
    g.addColorStop(0, "rgba(60,52,40,.29)");
    g.addColorStop(1, "rgba(60,52,40,0)");
    cx.fillStyle = g;
    cx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shade = puts(
      scene,
      new THREE.PlaneGeometry(3.75, 2.5),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
      0.1,
      -1.67,
      0,
    );
    shade.rotation.x = -Math.PI / 2;
    function render() {
      if (alive) renderer.render(scene, camera);
    }
    function resize() {
      let { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      render();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    stage.classList.add("model-ready");
    const tl = gsap
      .timeline({ onUpdate: render })
      .to(root.rotation, { y: 0.06, duration: 1, ease: "power2.out" }, 0)
      .to(
        cap.position,
        { y: 2.68, x: 0.3, duration: 1.25, ease: "power3.inOut" },
        0.12,
      )
      .to(cap.rotation, { z: -0.16, duration: 1.25 }, 0.12)
      .to(packs.position, { y: 0.65, duration: 0.9, ease: "power2.out" }, 0.65);
    function move(e) {
      if (e.pointerType !== "mouse") return;
      const r = container.getBoundingClientRect();
      gsap.to(root.rotation, {
        y: ((e.clientX - r.left - r.width / 2) / r.width) * 0.5,
        duration: 0.4,
        overwrite: "auto",
        onUpdate: render,
      });
    }
    const lost = (e) => {
      e.preventDefault();
      stage.classList.remove("model-ready");
      container.hidden = true;
      tl.kill();
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    container.addEventListener("pointermove", move);
    return () => {
      alive = false;
      stage.classList.remove("model-ready");
      observer.disconnect();
      tl.kill();
      gsap.killTweensOf(root.rotation);
      container.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      const mats = new Set();
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) mats.add(o.material);
      });
      mats.forEach((m) => m.dispose());
      texture.dispose();
      stockTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);
  return <div className="model" ref={host} aria-hidden="true" />;
}
