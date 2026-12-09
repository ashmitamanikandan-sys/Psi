import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';
import { BlochVector } from '../engine/analysis';

interface BlochSphere3DProps {
  bloch: BlochVector;
  label?: string;
  size?: number;
  reducedMotion?: boolean;
}

export const BlochSphere3D: React.FC<BlochSphere3DProps> = ({
  bloch,
  label = 'q₀',
  size = 240,
  reducedMotion = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const targetVecRef = useRef(new THREE.Vector3(bloch.x, bloch.z, -bloch.y));
  const currentVecRef = useRef(new THREE.Vector3(bloch.x, bloch.z, -bloch.y));
  const cameraAngleRef = useRef({ theta: 0.65, phi: 1.1, distance: 3.1 });
  const [webGlOk, setWebGlOk] = useState(true);

  // Map Bloch (x, y, z) -> Three.js (X = x, Y = z (north pole |0>), Z = -y)
  useEffect(() => {
    targetVecRef.current.set(bloch.x, bloch.z, -bloch.y);
    if (reducedMotion) {
      currentVecRef.current.copy(targetVecRef.current);
    }
  }, [bloch.x, bloch.y, bloch.z, reducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebGlOk(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);

    // Sphere wireframe meridians and equator
    const sphereGeom = new THREE.SphereGeometry(1, 24, 16);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x3b3935,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const sphereWire = new THREE.Mesh(sphereGeom, wireMat);
    scene.add(sphereWire);

    // Equator & prime meridian rings
    const ringGeom = new THREE.RingGeometry(0.995, 1.005, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6b655a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const equator = new THREE.Mesh(ringGeom, ringMat);
    equator.rotation.x = Math.PI / 2;
    scene.add(equator);

    // Coordinate axes (X, Y, Z)
    const makeAxis = (from: THREE.Vector3, to: THREE.Vector3, color: number) => {
      const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 });
      return new THREE.Line(geom, mat);
    };
    scene.add(makeAxis(new THREE.Vector3(-1.18, 0, 0), new THREE.Vector3(1.18, 0, 0), 0x7b9cb5));
    scene.add(makeAxis(new THREE.Vector3(0, -1.18, 0), new THREE.Vector3(0, 1.18, 0), 0xd4b475));
    scene.add(makeAxis(new THREE.Vector3(0, 0, -1.18), new THREE.Vector3(0, 0, 1.18), 0x7ca382));

    // Origin dot
    const originDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xaaa69d })
    );
    scene.add(originDot);

    // State vector line + tip sphere
    const stateLineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      currentVecRef.current.clone(),
    ]);
    const stateLineMat = new THREE.LineBasicMaterial({ color: 0xf1e9d8, linewidth: 2 });
    const stateLine = new THREE.Line(stateLineGeom, stateLineMat);
    scene.add(stateLine);

    const tipMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xd4b475 })
    );
    scene.add(tipMesh);

    // Pointer orbit interaction
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      cameraAngleRef.current.theta -= dx * 0.012;
      cameraAngleRef.current.phi = Math.max(
        0.15,
        Math.min(Math.PI - 0.15, cameraAngleRef.current.phi - dy * 0.012)
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);

      if (!reducedMotion) {
        currentVecRef.current.lerp(targetVecRef.current, 0.18);
      } else {
        currentVecRef.current.copy(targetVecRef.current);
      }

      const v = currentVecRef.current;
      const posAttr = stateLineGeom.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(1, v.x, v.y, v.z);
      posAttr.needsUpdate = true;
      tipMesh.position.copy(v);

      const { theta, phi, distance } = cameraAngleRef.current;
      camera.position.set(
        distance * Math.sin(phi) * Math.sin(theta),
        distance * Math.cos(phi),
        distance * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      sphereGeom.dispose();
      wireMat.dispose();
      ringGeom.dispose();
      ringMat.dispose();
      stateLineGeom.dispose();
      stateLineMat.dispose();
      renderer.dispose();
    };
  }, [size, reducedMotion]);

  const resetCamera = () => {
    cameraAngleRef.current = { theta: 0.65, phi: 1.1, distance: 3.1 };
  };

  return (
    <div
      style={{
        border: '1px solid var(--psi-border)',
        background: 'var(--psi-bg-primary)',
        borderRadius: 3,
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span className="font-mono" style={{ fontSize: 12, color: 'var(--psi-text-primary)' }}>
          {label}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="font-mono" style={{ fontSize: 11, color: 'var(--psi-text-muted)' }}>
            |r| = {bloch.radius.toFixed(3)}
          </span>
          <button
            type="button"
            className="psi-btn psi-btn-ghost psi-btn-sm"
            onClick={resetCamera}
            title="Reset Bloch sphere view"
            aria-label={`Reset Bloch sphere view for ${label}`}
            style={{ padding: 4 }}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {webGlOk ? (
        <div style={{ position: 'relative', width: size, height: size, cursor: 'grab' }}>
          <div ref={mountRef} style={{ width: size, height: size }} />
          <span
            className="font-mono"
            style={{
              position: 'absolute',
              top: 4,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: 10.5,
              color: 'var(--psi-accent-gold)',
              pointerEvents: 'none',
            }}
          >
            |0⟩ (+Z)
          </span>
          <span
            className="font-mono"
            style={{
              position: 'absolute',
              bottom: 4,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: 10.5,
              color: 'var(--psi-text-muted)',
              pointerEvents: 'none',
            }}
          >
            |1⟩ (-Z)
          </span>
        </div>
      ) : (
        <svg width={size} height={size} viewBox="-120 -120 240 240" aria-label={`Bloch projection for ${label}`}>
          <circle cx={0} cy={0} r={90} fill="none" stroke="#3B3935" strokeWidth={1.2} />
          <ellipse cx={0} cy={0} rx={90} ry={28} fill="none" stroke="#3B3935" strokeDasharray="3 3" />
          <line x1={0} y1={-105} x2={0} y2={105} stroke="#D4B475" strokeOpacity={0.5} />
          <line x1={-105} y1={0} x2={105} y2={0} stroke="#7B9CB5" strokeOpacity={0.5} />
          <line
            x1={0}
            y1={0}
            x2={bloch.x * 90}
            y2={-bloch.z * 90}
            stroke="#F1E9D8"
            strokeWidth={2}
          />
          <circle cx={bloch.x * 90} cy={-bloch.z * 90} r={5} fill="#D4B475" />
        </svg>
      )}

      <div
        className="font-mono"
        style={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 6,
          fontSize: 11,
          color: 'var(--psi-text-secondary)',
          borderTop: '1px solid var(--psi-border)',
          paddingTop: 8,
          textAlign: 'center',
        }}
      >
        <span>⟨X⟩ {bloch.x.toFixed(2)}</span>
        <span>⟨Y⟩ {bloch.y.toFixed(2)}</span>
        <span>⟨Z⟩ {bloch.z.toFixed(2)}</span>
      </div>
      <div
        className="font-mono"
        style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}
      >
        Purity Tr(ρ²) = {bloch.purity.toFixed(3)}
        {bloch.purity < 0.99 ? ' · Mixed/Entangled' : ' · Pure'}
      </div>
    </div>
  );
};
