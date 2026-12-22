// ============================================================================
//  GhostView : traineau spectral du record, translucide et additif
// ============================================================================
import * as THREE from 'three';
import { sampleGhostAt, type GhostRun } from './ghost';

export class GhostView {
  readonly group = new THREE.Group();
  private ghost: GhostRun | null = null;
  private mat = new THREE.MeshBasicMaterial({
    color: 0x7fe8ff,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private ringMat = new THREE.MeshBasicMaterial({
    color: 0xbfefff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  private geometries: THREE.BufferGeometry[] = [];

  constructor() {
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.4, 6), this.mat);
    hull.rotation.x = -Math.PI / 2;
    hull.position.y = 0.4;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 1.1), this.mat);
    cabin.position.set(0, 0.75, 0.3);
    const runnerGeo = new THREE.BoxGeometry(0.12, 0.12, 3.2);
    const runnerL = new THREE.Mesh(runnerGeo, this.mat);
    runnerL.position.set(-0.55, 0.05, 0);
    const runnerR = new THREE.Mesh(runnerGeo, this.mat);
    runnerR.position.set(0.55, 0.05, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.05, 6, 24), this.ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    this.geometries.push(hull.geometry, cabin.geometry, runnerGeo, ring.geometry);
    this.group.add(hull, cabin, runnerL, runnerR, ring);
    this.group.visible = false;
  }

  setGhost(ghost: GhostRun | null) {
    this.ghost = ghost;
    this.group.visible = false;
  }

  update(time: number, playTime: number, visible: boolean) {
    if (!visible || !this.ghost) {
      this.group.visible = false;
      return;
    }
    const pose = sampleGhostAt(this.ghost.samples, playTime);
    if (!pose) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.group.position.set(pose.x, pose.y + 0.95 + Math.sin(time * 3.2) * 0.08, pose.z);
    this.group.rotation.y = pose.h;
    this.mat.opacity = 0.24 + 0.07 * Math.sin(time * 5.2);
    this.ringMat.opacity = 0.32 + 0.12 * Math.sin(time * 4.1);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.geometries.length = 0;
    this.mat.dispose();
    this.ringMat.dispose();
  }
}
