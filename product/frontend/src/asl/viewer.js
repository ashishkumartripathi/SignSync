/**
 * The 3D viewer: scene, camera, controls and playback.
 *
 * Two hands are always present, each wrapped in a container so a sign's own
 * position offsets do not fight the layout. A one-handed sign simply leaves the
 * other hand at rest — it is never hidden, because a disappearing hand reads as
 * a glitch rather than as a linguistic fact.
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { POSES } from './poses.js'
import { sample } from './animations.js'
import { buildHand } from './hand.js'

const CAMERA_FRONT = new THREE.Vector3(0, 0.46, 5.3)
const CAMERA_BACK = new THREE.Vector3(0, 0.46, -5.3)
const TARGET = new THREE.Vector3(0, 0.34, 0)

export function createViewer(canvas, { onTick } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
  camera.position.copy(CAMERA_FRONT)

  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(TARGET)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minDistance = 2.4
  controls.maxDistance = 6.5
  controls.minPolarAngle = 0.35
  controls.maxPolarAngle = Math.PI - 0.35
  controls.rotateSpeed = 0.75
  controls.zoomSpeed = 0.8

  scene.add(new THREE.HemisphereLight(0xffffff, 0xdbe4f5, 1.15))

  const key = new THREE.DirectionalLight(0xffffff, 2.1)
  key.position.set(2.4, 3.4, 3.6)
  scene.add(key)

  const fill = new THREE.DirectionalLight(0xdfe9ff, 0.85)
  fill.position.set(-3.2, 1.2, -2.4)
  scene.add(fill)

  const rim = new THREE.DirectionalLight(0x356ae6, 0.35)
  rim.position.set(0, -1.5, -3)
  scene.add(rim)

  const stage = new THREE.Group()

  // One-handed signs show one hand, centred. Displaying an idle second hand made
  // every sign look two-handed at a glance.
  function layout(twoHanded) {
    leftSlot.visible = twoHanded
    rightSlot.position.x = twoHanded ? 0.62 : 0
    leftSlot.position.x = -0.62
  }
  scene.add(stage)

  const right = buildHand({ side: 'right' })
  const left = buildHand({ side: 'left' })

  const rightSlot = new THREE.Group()
  rightSlot.position.x = 0.72
  rightSlot.scale.setScalar(0.82)
  rightSlot.add(right.group)

  const leftSlot = new THREE.Group()
  leftSlot.position.x = -0.72
  leftSlot.scale.setScalar(0.82)
  leftSlot.add(left.group)

  stage.add(rightSlot, leftSlot)

  const rest = POSES.flat_open
  // The non-dominant hand rests low and back rather than floating beside the
  // active one, which otherwise reads as a duplicate of the sign.
  const resting = { ...POSES.five_relaxed, pos: [0, -0.52, -0.12], wrist: [0.25, 0, 0] }
  right.apply({ ...rest, pos: [0, 0, 0] })
  left.apply(resting)
  layout(false)

  let animation = null
  let playing = false
  let elapsed = 0
  let last = performance.now()
  let view = 'front'

  function applyAt(t) {
    if (!animation) return
    const rightPose = sample(animation, 'right', t)
    const leftPose = sample(animation, 'left', t)
    if (rightPose) right.apply(rightPose)
    if (leftPose) left.apply(leftPose)
    else left.apply(resting)
  }

  function setStatic(pose, twoHanded = false) {
    layout(twoHanded)
    animation = null
    playing = false
    elapsed = 0
    right.apply(pose)
    left.apply(resting)
    if (onTick) onTick({ t: 0, playing: false, hasAnimation: false })
  }

  function setAnimation(next, twoHanded = true) {
    layout(twoHanded)
    animation = next
    elapsed = 0
    // Selecting a sign shows its starting pose; it does not start moving on its
    // own. Playback is always something the visitor asked for.
    playing = false
    applyAt(0)
    if (onTick) onTick({ t: 0, playing, hasAnimation: Boolean(next) })
  }

  function play() {
    if (!animation) return
    playing = true
    if (onTick) onTick({ t: elapsed / animation.duration, playing, hasAnimation: true })
  }

  function pause() {
    playing = false
    if (onTick) onTick({ t: animation ? elapsed / animation.duration : 0, playing, hasAnimation: Boolean(animation) })
  }

  function replay() {
    if (!animation) return
    elapsed = 0
    playing = true
    applyAt(0)
    if (onTick) onTick({ t: 0, playing, hasAnimation: true })
  }

  function seek(fraction) {
    if (!animation) return
    elapsed = THREE.MathUtils.clamp(fraction, 0, 1) * animation.duration
    applyAt(elapsed / animation.duration)
    if (onTick) onTick({ t: elapsed / animation.duration, playing, hasAnimation: true })
  }

  function resetCamera() {
    camera.position.copy(view === 'back' ? CAMERA_BACK : CAMERA_FRONT)
    controls.target.copy(TARGET)
    controls.update()
  }

  function setView(next) {
    view = next
    resetCamera()
  }

  function resize() {
    const parent = canvas.parentElement
    if (!parent) return
    const width = parent.clientWidth
    const height = parent.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  let running = true
  let frames = 0
  renderer.setAnimationLoop(() => {
    if (!running) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now

    if (animation && playing) {
      elapsed += dt * 1000
      if (elapsed >= animation.duration) {
        if (animation.loop) {
          elapsed %= animation.duration
        } else {
          elapsed = animation.duration
          playing = false
        }
      }
      applyAt(elapsed / animation.duration)
      if (onTick) {
        onTick({ t: elapsed / animation.duration, playing, hasAnimation: true })
      }
    }

    controls.update()
    renderer.render(scene, camera)
    frames += 1
    // A cheap, honest signal that the scene is actually drawing, readable by the
    // browser verification without sampling a cleared WebGL buffer.
    canvas.dataset.frames = String(frames)
  })

  // The canvas is created before it is inserted into the page, so a
  // ResizeObserver here would be handed a null parent and throw, taking the
  // whole view down with it. Resize on the next frame (by which time the view
  // is mounted) and on window resize instead.
  window.addEventListener('resize', resize)
  const firstFrame = requestAnimationFrame(() => resize())

  return {
    setStatic,
    setAnimation,
    play,
    pause,
    replay,
    seek,
    resetCamera,
    setView,
    resize,
    get playing() {
      return playing
    },
    dispose() {
      running = false
      cancelAnimationFrame(firstFrame)
      window.removeEventListener('resize', resize)
      renderer.setAnimationLoop(null)
      controls.dispose()
      scene.traverse((object) => {
        if (object.isMesh) {
          object.geometry.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
