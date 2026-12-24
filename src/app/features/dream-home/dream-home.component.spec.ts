import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { DreamHomeComponent } from './dream-home.component';

describe('DreamHomeComponent', () => {
  it('shows the isolated walkthrough and a back link', () => {
    TestBed.configureTestingModule({
      declarations: [DreamHomeComponent],
      imports: [RouterTestingModule]
    });
    const fixture = TestBed.createComponent(DreamHomeComponent);
    fixture.detectChanges();

    const frame = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(frame.title).toBe('Dream Home 3D walkthrough');
    expect(frame.getAttribute('src')).toBe('assets/dream-home/walkthrough.html');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-pointer-lock');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/');
    fixture.destroy();
  });
});

describe('Dream Home walkthrough controls', () => {
  let frame: HTMLIFrameElement;
  let viewer: Window & typeof globalThis & {
    walkthroughTestCamera: {
      position: { y: number };
      getWorldDirection: (target: { x: number; y: number; z: number }) => { x: number; y: number; z: number };
    };
    house: {
      pos: { x: number; y: number; z: number; clone: () => { x: number; y: number; z: number } };
      colliders: number[][];
      blocked: (x: number, z: number, y: number) => boolean;
      heightAt: (x: number, z: number, y: number) => number;
      move: (dx: number, dz: number) => void;
    }
  };
  let canvas: HTMLCanvasElement;

  beforeEach(async () => {
    frame = document.createElement('iframe');
    const response = await fetch('/assets/dream-home/walkthrough.html');
    if (!response.ok) {
      throw new Error('Walkthrough asset could not be loaded');
    }
    const html = await response.text();
    const dependency = '<script src="../vendor/three/three.min.js"></script>';
    if (!html.includes(dependency)) {
      throw new Error('Walkthrough Three.js dependency was not found');
    }
    frame.srcdoc = html.replace(dependency, `<script src="/assets/vendor/three/three.min.js"></script>
      <script>
        THREE.WebGLRenderer = class {
          constructor() { this.domElement = document.createElement('canvas'); }
          setPixelRatio() {}
          setSize(width, height) { this.domElement.width = width; this.domElement.height = height; }
          render(scene, camera) { window.walkthroughTestCamera = camera; }
        };
      </script>`);
    frame.style.cssText = 'position:fixed;bottom:0;right:0;width:320px;height:240px';
    const loaded = new Promise<void>((resolve, reject) => {
      frame.onload = () => resolve();
      frame.onerror = () => reject(new Error('Walkthrough failed to load'));
    });
    document.body.appendChild(frame);
    await loaded;
    viewer = frame.contentWindow as typeof viewer;
    canvas = viewer.document.querySelector('body > canvas')!;
    expect(viewer.document.querySelector<HTMLDivElement>('#viewer-error')!.hidden).toBeTrue();
    expect(viewer.house).toBeDefined();
  });

  afterEach(() => frame.remove());

  it('jumps with Space, lands, and ignores another jump while airborne', async () => {
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    expect(viewer.document.activeElement).toBe(canvas);
    const start = viewer.house.pos.y;
    const pressSpace = () => canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));

    pressSpace();
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(viewer.house.pos.y).toBeGreaterThan(start + 0.1);
    viewer.document.querySelector<HTMLButtonElement>('#bDoll')!.click();
    expect(viewer.house.pos.y).toBeCloseTo(start, 1);
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    viewer.document.querySelector<HTMLButtonElement>('#bJump')!.click();
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(viewer.house.pos.y).toBeGreaterThan(start + 0.1);
    pressSpace();
    await new Promise(resolve => setTimeout(resolve, 1000));
    expect(viewer.house.pos.y).toBeCloseTo(start, 1);
    pressSpace();
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(viewer.house.pos.y).toBeGreaterThan(start + 0.1);
  }, 10000);

  it('keeps furniture collisions active during a jump', async () => {
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    const house = viewer.house;
    const obstacle = house.colliders.find(c => {
      const z = (c[1] + c[3]) / 2;
      return c[4] === 0 && c[5] <= 2.5 && !house.blocked(c[0] - 0.8, z, 0)
        && house.heightAt(c[0] - 0.8, z, 0) === 0 && house.blocked(c[0] + 0.1, z, 0)
        && !house.blocked(c[0] + 0.1, z, 1.7);
    });
    expect(obstacle).toBeDefined();
    if (!obstacle) { return; }
    house.pos.x = obstacle[0] - 0.8;
    house.pos.y = 0;
    house.pos.z = (obstacle[1] + obstacle[3]) / 2;
    canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(house.pos.y).toBeGreaterThan(1.5);
    house.move(1.5, 0);
    expect(house.blocked(house.pos.x, house.pos.z, 0)).toBeFalse();
  }, 10000);

  it('crouches under the study desk and prevents standing or jumping through it', async () => {
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    const house = viewer.house;
    const button = viewer.document.querySelector<HTMLButtonElement>('#bCrouch')!;
    const toggle = (repeat = false) => canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', repeat, bubbles: true }));
    const nextFrame = () => new Promise<void>(resolve => viewer.requestAnimationFrame(() => resolve()));
    house.pos.x = 20;
    house.pos.y = 10;
    house.pos.z = 25;

    expect(house.blocked(22, 20, 9.3)).toBeTrue();
    expect(house.blocked(20, 25, 10)).toBeFalse();
    house.move(0, -1.5);
    expect(house.pos.z).toBeGreaterThan(24.8);
    toggle();
    toggle(true);
    await nextFrame();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(viewer.walkthroughTestCamera.position.y).toBeCloseTo(12.1, 1);
    house.move(0, -1.5);
    expect(house.pos.z).toBeLessThan(24);
    toggle();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(viewer.document.querySelector('#stanceStatus')!.textContent).toContain('Not enough room');

    canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    let highest = house.pos.y;
    for (let i = 0; i < 12; i++) {
      await nextFrame();
      highest = Math.max(highest, house.pos.y);
    }
    expect(highest).toBeGreaterThan(10);
    expect(highest).toBeLessThanOrEqual(10.21);
    await new Promise(resolve => setTimeout(resolve, 500));
    expect(house.pos.y).toBeCloseTo(10, 1);
    house.move(0, 2);
    button.click();
    await nextFrame();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(viewer.walkthroughTestCamera.position.y).toBeCloseTo(15.3, 1);
    expect(viewer.document.querySelector<HTMLDivElement>('#stanceStatus')!.hidden).toBeTrue();
  }, 10000);

  it('toggles mouse lock with Shift only in Walk mode and ignores key repeats', () => {
    const request = spyOn(canvas, 'requestPointerLock').and.returnValue(Promise.resolve());
    const shift = (repeat = false) => canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', repeat, bubbles: true }));
    shift();
    expect(request).not.toHaveBeenCalled();

    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    shift();
    shift(true);
    expect(request).toHaveBeenCalledTimes(1);

    spyOnProperty(viewer.document, 'pointerLockElement', 'get').and.returnValue(canvas);
    const exit = spyOn(viewer.document, 'exitPointerLock');
    viewer.document.dispatchEvent(new Event('pointerlockchange'));
    expect(viewer.document.querySelector('#bLock')!.getAttribute('aria-pressed')).toBe('true');
    const capture = spyOn(canvas, 'setPointerCapture');
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, bubbles: true }));
    expect(capture).not.toHaveBeenCalled();
    shift();
    expect(exit).toHaveBeenCalledTimes(1);
    viewer.document.querySelector<HTMLButtonElement>('#bDoll')!.click();
    viewer.document.dispatchEvent(new Event('pointerlockchange'));
    expect(exit).toHaveBeenCalledTimes(3);
  });

  it('looks in the direction the mouse moves when locked', async () => {
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    spyOnProperty(viewer.document, 'pointerLockElement', 'get').and.returnValue(canvas);
    const nextFrame = () => new Promise<void>(resolve => viewer.requestAnimationFrame(() => resolve()));
    const direction = () => viewer.walkthroughTestCamera.getWorldDirection(viewer.house.pos.clone());
    const moveMouse = (movementX: number, movementY: number) => {
      canvas.dispatchEvent(new PointerEvent('pointermove', { movementX, movementY }));
    };

    await nextFrame();
    const before = direction();
    moveMouse(-40, -40);
    await nextFrame();
    const leftUp = direction();
    expect(leftUp.x).toBeLessThan(before.x);
    expect(leftUp.y).toBeGreaterThan(before.y);
    moveMouse(80, 80);
    await nextFrame();
    const rightDown = direction();
    expect(rightDown.x).toBeGreaterThan(leftUp.x);
    expect(rightDown.y).toBeLessThan(leftUp.y);
  });

  it('moves in the expected directions relative to the locked view', async () => {
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    spyOnProperty(viewer.document, 'pointerLockElement', 'get').and.returnValue(canvas);
    viewer.house.pos.x = 55;
    viewer.house.pos.y = -0.45;
    viewer.house.pos.z = 30;
    await new Promise<void>(resolve => viewer.requestAnimationFrame(() => resolve()));
    const facing = viewer.walkthroughTestCamera.getWorldDirection(viewer.house.pos.clone());
    const move = async (code: string) => {
      const { x, z } = viewer.house.pos;
      canvas.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 150));
      canvas.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      return { x: viewer.house.pos.x - x, z: viewer.house.pos.z - z };
    };
    const sideways = (delta: { x: number; z: number }) => -delta.x * facing.z + delta.z * facing.x;
    const forward = (delta: { x: number; z: number }) => delta.x * facing.x + delta.z * facing.z;

    expect(sideways(await move('KeyA'))).toBeLessThan(-0.1);
    expect(sideways(await move('KeyD'))).toBeGreaterThan(0.1);
    expect(forward(await move('KeyW'))).toBeGreaterThan(0.1);
    expect(forward(await move('KeyS'))).toBeLessThan(-0.1);
  });

  it('explains when mouse lock is denied', async () => {
    spyOn(viewer.console, 'error');
    spyOn(canvas, 'requestPointerLock').and.returnValue(Promise.reject(new Error('Denied')));
    viewer.document.querySelector<HTMLButtonElement>('#bWalk')!.click();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true }));
    await Promise.resolve();
    expect(viewer.document.querySelector('#lockStatus')!.textContent).toContain('could not be enabled');
  });
});
