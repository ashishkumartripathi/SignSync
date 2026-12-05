/**
 * The 3D viewer: scene, camera, lights, playback.
 *
 * Two hands are always built, each wrapped in a slot so a sign's own position
 * offsets do not fight the layout. A one-handed sign leaves the other hand
 * hidden rather than parked beside it, because an idle duplicate reads as a
 * second participant.
 *
 * Everything this module allocates belongs to the instance: geometries,
 * materials, the WebGL context, the animation loop and the window listener. A
 * viewer that is disposed twice, or disposed before its first frame, leaves
 * nothing behind.
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { POSES } from './poses.js'
import { sample } from './animations.js'
import { buildHand, createHandMaterials, disposeHandMaterials } from './hand.js'
import { resolveContact } from './contact.js'

const CAMERA_FRONT = new THREE.Vector3(0, 0.46, 5.3)
const CAMERA_BACK = new THREE.Vector3(0, 0.46, -5.3)
const TARGET = new THREE.Vector3(0, 0.34, 0)

// The V2 hand is 2.03 units tall (stump to middle fingertip) against V1's 1.63,
// because the palm-to-finger proportion is now anatomical. The slot scale keeps
// the silhouette in the same share of the stage it had before.
const HAND_SCALE = 0.92
const STAGE_Y = -0.41
const SLOT_X = 0.68
/** Height of the palm's centre inside the hand, in hand units. */
const PALM_CENTRE_Y = 0.495

/** Palm extent in stage units, used by the contact resolver. */
const PALM_HALF = { x: 0.386, y: 0.46 }

export function createViewer(canvas, { onTick } = {}) {
  const materials = createHandMaterials()

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  // 2x on a desktop is crisp; on a phone the same rule quadruples the fragment
  // work for no visible gain on a 390 px wide stage.
  const pixelCap = window.innerWidth < 640 ? 1.5 : 2
  renderer.setPixelRatio(Math.min(pixelCap, window.devicePixelRatio || 1))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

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

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0xbbcbeb, 0.42)
  scene.add(hemisphere)

  // The studio rig turns with the camera. Fixed world lights look correct while
  // the visitor stays in front of the hand and leave it as a flat silhouette the
  // moment they orbit round the back, which the model has to survive.
  const lightRig = new THREE.Group()
  scene.add(lightRig)

  const key = new THREE.DirectionalLight(0xffffff, 3.0)
  key.position.set(2.8, 2.6, 2.9)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 4
  key.shadow.bias = -0.0012
  key.shadow.normalBias = 0.022
  key.shadow.camera.left = -1.5
  key.shadow.camera.right = 1.5
  key.shadow.camera.top = 1.7
  key.shadow.camera.bottom = -1.3
  key.shadow.camera.near = 0.5
  key.shadow.camera.far = 10
  lightRig.add(key)

  // Fill from the front-left so the palm side is not lit by the rim alone.
  const fill = new THREE.DirectionalLight(0xe4eeff, 0.55)
  fill.position.set(-3.0, 0.5, 1.2)
  lightRig.add(fill)

  // Low kicker from the ulnar side: separates the hand from the pale stage
  // without flattening the palm.
  const kicker = new THREE.DirectionalLight(0xffffff, 0.45)
  kicker.position.set(3.2, -1.4, 1.0)
  lightRig.add(kicker)

  // Electric Blue rim: separates the silhouette from the pale stage.
  const rim = new THREE.DirectionalLight(0x4a76e8, 0.6)
  rim.position.set(-1.4, 1.6, -3.2)
  lightRig.add(rim)

  // The key light casts onto the hand itself — fingers shadow the palm, the
  // thumb shadows its own column. That self-shadowing is the cue that reads as
  // a real object; a shadow catcher behind the hands only produced a displaced
  // grey silhouette, which looked like a second model.
  const stage = new THREE.Group()
  scene.add(stage)

  const right = buildHand({ side: 'right', materials })
  const left = buildHand({ side: 'left', materials })

  const rightSlot = new THREE.Group()
  rightSlot.scale.setScalar(HAND_SCALE)
  rightSlot.add(right.group)

  const leftSlot = new THREE.Group()
  leftSlot.scale.setScalar(HAND_SCALE)
  leftSlot.add(left.group)

  stage.add(rightSlot, leftSlot)

  const rest = POSES.flat_open
  // The non-dominant hand rests low and back rather than floating beside the
  // active one, which otherwise reads as a duplicate of the sign.
  const resting = { ...POSES.five_relaxed, pos: [0, -0.46, -0.12], wrist: [0.25, 0, 0] }
  right.apply({ ...rest, pos: [0, 0, 0] })
  left.apply(resting)

  let animation = null
  let playing = false
  let elapsed = 0
  let last = performance.now()
  let view = 'front'
  let disposed = false

  function layout(twoHanded) {
    leftSlot.visible = twoHanded
    rightSlot.position.set(twoHanded ? SLOT_X : 0, STAGE_Y, 0)
    leftSlot.position.set(-SLOT_X, STAGE_Y, 0)
  }
  layout(false)

  /**
   * Coarse contact resolution between the two hands.
   *
   * This is deliberately not a collision solver: it uses one palm-sized box per
   * hand and only prevents the two hands occupying the same space. It keeps a
   * contact sign looking like contact (the boxes may touch) while stopping the
   * models passing through each other when a pose brings them together.
   */
  function applyContact() {
    if (!leftSlot.visible) return
    leftSlot.position.set(-SLOT_X, STAGE_Y, 0)
    const a = {
      x: rightSlot.position.x + HAND_SCALE * right.group.position.x,
      y: rightSlot.position.y + HAND_SCALE * (right.group.position.y + PALM_CENTRE_Y),
    }
    const b = {
      x: leftSlot.position.x + HAND_SCALE * left.group.position.x,
      y: leftSlot.position.y + HAND_SCALE * (left.group.position.y + PALM_CENTRE_Y),
    }
    const push = resolveContact(a, b, PALM_HALF)
    leftSlot.position.x += push.x
    leftSlot.position.y += push.y
  }

  function applyAt(t) {
    if (!animation) return
    const rightPose = sample(animation, 'right', t)
    const leftPose = sample(animation, 'left', t)
    if (rightPose) right.apply(rightPose)
    if (leftPose) left.apply(leftPose)
    else left.apply(resting)
    applyContact()
  }

  function setStatic(pose, twoHanded = false) {
    layout(twoHanded)
    animation = null
    playing = false
    elapsed = 0
    right.apply(pose)
    left.apply(resting)
    applyContact()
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

  let frames = 0
  renderer.setAnimationLoop(() => {
    if (disposed) return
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
      if (onTick) onTick({ t: elapsed / animation.duration, playing, hasAnimation: true })
    }

    controls.update()
    lightRig.rotation.y = controls.getAzimuthalAngle()
    renderer.render(scene, camera)
    frames += 1
    // A cheap, honest signal that the scene is actually drawing, readable by the
    // browser verification without sampling a cleared WebGL buffer.
    canvas.dataset.frames = String(frames)
  })

  // The canvas is created before it is inserted into the page, so a
  // ResizeObserver here would be handed a null parent and throw, taking the
  // whole view down with it. Resize on the next frame (by then the view is
  // mounted) and on window resize instead.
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
    get frames() {
      return frames
    },
    /** Renderer counters, read by the WebGL lifecycle check. */
    get stats() {
      return {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : 0,
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(firstFrame)
      window.removeEventListener('resize', resize)
      renderer.setAnimationLoop(null)
      controls.dispose()

      right.dispose()
      left.dispose()
      disposeHandMaterials(materials)

      scene.traverse((object) => {
        if (object.isMesh && object.geometry && !object.geometry.disposed) object.geometry.dispose()
      })
      scene.clear()

      renderer.dispose()
      // Without this the browser keeps the context alive until GC, which shows
      // up as a leak across repeated mount/unmount cycles.
      renderer.forceContextLoss()
    },
  }
}
